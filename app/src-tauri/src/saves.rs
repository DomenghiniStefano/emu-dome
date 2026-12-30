//! Tauri side of the Saves section (boards V01–V05, E03, E04; `emudome_core::saves`): the
//! commands the interface calls (through `app/src/emu.ts` only), the launch backup and the E04
//! check run before a game opens, quick save thumbnails of any game on `emu://savethumb/...`.
//!
//! Games are named by their key (`GameId` in app/src/emu.ts), never by a path or a file name.
//! Every command waits for the one-time move of the old save names first (`crate::migration`).

use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use emudome_core::library::DocumentError;
use emudome_core::saves::{
    self, BackupReason, FolderImport, ImportFailure, ImportFormat, SaveHealth, SlotKind,
};
use emudome_core::settings::{keys, Scope};
use emudome_core::{ErrorCode, GameKey, IoCause};
use emudome_platform::{ContentError, PickFileError, PickedFolder};
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};
use ts_rs::TS;

use crate::library::PlatformDocuments;
use crate::now_ms;
use crate::settings::SettingsState;
use crate::AppState;

/// `saveFileFailed` for `e`: its cause for the interface, its text for the log.
fn file_failed(e: std::io::Error) -> ErrorCode {
    log::warn!("saveFileFailed: {e}");
    ErrorCode::SaveFileFailed {
        cause: emudome_core::IoCause::of(&e),
    }
}

/// `saveImportInvalid`: why, for the log only (the interface asks for another file).
fn import_invalid(e: saves::ImportError) -> ErrorCode {
    log::warn!("saveImportInvalid: {e}");
    ErrorCode::SaveImportInvalid
}

/// `saveSourceUnreadable`: a save file (`file`, at `path`) or the folder picked for imports could
/// not be read. The OS's text goes to the log only.
fn source_unreadable(file: &str, path: &str, kind: std::io::ErrorKind, detail: &str) -> ErrorCode {
    log::warn!("saveSourceUnreadable {path}: {detail}");
    ErrorCode::SaveSourceUnreadable {
        file: file.to_owned(),
        path: path.to_owned(),
        cause: IoCause::from(kind),
    }
}

/// `saveSourceUnreadable` for a document of `file` at `path` the platform could not read.
fn document_failed(file: &str, path: &str, e: DocumentError) -> ErrorCode {
    source_unreadable(file, path, e.kind, &e.detail)
}

/// `saveSourceUnreadable` for a picker that failed (no file name or path to show).
fn picker_failed(e: ContentError) -> ErrorCode {
    match e {
        ContentError::Unreadable { kind, detail } => source_unreadable("", "", kind, &detail),
        unavailable @ (ContentError::Unsupported | ContentError::NotLocal) => source_unreadable(
            "",
            "",
            std::io::ErrorKind::Other,
            &format!("{unavailable:?}"),
        ),
    }
}

/// The import's own failures as their codes: an invalid save, or the save folder not written.
fn import_failure(e: ImportFailure) -> ErrorCode {
    match e {
        ImportFailure::Invalid(e) => import_invalid(e),
        ImportFailure::Write(e) => file_failed(e),
    }
}

/// `saves.backups`: how many backups of each in-game save to keep (0 = none).
fn keep_backups(app: &AppHandle) -> usize {
    let read = |key: &str| {
        let state = app.try_state::<SettingsState>()?;
        let resolved = state.0.lock().resolve(key, &Scope::Global);
        resolved
            .inspect_err(|e| log::warn!("{key} unavailable: {e:?}"))
            .ok()?
            .value
    };
    usize::try_from(keys::Reader::new(read).int(keys::SAVES_BACKUPS)).unwrap_or(0)
}

/// Refuses to change the saves of the game that is open: its session rewrites the `.sav`.
fn ensure_closed(state: &AppState, game: &GameKey) -> Result<(), ErrorCode> {
    state.games.refuse_held(game)
}

// ---- Before a game opens ----

