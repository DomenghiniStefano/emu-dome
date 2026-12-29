//! «Cartella dei salvataggi» (`saves.savedir`, Trello #511): where this device keeps its saves,
//! and their move to another folder. The rules that keep the saves whole are
//! `emudome_core::saves_move`'s; this is when it runs and what follows it.
//!
//! - At start ([`locate`]), before anything reads a save: the folder of the location file, or
//!   `<app data>/saves`; a problem (the file unreadable, the folder not there) on `emu://health`
//!   (`Part::SavesFolder`).
//! - The move ([`saves_move`]), on a blocking thread, after the one-time migration: refused on
//!   Android (`savesMoveUnavailable`: a folder picked there is a document tree, and the cores take
//!   their save folder as a path), while a game opens, is open or closing (`savesMoveGameOpen`;
//!   `AppState::opening` is held for the whole move, so no game opens meanwhile), and while a
//!   Drive sync runs (`savesMoveSyncRunning`; the service's runs are held off for the whole move,
//!   those that start meanwhile wait). Its progress on `saves://move-progress`, at most every
//!   [`PROGRESS_EVERY`] and at the last file. Once the copy is checked and the location written,
//!   the app (`AppState::save_dir`), the sync and the health follow the new folder; then the old
//!   copies go.
//! - Blind spot: a sync service made for the first time while a move runs (no sync had run yet
//!   in this run, and the user signs in meanwhile) takes the old folder; the next start reads the
//!   new one.

use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime};

use emudome_core::saves_move::{self, Move, Places, Progress};
use emudome_core::{ErrorCode, IoCause};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use ts_rs::TS;

use crate::health::{Part, SharedHealth};
use crate::{events, AppState};

/// How often the move's progress is sent at most.
const PROGRESS_EVERY: Duration = Duration::from_millis(100);

/// Where the saves are, for «Cartella dei salvataggi». TypeScript: `SavesLocation` (generated).
#[derive(Clone, Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "SavesLocation")]
pub struct LocationDto {
    /// The saves' folder.
    pub folder: String,
    /// A folder the user chose (false: EmuDome's own).
    pub custom: bool,
    /// A move that did not finish copying: the folder it was going to (choosing it again goes
    /// on). The saves are all in `folder`.
    pub unfinished: Option<String>,
    /// Whether the saves can move on this system (not on Android).
    pub movable: bool,
}

/// How far the move is. TypeScript: `SavesMoveProgress` (generated).
#[derive(Clone, Copy, Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "SavesMoveProgress")]
pub struct MoveProgress {
    pub files: u64,
    pub total_files: u64,
    pub bytes: u64,
    pub total_bytes: u64,
}

impl From<Progress> for MoveProgress {
    fn from(p: Progress) -> Self {
        Self {
            files: p.files,
            total_files: p.total_files,
            bytes: p.bytes,
            total_bytes: p.total_bytes,
        }
    }
}

/// How a move ended. TypeScript: `SavesMoved` (generated).
#[derive(Clone, Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "SavesMoved")]
pub struct MovedDto {
    /// Where the saves are now.
    pub folder: String,
    /// A folder the user chose (false: back in EmuDome's own).
    pub custom: bool,
    /// The files moved.
    pub files: u64,
    /// The files that stayed in the old folder (not equal to their copy, or not removable).
    pub left: u64,
}

fn now_ms() -> u64 {
    crate::unix_ms(SystemTime::now()).unwrap_or_default()
}

/// No data folder: the move cannot know where the saves are.
fn no_folder(e: tauri::Error) -> ErrorCode {
    log::warn!("saves folder: no data folder: {e}");
    ErrorCode::SavesMoveFailed {
        cause: IoCause::NotFound,
    }
}

fn places<R: tauri::Runtime, M: Manager<R>>(app: &M) -> tauri::Result<Places> {
    Ok(Places {
        local: crate::dirs::local(app)?,
        default_root: crate::dirs::data(app)?.join("saves"),
    })
}

/// At start: this device's saves' folder (`data`: the app data folder), the problem on the health.
pub fn locate(app: &tauri::App, data: &Path, health: &SharedHealth) -> tauri::Result<PathBuf> {
    let places = Places {
        local: crate::dirs::local(app)?,
        default_root: data.join("saves"),
    };
    let located = saves_move::locate(&places);
    log::info!(
        "saves in {}{}",
        located.root.display(),
        if located.custom { " (chosen)" } else { "" }
    );
    if let Some(to) = &located.unfinished {
        log::warn!(
            "a move of the saves to {} did not finish: the saves stay where they are",
            to.display()
        );
    }
    health.set(Part::SavesFolder, located.problem);
    Ok(located.root)
}

