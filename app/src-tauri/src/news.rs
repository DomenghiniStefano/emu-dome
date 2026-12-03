//! «Novità» (Trello #209, `emudome_core::news`): every version's notes for the interface, and the
//! notification of a new version, told once per device.
//!
//! At each start, on a blocking thread: the version told last is read from
//! `<app local data>/news/told` (a marker, per device, never synced, like the first run's), the
//! core decides ([`emudome_core::news::announce`]), and a «Novità» notice is recorded in the
//! notification centre (X03) before the marker is written, so a failed write tells again at the
//! next start rather than never. A marker that cannot be read leaves both alone for this run.

use std::path::PathBuf;

use emudome_core::news::{self, Announce, ReleaseNotes};
use emudome_core::notifications::Notice;
use emudome_core::settings::{keys, Scope};
use tauri::AppHandle;

fn marker(app: &AppHandle) -> Option<PathBuf> {
    crate::dirs::local_or_log(app, "news marker").map(|dir| dir.join("news").join("told"))
}

/// Tells the interface about this version once, as the core decides, off the setup's thread.
pub fn start(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || check(&app));
}

fn check(app: &AppHandle) {
    let Some(path) = marker(app) else {
        return;
    };
    let told = match news::read_told(&path) {
        Ok(told) => told,
        Err(e) => {
            log::warn!("news: marker not read ({}): {e}", path.display());
            return;
        }
    };
    let installed = env!("CARGO_PKG_VERSION");
    let used_before = crate::first_run::done(app) || crate::library::is_set_up(app);
    let switch_on =
        keys::Reader::new(crate::settings::resolver(app, &Scope::Global)).bool(keys::GENERAL_NEWS);
    let has_notes = news::all().iter().any(|n| n.version == installed);
    let decision = news::announce(
        installed,
        told.as_deref(),
        used_before,
        switch_on,
        has_notes,
    );
    log::info!("news: {installed} (told {told:?}): {decision:?}");
    match decision {
        Announce::Nothing => return,
        Announce::Remember => {}
        Announce::Tell => {
            let notice = Notice::News {
                version: installed.to_owned(),
            };
            if let Err(e) = crate::notifications::record_now(app, notice) {
                log::warn!("news: notice not recorded, told again at the next start: {e:?}");
                return;
            }
        }
    }
    if let Err(e) = news::write_told(&path, installed) {
        log::warn!("news: marker not written ({}): {e}", path.display());
    }
}

/// Every version's notes this build carries, newest first (Settings › Informazioni › Novità).
#[tauri::command]
pub fn news_list() -> Vec<ReleaseNotes> {
    news::all()
}
