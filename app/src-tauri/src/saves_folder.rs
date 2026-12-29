//! «Cartella dei salvataggi» (`saves.savedir`, Trello #511): where this device keeps its saves,
//! and their move to another folder. The rules that keep the saves whole are
//! `emudome_core::saves_move`'s; this is when it runs and what follows it.
//!
//! - At start ([`locate`]), before anything reads a save: the folder of the location file, or
//!   `<app data>/saves`; a problem (the file unreadable, the folder not there) on `emu://health`
//!   (`Part::SavesFolder`).
//! - While the saves cannot be used (`AppState::saves_ready`: the location file unreadable, the
//!   folder chosen not there, looked at each time, or a move under way) no game opens
//!   (`game.rs`), no save is written, and the sync leaves them alone (`cloud.rs` hands the
//!   service a closure over it). A chosen folder is never made: only EmuDome's own.
//! - The move ([`saves_move`]), on a blocking thread, after the one-time migration: refused on
//!   Android (`savesMoveUnavailable`: a folder picked there is a document tree, and the cores take
//!   their save folder as a path), while another move runs (`savesMoveRunning`), after a game was
//!   let go in this run (`savesMoveNeedsRestart`: its thread may still write), while a game
//!   opens, is open or closing (`savesMoveGameOpen`; `AppState::opening` is held for the whole
//!   move, so no game opens meanwhile), and while a Drive sync runs (`savesMoveSyncRunning`; the
//!   service's runs are held off for the whole move, those that start meanwhile wait, then read
//!   where the saves are by then). Its progress on `saves://move-progress`, at most every
//!   [`PROGRESS_EVERY`] and at the last file. Once the copy is checked and the location written,
//!   the app (`AppState::saves`) and the health follow the new folder; then the old copies go.
//! - The relocation ([`saves_relocate`]): the folder chosen is gone for good, or the location
//!   file unreadable; the saves are looked for in a folder that holds them already, or in
//!   EmuDome's own. Nothing is copied or removed.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant, SystemTime};

use emudome_core::saves_move::{self, Located, Move, Places, Progress};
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
    /// Why the saves cannot be used now (`savesFolderMissing`, `savesLocationUnreadable`),
    /// looked at now: «Scegli la cartella» then tells where they are ([`saves_relocate`]).
    pub problem: Option<ErrorCode>,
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
    /// EmuDome's files that stayed in the old folder (not equal to their copy, or not removable).
    pub left: u64,
    /// The entries of the old folder that are not EmuDome's: never moved nor removed.
    pub others: u64,
    /// What an earlier move had left in EmuDome's own folder was set aside, whole, in a
    /// `saves-leftover-…` folder beside it before the saves came back.
    pub set_aside: bool,
}

/// Held while the saves move or are relocated: a second one is refused, and
/// `AppState::saves_ready` says `savesMoveRunning` meanwhile.
struct Moving<'a>(&'a AtomicBool);

impl<'a> Moving<'a> {
    fn start(flag: &'a AtomicBool) -> Option<Self> {
        (!flag.swap(true, Ordering::SeqCst)).then(|| Self(flag))
    }
}

impl Drop for Moving<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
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

/// The folder a command names (`None`: EmuDome's own), absolute only.
fn target(places: &Places, to: Option<String>) -> Result<PathBuf, ErrorCode> {
    let to = to.map_or_else(|| places.default_root.clone(), PathBuf::from);
    if !to.is_absolute() {
        log::warn!("saves folder: {} is not an absolute path", to.display());
        return Err(ErrorCode::SavesMoveFailed {
            cause: IoCause::NotFound,
        });
    }
    Ok(to)
}

/// At start: this device's saves' folder (`data`: the app data folder), the problem on the health.
pub fn locate(app: &tauri::App, data: &Path, health: &SharedHealth) -> tauri::Result<Located> {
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
    health.set(Part::SavesFolder, located.problem.clone());
    Ok(located)
}

/// «Cartella dei salvataggi»: where the saves are now.
#[tauri::command]
pub async fn saves_location(app: AppHandle) -> Result<LocationDto, ErrorCode> {
    crate::blocking(app, location).await?
}