/// E04 and the launch backup, before the session reads the in-game save: a broken one is moved
/// aside and the open refused with `saveUnreadable`; one that cannot be read is left as it is
/// and the open refused with `saveReadFailed`; a good one is copied into the backups.
pub fn before_open(app: &AppHandle, save_dir: &Path, game: &GameKey) -> Result<(), ErrorCode> {
    check_save(save_dir, game, || keep_backups(app))
}

fn check_save(
    save_dir: &Path,
    game: &GameKey,
    keep: impl FnOnce() -> usize,
) -> Result<(), ErrorCode> {
    match saves::check_in_game(save_dir, game) {
        SaveHealth::Missing => Ok(()),
        SaveHealth::Fine => {
            // A backup that cannot be written must not stop the game: logged only.
            if let Err(e) = saves::backup(save_dir, game, BackupReason::Launch, now_ms(), keep()) {
                log::warn!("launch backup not made: {e}");
            }
            Ok(())
        }
        SaveHealth::Unreadable { cause, detail } => {
            log::warn!("in-game save of {game} not read: {detail}");
            Err(ErrorCode::SaveReadFailed { cause })
        }
        SaveHealth::Broken(why) => {
            log::warn!("in-game save of {game} unusable: {why}");
            let aside = saves::set_aside(save_dir, game, now_ms()).map_err(file_failed)?;
            let backup_at = saves::backups(save_dir, game).first().map(|b| b.at_ms);
            Err(ErrorCode::SaveUnreadable {
                game: game.clone(),
                aside,
                backup_at,
            })
        }
    }
}

// ---- DTOs (TypeScript generated into app/src/generated/app/ by src/contract.rs) ----

/// TypeScript: `SavesSummary` (generated). One row of V01.
#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "SavesSummary")]
pub struct SummaryDto {
    game: GameKey,
    in_game: bool,
    quick_count: usize,
    /// In-game save, quick saves and thumbnails.
    bytes: u64,
    /// Unix ms of the newest change.
    last_change: Option<u64>,
    /// An in-game save was set aside as unreadable (E04).
    broken: bool,
}

/// TypeScript: `SaveFile` (generated).
#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "SaveFile")]
pub(crate) struct FileDto {
    size: u64,
    modified: Option<u64>,
}

/// TypeScript: `QuickSave` (generated).
#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "QuickSave")]
pub(crate) struct QuickDto {
    slot: u8,
    /// Automatic, the game's quick slot or another numbered one.
    kind: SlotKind,
    size: u64,
    saved_at: Option<u64>,
    thumb_url: Option<String>,
    /// Made by an older version of its core: «Potrebbe non caricarsi».
    outdated: bool,
}

/// TypeScript: `SaveBackup` (generated).
#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "SaveBackup")]
pub(crate) struct BackupDto {
    name: String,
    at: u64,
    reason: BackupReason,
    size: u64,
    /// Whose version a conflict's copy is, if it said; null for the other reasons.
    device: Option<String>,
    /// What restoring it puts back: the in-game save,
    in_game: bool,
    /// these quick save slots (a conflict's copy),
    slots: Vec<u8>,
    /// and other files of the game.
    other_files: bool,
}

/// TypeScript: `GameSaves` (generated). V02.
#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "GameSaves")]
pub struct GameSavesDto {
    in_game: Option<FileDto>,
    quick: Vec<QuickDto>,
    backups: Vec<BackupDto>,
    broken: Vec<String>,
}

/// TypeScript: `ImportCandidate` (generated). The file chosen in V05, already read and recognised.
#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "ImportCandidate")]
pub struct ImportDto {
    /// What `saves_import` takes back: the file is held in memory until another one is picked
    /// (Android keeps no permission to a picked file, so it is not read again).
    handle: String,
    file_name: String,
    format: ImportFormat,
    /// Bytes of the save inside the file.
    size: u64,
}

/// What to export. TypeScript: `SaveExport` (generated).
#[derive(Deserialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "SaveExport")]
pub enum ExportWhat {
    InGame,
    Quick { slot: u8 },
}