/// «Cartella dei salvataggi»: where the saves are now.
#[tauri::command]
pub async fn saves_location(app: AppHandle) -> Result<LocationDto, ErrorCode> {
    crate::blocking(app, location).await?
}

fn location(app: &AppHandle) -> Result<LocationDto, ErrorCode> {
    let places = places(app).map_err(no_folder)?;
    let root = app.state::<AppState>().save_dir();
    Ok(LocationDto {
        folder: root.to_string_lossy().into_owned(),
        custom: !saves_move::same_path(&root, &places.default_root),
        unfinished: saves_move::unfinished(&places, &root)
            .map(|to| to.to_string_lossy().into_owned()),
        movable: !emudome_platform::PHONE,
    })
}

/// The system's folder dialog for the saves' new folder; `None` when cancelled.
#[tauri::command]
pub async fn saves_pick_folder(app: AppHandle) -> Result<Option<String>, ErrorCode> {
    crate::blocking(app, |app| {
        if emudome_platform::PHONE {
            return Err(ErrorCode::SavesMoveUnavailable);
        }
        Ok(emudome_platform::pick_folder(app).map(|p| p.to_string_lossy().into_owned()))
    })
    .await?
}

/// Moves the saves to `to` (`None`: back to EmuDome's own folder). See the module comment.
#[tauri::command]
pub async fn saves_move(app: AppHandle, to: Option<String>) -> Result<MovedDto, ErrorCode> {
    crate::blocking(app, move |app| move_saves(app, to)).await?
}

fn move_saves(app: &AppHandle, to: Option<String>) -> Result<MovedDto, ErrorCode> {
    if emudome_platform::PHONE {
        return Err(ErrorCode::SavesMoveUnavailable);
    }
    // The one-time move of old save names writes into the saves' folder: it ends first.
    crate::migration::wait(app);
    let places = places(app).map_err(no_folder)?;
    let to = to.map_or_else(|| places.default_root.clone(), PathBuf::from);
    if !to.is_absolute() {
        log::warn!("saves move: {} is not an absolute path", to.display());
        return Err(ErrorCode::SavesMoveFailed {
            cause: IoCause::NotFound,
        });
    }
    let state = app.state::<AppState>();
    // No game opens while the saves move (an open waits for this lock), and none is open or
    // closing now: its files are its core's.
    let Some(_opening) = state.opening.try_lock() else {
        return Err(ErrorCode::SavesMoveGameOpen);
    };
    if state.games.is_open() || state.games.held().is_some() {
        return Err(ErrorCode::SavesMoveGameOpen);
    }
    // No sync runs on the saves meanwhile: one under way refuses the move, those that start wait.
    let cloud = crate::cloud::made_service(app);
    let _runs = match &cloud {
        Some(service) => Some(service.hold_runs().ok_or(ErrorCode::SavesMoveSyncRunning)?),
        None => None,
    };
    let from = state.save_dir();
    let free_space = |dir: &Path| {
        emudome_platform::disk_space(dir)
            .map(|space| space.free)
            .map_err(|e| log::warn!("saves move: disk space of {}: {e}", dir.display()))
            .ok()
    };
    let request = Move {
        places: &places,
        from: &from,
        to: &to,
        limits: crate::game::path_limits(),
        free_space: &free_space,
        now_ms: now_ms(),
    };
    let mut sent: Option<Instant> = None;
    let mut progress = |p: Progress| {
        let last = p.files == p.total_files;
        if !last && sent.is_some_and(|at| at.elapsed() < PROGRESS_EVERY) {
            return;
        }
        sent = Some(Instant::now());
        if let Err(e) = app.emit(events::SAVES_MOVE_PROGRESS, MoveProgress::from(p)) {
            log::warn!("saves move: progress not sent: {e}");
        }
    };
    let committed = saves_move::run(&request, &mut progress)?;
    // The saves are in the new folder now: everything that reads them follows before the old
    // copies go.
    state.set_save_dir(committed.to.clone());
    if let Some(service) = &cloud {
        service.set_saves_root(committed.to.clone());
    }
    app.state::<SharedHealth>().set(Part::SavesFolder, None);
    let left = saves_move::finish(&places, &committed);
    Ok(MovedDto {
        folder: committed.to.to_string_lossy().into_owned(),
        custom: !saves_move::same_path(&committed.to, &places.default_root),
        files: committed.files,
        left,
    })
}
