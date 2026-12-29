//! Tauri side of a game's cheats (L08, Trello #287; `emudome_core::cheats`): the commands the
//! interface calls (through `app/src/emu.ts` only). The file is read and written here, off the
//! emulation thread; when the game is the open one its session gets the new codes at once.
//!
//! An unreadable cheats file is never written over: a change is refused with `cheatsReadFailed`
//! until it reads again (engineering rule 1).

use emudome_core::cheats::{self, Cheat, CheatFormat, CheatProblem, Found};
use emudome_core::{ErrorCode, GameFiles, GameKey, IoCause};
use emudome_platform::PickFileError;
use serde::Serialize;
use tauri::{AppHandle, Manager};
use ts_rs::TS;

use crate::AppState;
use emudome_core::Command;

/// A game's cheats, and whether its console's core takes any. TypeScript: `GameCheats`.
#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "GameCheats")]
pub struct CheatsDto {
    /// False on the 3DS (Azahar takes no cheats): the interface shows them disabled.
    supported: bool,
    /// What the editor's «Formato» offers, the first one for a new code.
    formats: Vec<CheatFormat>,
    cheats: Vec<Cheat>,
}

/// The game's files, where the saves are now: refused while they cannot be used (their folder
/// not there, a move under way), so a chosen folder is never made by a cheat written into it.
fn files(app: &AppHandle, game: &GameKey) -> Result<GameFiles, ErrorCode> {
    crate::migration::wait(app);
    Ok(GameFiles::new(
        &app.state::<AppState>().saves_ready()?,
        game,
    ))
}

/// The game's cheats; `cheatsReadFailed` when the file is there but unreadable.
fn current(files: &GameFiles) -> Result<Vec<Cheat>, ErrorCode> {
    match cheats::read(files) {
        Found::Missing => Ok(Vec::new()),
        Found::Cheats(list) => Ok(list),
        Found::Unreadable(e) => {
            log::warn!("cheatsReadFailed {}: {e}", files.dir().display());
            Err(ErrorCode::CheatsReadFailed {
                cause: IoCause::of(&e),
            })
        }
    }
}

/// Writes `list` (already cleaned) as the game's cheats and, if it is the open game, sends the
/// enabled codes to its session.
fn store(
    app: &AppHandle,
    game: &GameKey,
    files: &GameFiles,
    list: &[Cheat],
) -> Result<(), ErrorCode> {
    cheats::write(files, list).map_err(|e| {
        log::warn!("cheatsWriteFailed {}: {e}", files.dir().display());
        ErrorCode::CheatsWriteFailed {
            cause: IoCause::of(&e),
        }
    })?;
    let codes = cheats::enabled_codes(list);
    app.state::<AppState>()
        .games
        .send_to(game, Command::SetCheats(codes));
    Ok(())
}

fn ensure_supported(game: &GameKey) -> Result<(), ErrorCode> {
    if cheats::supported(game.console()) {
        Ok(())
    } else {
        Err(ErrorCode::CheatsUnsupported)
    }
}

/// L08: the game's cheats.
#[tauri::command]
pub async fn cheats_get(app: AppHandle, game: GameKey) -> Result<CheatsDto, ErrorCode> {
    crate::blocking(app, move |app| {
        let supported = cheats::supported(game.console());
        let cheats = current(&files(app, &game)?)?;
        let formats = cheats::formats(game.console()).to_vec();
        Ok(CheatsDto {
            supported,
            formats,
            cheats,
        })
    })
    .await?
}

/// L08: the lines of a code being typed that are not `format` codes of the game's console.
#[tauri::command]
pub fn cheats_check(game: GameKey, format: CheatFormat, code: String) -> Vec<CheatProblem> {
    cheats::check(game.console(), format, &code)
}

/// L08: `list` becomes the game's cheats (added, edited, switched, removed, reordered): what was
/// saved comes back, trimmed. `cheatInvalid` when one has no code, `cheatMalformed` when one that
/// names a format does not have its shape.
#[tauri::command]
pub async fn cheats_set(
    app: AppHandle,
    game: GameKey,
    list: Vec<Cheat>,
) -> Result<Vec<Cheat>, ErrorCode> {
    crate::blocking(app, move |app| {
        ensure_supported(&game)?;
        let list = cheats::cleaned(list).ok_or(ErrorCode::CheatInvalid)?;
        if let Some(line) = cheats::malformed_line(game.console(), &list) {
            return Err(ErrorCode::CheatMalformed { line });
        }
        let files = files(app, &game)?;
        // Never over a file that does not read.
        current(&files)?;
        store(app, &game, &files, &list)?;
        Ok(list)
    })
    .await?
}

/// `cheatsFileUnreadable` / `cheatsFileInvalid` for a picker that failed.
fn pick_failed(e: PickFileError) -> ErrorCode {
    match e {
        PickFileError::TooLarge { size } => {
            log::warn!("cheatsFileInvalid: picked file of {size} bytes");
            ErrorCode::CheatsFileInvalid
        }
        PickFileError::Unreadable { kind, detail } => {
            log::warn!("cheatsFileUnreadable: {detail}");
            ErrorCode::CheatsFileUnreadable {
                cause: IoCause::from(kind),
            }
        }
    }
}

/// L08 «Importa»: picks a RetroArch `.cht` file and adds its cheats after the game's own, as the
/// file has them switched. The new list comes back; `None` = cancelled.
#[tauri::command]
pub async fn cheats_import(app: AppHandle, game: GameKey) -> Result<Option<Vec<Cheat>>, ErrorCode> {
    crate::blocking(app, move |app| {
        ensure_supported(&game)?;
        let files = files(app, &game)?;
        // Read first: an unreadable file is said before the picker opens.
        let mut list = current(&files)?;
        let picked = match emudome_platform::pick_cheats_file(app, cheats::MAX_IMPORT_BYTES) {
            Ok(Some(picked)) => picked,
            Ok(None) => return Ok(None),
            Err(e) => return Err(pick_failed(e)),
        };
        let added = cheats::parse_cht(&String::from_utf8_lossy(&picked.bytes));
        if added.is_empty() {
            log::warn!("cheatsFileInvalid: no cheat codes in {:?}", picked.name);
            return Err(ErrorCode::CheatsFileInvalid);
        }
        log::info!("{} cheats imported for {game}", added.len());
        list.extend(added);
        store(app, &game, &files, &list)?;
        Ok(Some(list))
    })
    .await?
}