// ---- Thumbnails of any game: emu://savethumb/<console>-<hex>/<slot>?v=<ms> ----

fn thumb_url(game: &GameKey, slot: u8, saved_at: Option<u64>) -> String {
    emudome_platform::protocol_url(
        "emu",
        &format!(
            "savethumb/{}/{slot}?v={}",
            game.file_stem(),
            saved_at.unwrap_or(0)
        ),
    )
}

/// `emu://savethumb/<console>-<hex>/<slot>`.
pub fn thumb_response(app: &AppHandle, rest: &str) -> tauri::http::Response<Vec<u8>> {
    use tauri::http::{header, Response, StatusCode};
    let bytes = rest.split_once('/').and_then(|(game, slot)| {
        let game = GameKey::from_file_stem(game)?;
        let slot: u8 = slot.parse().ok()?;
        let state = app.try_state::<AppState>()?;
        let thumb = saves::game_saves(&state.save_dir(), &game, slot)
            .quick
            .into_iter()
            .find(|q| q.slot == slot)?
            .thumb?;
        std::fs::read(thumb).ok()
    });
    let builder = Response::builder();
    match bytes {
        Some(b) => builder
            .header(header::CONTENT_TYPE, "image/png")
            .header(header::CACHE_CONTROL, "max-age=31536000, immutable")
            .body(b),
        None => builder.status(StatusCode::NOT_FOUND).body(Vec::new()),
    }
    .unwrap_or_else(crate::response_error)
}

// ---- Commands ----
//
// Each one reads or writes files (and waits for the one-time migration): it runs on a blocking
// thread of the async runtime (`crate::blocking`), never on the event loop.

/// V01: what each game has saved, for the list.
#[tauri::command]
pub async fn saves_summary(
    app: AppHandle,
    games: Vec<GameKey>,
    slots: u8,
) -> Result<Vec<SummaryDto>, ErrorCode> {
    crate::blocking(app, move |app| summary(app, games, slots)).await
}

fn summary(app: &AppHandle, games: Vec<GameKey>, slots: u8) -> Vec<SummaryDto> {
    crate::migration::wait(app);
    let save_dir = app.state::<AppState>().save_dir();
    games
        .into_iter()
        .map(|game| {
            let s = saves::game_saves(&save_dir, &game, slots);
            SummaryDto {
                in_game: s.in_game.is_some(),
                quick_count: s.quick.len(),
                bytes: s.bytes(),
                last_change: s.last_change().and_then(crate::unix_ms),
                broken: !s.broken.is_empty(),
                game,
            }
        })
        .collect()
}

/// V02: everything saved for one game.
#[tauri::command]
pub async fn saves_game(
    app: AppHandle,
    game: GameKey,
    slots: u8,
) -> Result<GameSavesDto, ErrorCode> {
    crate::blocking(app, move |app| game_detail(app, &game, slots)).await
}

fn game_detail(app: &AppHandle, game: &GameKey, slots: u8) -> GameSavesDto {
    crate::migration::wait(app);
    let s = saves::game_saves(&app.state::<AppState>().save_dir(), game, slots);
    GameSavesDto {
        in_game: s.in_game.map(|f| FileDto {
            size: f.size,
            modified: f.modified.and_then(crate::unix_ms),
        }),
        quick: s
            .quick
            .into_iter()
            .map(|q| {
                let saved_at = q.saved_at_ms;
                QuickDto {
                    slot: q.slot,
                    kind: q.kind,
                    size: q.file.size,
                    saved_at,
                    thumb_url: q.thumb.map(|_| thumb_url(game, q.slot, saved_at)),
                    outdated: q.outdated,
                }
            })
            .collect(),
        backups: s
            .backups
            .into_iter()
            .map(|b| BackupDto {
                name: b.name,
                at: b.at_ms,
                reason: b.reason,
                size: b.size,
                device: b.device,
                in_game: b.in_game,
                slots: b.slots,
                other_files: b.other_files,
            })
            .collect(),
        broken: s.broken,
    }
}