fn location(app: &AppHandle) -> Result<LocationDto, ErrorCode> {
    let places = places(app).map_err(no_folder)?;
    let located = app.state::<AppState>().saves.lock().clone();
    let problem = located.ready().err();
    // Told on the health as well: a disk plugged in again clears it, one unplugged sets it.
    app.state::<SharedHealth>()
        .set(Part::SavesFolder, problem.clone());
    Ok(LocationDto {
        folder: located.root.to_string_lossy().into_owned(),
        custom: located.custom,
        unfinished: saves_move::unfinished(&places, &located.root)
            .map(|to| to.to_string_lossy().into_owned()),
        movable: !emudome_platform::PHONE,
        problem,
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

/// The saves are looked for in `to` (`None`: EmuDome's own folder) from now on, their chosen
/// folder being gone or the location file unreadable. See the module comment.
#[tauri::command]
pub async fn saves_relocate(app: AppHandle, to: Option<String>) -> Result<LocationDto, ErrorCode> {
    crate::blocking(app, move |app| {
        relocate_saves(app, to)?;
        location(app)
    })
    .await?
}

fn move_saves(app: &AppHandle, to: Option<String>) -> Result<MovedDto, ErrorCode> {
    if emudome_platform::PHONE {
        return Err(ErrorCode::SavesMoveUnavailable);
    }
    let state = app.state::<AppState>();
    // Another move or relocation under way: refused at once (the flag itself is taken below).
    if state.saves_moving.load(Ordering::SeqCst) {
        return Err(ErrorCode::SavesMoveRunning);
    }
    // A game let go this run may still write into the saves: they move after a restart.
    if emudome_core::any_core_let_go() {
        return Err(ErrorCode::SavesMoveNeedsRestart);
    }
    // The one-time move of old save names writes into the saves' folder: it ends first.
    crate::migration::wait(app);
    let places = places(app).map_err(no_folder)?;
    let to = target(&places, to)?;
    // No game opens while the saves move (an open waits for this lock), and none is open or
    // closing now: its files are its core's.
    let Some(_opening) = state.opening.try_lock() else {
        return Err(ErrorCode::SavesMoveGameOpen);
    };
    if state.games.is_open() || state.games.held().is_some() {
        return Err(ErrorCode::SavesMoveGameOpen);
    }
    // No sync runs on the saves meanwhile: one under way refuses the move, those that start wait.
    let cloud = crate::cloud::existing_service(app);
    let _runs = match &cloud {
        Some(service) => Some(service.hold_runs().ok_or(ErrorCode::SavesMoveSyncRunning)?),
        None => None,
    };
    // Taken last, so it is let go first: no run woken by the gate meanwhile finds the saves
    // still «moving».
    let Some(_moving) = Moving::start(&state.saves_moving) else {
        return Err(ErrorCode::SavesMoveRunning);
    };
    // Saves that cannot be used do not move: an unreadable location file says nothing of where
    // they are, and a chosen folder that is not there has nothing to copy (`saves_move` refuses
    // that too).
    let from = state.saves.lock().ready()?;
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
    // copies go (the sync asks the app at each run).
    let custom = !places.is_default(&committed.to);
    state.set_saves(Located {
        root: committed.to.clone(),
        custom,
        unfinished: None,
        problem: None,
        marker: committed.marker.clone(),
    });
    app.state::<SharedHealth>().set(Part::SavesFolder, None);
    let left = saves_move::finish(&places, &committed);
    Ok(MovedDto {
        folder: committed.to.to_string_lossy().into_owned(),
        custom,
        files: committed.files,
        left,
        others: committed.others,
        set_aside: committed.set_aside.is_some(),
    })
}

fn relocate_saves(app: &AppHandle, to: Option<String>) -> Result<(), ErrorCode> {
    if emudome_platform::PHONE {
        return Err(ErrorCode::SavesMoveUnavailable);
    }
    let state = app.state::<AppState>();
    // Another move or relocation under way: refused at once (the flag itself is taken below).
    if state.saves_moving.load(Ordering::SeqCst) {
        return Err(ErrorCode::SavesMoveRunning);
    }
    let places = places(app).map_err(no_folder)?;
    let to = target(&places, to)?;
    let Some(_opening) = state.opening.try_lock() else {
        return Err(ErrorCode::SavesMoveGameOpen);
    };
    if state.games.is_open() || state.games.held().is_some() {
        return Err(ErrorCode::SavesMoveGameOpen);
    }
    let cloud = crate::cloud::existing_service(app);
    let _runs = match &cloud {
        Some(service) => Some(service.hold_runs().ok_or(ErrorCode::SavesMoveSyncRunning)?),
        None => None,
    };
    // Taken last, so it is let go first: no run woken by the gate meanwhile finds the saves
    // still «moving».
    let Some(_moving) = Moving::start(&state.saves_moving) else {
        return Err(ErrorCode::SavesMoveRunning);
    };
    let current = state.saves.lock().clone();
    // The files there are not the ones synced: the sync forgets each game's base before they are
    // taken (under the gate held above), so a difference with Drive is a conflict, never a push.
    let mut forget = || crate::cloud::forget_game_bases(app);
    saves_move::relocate(&places, &current, &to, now_ms(), &mut forget)?;
    let located = saves_move::locate(&places);
    app.state::<SharedHealth>()
        .set(Part::SavesFolder, located.problem.clone());
    state.set_saves(located);
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicBool, Ordering};

    use super::Moving;

    #[test]
    fn a_second_move_is_refused_and_leaves_the_first_ones_flag_set() {
        let flag = AtomicBool::new(false);
        let first = Moving::start(&flag);
        assert!(first.is_some());

        assert!(Moving::start(&flag).is_none(), "one at a time");
        assert!(
            flag.load(Ordering::SeqCst),
            "the refusal does not clear the move under way"
        );

        drop(first);
        assert!(!flag.load(Ordering::SeqCst));
        assert!(Moving::start(&flag).is_some());
    }
}