/// V04: puts a backup back; the current in-game save becomes a backup first.
#[tauri::command]
pub async fn saves_restore(app: AppHandle, game: GameKey, name: String) -> Result<(), ErrorCode> {
    crate::blocking(app, move |app| {
        crate::migration::wait(app);
        let state = app.state::<AppState>();
        ensure_closed(&state, &game)?;
        saves::restore(
            &state.saves_ready()?,
            &game,
            &name,
            now_ms(),
            keep_backups(app),
        )
        .map_err(file_failed)
    })
    .await?
}

/// E04: puts the newest backup back (after the broken save was set aside).
#[tauri::command]
pub async fn saves_restore_latest(app: AppHandle, game: GameKey) -> Result<(), ErrorCode> {
    crate::blocking(app, move |app| {
        crate::migration::wait(app);
        let state = app.state::<AppState>();
        ensure_closed(&state, &game)?;
        let save_dir = state.saves_ready()?;
        let newest = saves::backups(&save_dir, &game)
            .into_iter()
            .next()
            .ok_or_else(|| file_failed(std::io::Error::other("no backup")))?;
        saves::restore(&save_dir, &game, &newest.name, now_ms(), keep_backups(app))
            .map_err(file_failed)
    })
    .await?
}

/// E04: the folder that holds the game's saves (the unreadable one set aside included) in the
/// system's file manager. The desktop only: `storageFolderUnavailable` where it cannot open.
#[tauri::command]
pub async fn saves_open_folder(app: AppHandle, game: GameKey) -> Result<(), ErrorCode> {
    crate::blocking(app, move |app| {
        crate::migration::wait(app);
        let save_dir = app.state::<AppState>().save_dir();
        let folder = emudome_core::GameFiles::new(&save_dir, &game)
            .dir()
            .to_path_buf();
        emudome_platform::open_folder(&folder).map_err(|e| {
            log::warn!("saves: {} not opened: {e}", folder.display());
            ErrorCode::StorageFolderUnavailable
        })
    })
    .await?
}

/// V03: deletes a quick save and its thumbnail.
#[tauri::command]
pub async fn saves_delete_quick(app: AppHandle, game: GameKey, slot: u8) -> Result<(), ErrorCode> {
    crate::blocking(app, move |app| {
        crate::migration::wait(app);
        let state = app.state::<AppState>();
        ensure_closed(&state, &game)?;
        saves::delete_quick(&state.saves_ready()?, &game, slot).map_err(file_failed)
    })
    .await?
}

/// V03 / V02: copies the in-game save or a quick save where the user chooses (the desktop's save
/// dialog, Android's `ACTION_CREATE_DOCUMENT`, Trello #314). `false` = the save dialog was
/// cancelled. The file is read first (a save that cannot be read asks the user nothing) and
/// written whole or not at all (`export.rs`).
#[tauri::command]
pub async fn saves_export(
    app: AppHandle,
    game: GameKey,
    what: ExportWhat,
) -> Result<bool, ErrorCode> {
    crate::blocking(app, move |app| {
        crate::migration::wait(app);
        let save_dir = app.state::<AppState>().save_dir();
        let files = emudome_core::GameFiles::new(&save_dir, &game);
        let source = match what {
            ExportWhat::InGame => files.sram.clone(),
            ExportWhat::Quick { slot } => files.slot(slot),
        };
        let bytes = std::fs::read(&source).map_err(file_failed)?;
        let name = export_name(app, &game, &what);
        let request = emudome_platform::SaveRequest {
            name: &name,
            mime: "application/octet-stream",
            filter: "",
            extensions: &[],
        };
        crate::export::export_bytes(app, &request, &bytes)
            .map(|written| written.is_some())
            .map_err(|e| {
                log::warn!("saveFileFailed: export not written: {e}");
                ErrorCode::SaveFileFailed {
                    cause: emudome_core::IoCause::from(e.kind),
                }
            })
    })
    .await?
}

/// The name the export dialog suggests: the ROM's file name, as other emulators name their
/// saves (`Gioco.sav`, `Gioco.slot2.state`); the key when the game is not in the library.
fn export_name(app: &AppHandle, game: &GameKey, what: &ExportWhat) -> String {
    let base = crate::library::path_of(app, game)
        .and_then(|p| p.file_stem().map(|s| s.to_string_lossy().into_owned()))
        .unwrap_or_else(|| game.file_stem());
    match what {
        ExportWhat::InGame => format!("{base}.sav"),
        ExportWhat::Quick { slot } => format!("{base}.slot{slot}.state"),
    }
}

/// The file picked for an import (V05), read once and held until it is imported or another file
/// is picked.
struct PickedImport {
    id: u64,
    name: String,
    bytes: Vec<u8>,
}

static PICKED_IMPORT: Mutex<Option<PickedImport>> = Mutex::new(None);
static PICK_SEQ: AtomicU64 = AtomicU64::new(0);

/// `saveSourceUnreadable` for a picker that failed, or `saveImportInvalid` for a file too large
/// to be a save.
fn pick_failed(e: PickFileError) -> ErrorCode {
    match e {
        PickFileError::TooLarge { size } => {
            log::warn!("saveImportInvalid: picked file of {size} bytes");
            ErrorCode::SaveImportInvalid
        }
        PickFileError::Unreadable { kind, detail } => source_unreadable("", "", kind, &detail),
    }
}

/// V05 step 1 on a blocking thread: the picker, the file read once, recognised. `None` = cancelled.
fn pick_import(app: &AppHandle) -> Result<Option<ImportDto>, ErrorCode> {
    let picked = match emudome_platform::pick_save_file(app, saves::MAX_IMPORT_BYTES) {
        Ok(Some(picked)) => picked,
        Ok(None) => return Ok(None),
        Err(e) => return Err(pick_failed(e)),
    };
    let file_name = picked.name.unwrap_or_default();
    let (format, data) = saves::parse_import(&picked.bytes, &file_name).map_err(import_invalid)?;
    let size = data.len() as u64;
    let id = PICK_SEQ.fetch_add(1, Ordering::Relaxed) + 1;
    *PICKED_IMPORT.lock() = Some(PickedImport {
        id,
        name: file_name.clone(),
        bytes: picked.bytes,
    });
    Ok(Some(ImportDto {
        handle: format!("picked:{id}"),
        file_name,
        format,
        size,
    }))
}

/// V05 step 1: picks a file and recognises it. `None` = cancelled.
#[tauri::command]
pub async fn saves_import_pick(app: AppHandle) -> Result<Option<ImportDto>, ErrorCode> {
    crate::blocking(app, pick_import).await?
}

/// The file behind `handle` (from [`saves_import_pick`]): its name and bytes. Another file picked
/// since replaces it: then it is no longer held.
fn held_import(handle: &str) -> Result<(String, Vec<u8>), ErrorCode> {
    let id = handle
        .strip_prefix("picked:")
        .and_then(|n| n.parse::<u64>().ok());
    let held = PICKED_IMPORT.lock();
    match held.as_ref() {
        Some(picked) if Some(picked.id) == id => Ok((picked.name.clone(), picked.bytes.clone())),
        Some(_) | None => Err(file_failed(std::io::Error::new(
            std::io::ErrorKind::NotFound,
            format!("picked file {handle} is no longer held"),
        ))),
    }
}

/// V05 «Importa e sostituisci»: the picked file becomes the in-game save of `game`; the current
/// one becomes a backup first.
#[tauri::command]
pub async fn saves_import(app: AppHandle, file: String, game: GameKey) -> Result<(), ErrorCode> {
    crate::blocking(app, move |app| {
        crate::migration::wait(app);
        let state = app.state::<AppState>();
        ensure_closed(&state, &game)?;
        let (name, bytes) = held_import(&file)?;
        saves::import_file(
            &state.saves_ready()?,
            &game,
            &name,
            &bytes,
            now_ms(),
            keep_backups(app),
        )
        .map_err(import_failure)
    })
    .await?
}

/// A found save paired with its game. TypeScript: `SaveMatch` (generated).
#[derive(Serialize, Deserialize, TS)]
#[ts(export_to = "app/", rename = "SaveMatch")]
pub struct MatchDto {
    /// Where the save is: a path (the desktop) or a document URI (Android).
    file: String,
    /// Its file name: the extension tells the format.
    name: String,
    game: GameKey,
}

/// What a chosen folder offers. TypeScript: `FolderSaves` (generated).
#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "FolderSaves")]
pub struct FolderSavesDto {
    folder: String,
    /// Saves found that can be imported.
    found: usize,
    /// The ones that belong to a game of `games`, one per game.
    matches: Vec<MatchDto>,
}

/// The modification time of a document, Unix ms (0 = the provider does not say).
fn mtime_of(ms: u64) -> Option<SystemTime> {
    (ms > 0).then(|| UNIX_EPOCH + Duration::from_millis(ms))
}

/// The file name of a library game's ROM: its path's, or a picked document's display name.
fn rom_file_name(app: &AppHandle, game: &GameKey) -> Option<String> {
    let path = crate::library::path_of(app, game)?;
    let text = path.to_string_lossy();
    if emudome_platform::is_content_uri(&text) {
        // The provider's name; the URI's own spelling when it cannot answer.
        emudome_platform::document_name(&text)
            .or_else(|| emudome_platform::document_name_from_uri(&text))
    } else {
        path.file_name().map(|n| n.to_string_lossy().into_owned())
    }
}

/// The saves of the picked folder, read where they are: a desktop path or a document of a tree.
fn read_at(docs: &PlatformDocuments, at: &str) -> Option<Vec<u8>> {
    if emudome_platform::is_content_uri(at) {
        saves::read_import_document(docs, at)
            .inspect_err(|e| log::warn!("save document {at}: {e}"))
            .ok()
    } else {
        std::fs::read(at)
            .inspect_err(|e| log::warn!("save file {at}: {e}"))
            .ok()
    }
}

/// First run S06 (DeSmuME, «Un’altra cartella o un altro emulatore»): picks a folder and pairs
/// the saves in it with the library games `games` by the file name of their ROM, as other
/// emulators name saves. The folder's read permission (Android) is given back by
/// [`saves_import_many`]. `None` = cancelled.
#[tauri::command]
pub async fn saves_import_folder(
    app: AppHandle,
    what: FolderImport,
    games: Vec<GameKey>,
) -> Result<Option<FolderSavesDto>, ErrorCode> {
    crate::blocking(app, move |app| folder_saves(app, what, &games)).await?
}

fn folder_saves(
    app: &AppHandle,
    what: FolderImport,
    games: &[GameKey],
) -> Result<Option<FolderSavesDto>, ErrorCode> {
    let folder = match emudome_platform::pick_save_folder(app) {
        Ok(Some(folder)) => folder,
        Ok(None) => return Ok(None),
        Err(e) => return Err(picker_failed(e)),
    };
    let docs = PlatformDocuments::new(app);
    let (label, listed) = match folder {
        PickedFolder::Path(dir) => {
            let at = dir.to_string_lossy().into_owned();
            let listed = saves::list_dir(&dir)
                .map_err(|e| source_unreadable("", &at, e.kind(), &e.to_string()))?;
            (at, listed)
        }
        PickedFolder::Tree(tree) => {
            let mut budget = emudome_core::library::LOADING_BUDGET;
            let children = emudome_core::library::list_when_ready(&docs, &tree, None, &mut budget)
                .map_err(|e| {
                    if e.kind == std::io::ErrorKind::WouldBlock {
                        log::warn!("save import: {tree}: still loading on its provider");
                    }
                    // A folder whose permission the system took back (uninstall with the data kept,
                    // a revoked grant) cannot be listed: the interface says so, not a generic failure.
                    if emudome_platform::document_tree_permitted(&tree) == Some(false) {
                        source_unreadable(
                            "",
                            &tree,
                            std::io::ErrorKind::PermissionDenied,
                            "permission given back",
                        )
                    } else {
                        document_failed("", &tree, e)
                    }
                })?;
            let listed = children
                .into_iter()
                .filter(|c| !c.dir)
                .map(|c| saves::Listed {
                    at: c.uri,
                    name: c.name,
                    modified: mtime_of(c.mtime),
                })
                .collect();
            (tree, listed)
        }
    };
    let found = saves::find_saves(listed, what, |at| read_at(&docs, at));
    let roms: Vec<(String, GameKey)> = games
        .iter()
        .filter_map(|g| Some((rom_file_name(app, g)?, g.clone())))
        .collect();
    let matches = saves::match_saves(&found, &roms)
        .into_iter()
        .map(|m| MatchDto {
            file: m.file.at,
            name: m.file.name,
            game: m.game,
        })
        .collect();
    Ok(Some(FolderSavesDto {
        folder: label,
        found: found.len(),
        matches,
    }))
}

/// The bytes of one save file of an import: a document (read through its descriptor), or a path.
fn read_save(app: &AppHandle, at: &str, name: &str) -> Result<Vec<u8>, ErrorCode> {
    if emudome_platform::is_content_uri(at) {
        let docs = PlatformDocuments::new(app);
        saves::read_import_document(&docs, at).map_err(|e| document_failed(name, at, e))
    } else {
        std::fs::read(at).map_err(file_failed)
    }
}

fn import_match(app: &AppHandle, state: &AppState, m: &MatchDto) -> Result<(), ErrorCode> {
    ensure_closed(state, &m.game)?;
    let bytes = read_save(app, &m.file, &m.name)?;
    saves::import_file(
        &state.saves_ready()?,
        &m.game,
        &m.name,
        &bytes,
        now_ms(),
        keep_backups(app),
    )
    .map_err(import_failure)
}

/// Gives the read permission of a picked folder back after its import, unless the library keeps
/// that folder (its games need the permission). Nothing on the desktop.
fn release_folder(app: &AppHandle, folder: &str) {
    if emudome_platform::is_content_uri(folder)
        && !crate::library::folders(app).iter().any(|f| f == folder)
    {
        emudome_platform::release_document_tree(folder);
    }
}

/// Imports every pair (each current in-game save becomes a backup first). Answers how many
/// were imported; the first failure stops and is the error. `folder` is the picked folder the
/// pairs came from: its permission is given back afterwards, whatever the outcome.
#[tauri::command]
pub async fn saves_import_many(
    app: AppHandle,
    matches: Vec<MatchDto>,
    folder: String,
) -> Result<usize, ErrorCode> {
    crate::blocking(app, move |app| {
        crate::migration::wait(app);
        let state = app.state::<AppState>();
        let done = matches
            .iter()
            .try_fold(0, |done, m| import_match(app, &state, m).map(|()| done + 1));
        release_folder(app, &folder);
        done
    })
    .await?
}

#[cfg(test)]
mod tests {
    use super::{check_save, ErrorCode, GameKey, IoCause, Path};

    #[test]
    fn only_a_broken_save_is_moved_aside_before_a_game() {
        let dir = std::env::temp_dir().join(format!("emudome-check-save-{}", std::process::id()));
        let game = GameKey::parse("gba:1a").expect("a key");
        let sav = dir.join("gba/1a/game.sav");
        std::fs::create_dir_all(dir.join("gba/1a")).expect("the game's folder");
        std::fs::write(&sav, b"").expect("an empty save");
        assert!(matches!(
            check_save(&dir, &game, || 3),
            Err(ErrorCode::SaveUnreadable { .. })
        ));
        assert!(!sav.exists(), "moved aside");

        // A NUL byte: a path no system can look at.
        assert_eq!(
            check_save(Path::new("sav\0es"), &game, || 3),
            Err(ErrorCode::SaveReadFailed {
                cause: IoCause::Other
            })
        );
        let _ = std::fs::remove_dir_all(&dir);
    }
}
