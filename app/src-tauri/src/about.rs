//! The «Informazioni» page's actions (Trello #44): the licences (`about.lic`) and exporting the
//! log (`about.log`).
//!
//! The licences are never typed here: EmuDome's comes from the workspace's `Cargo.toml`, each
//! core's from `cores.lock` (compiled into `emudome-platform`, `shipped_cores`), and the other
//! components' list is `THIRD_PARTY.md`, generated from the dependency trees. Their texts are the
//! files the packages carry (`package/<platform>.json`, written by `scripts/cores.mjs`):
//! `LICENSE.txt` and `THIRD_PARTY.md` at the resources' root, the cores' under `cores/notices/`.
//! The Android package has no resources folder: the same files, under the same paths, are the
//! APK's assets (the list `licence-assets.json`, copied by Gradle's `emudomeLicences`), read
//! through the platform crate (`emudome_platform::package_text`). A development build has no
//! resources folder of its own: it reads the same files in the repository.

use std::path::PathBuf;

use emudome_core::ErrorCode;
use serde::Serialize;
use tauri::{AppHandle, Manager};
use ts_rs::TS;

/// What a licence row is about.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/")]
pub enum LicenceKind {
    /// EmuDome itself.
    App,
    /// An emulation core (its `name` is the core's).
    Core,
    /// The libraries EmuDome is built with (Rust crates, npm packages): `THIRD_PARTY.md`.
    Components,
}

/// One row of the licences page. TypeScript: `Licence` (generated).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/")]
pub struct Licence {
    /// `emudome`, a core's id (`mgba`), or `components`.
    pub id: String,
    pub kind: LicenceKind,
    /// The core's or the app's name; empty for the components (the interface names them).
    pub name: String,
    /// The consoles a core runs (`GB, GBC, GBA`), empty otherwise.
    pub consoles: String,
    /// An SPDX expression; empty for the components (each has its own, in the file).
    pub spdx: String,
    pub version: String,
    /// Where the source is (the repository at the pinned commit for a core).
    pub source: String,
    /// The licence files, read with `about_licence_text`.
    pub files: Vec<String>,
}

/// The file EmuDome's licence is packaged as (`package/<platform>.json`).
const APP_LICENCE: &str = "LICENSE.txt";
/// The other components' list, packaged at the resources' root.
const COMPONENTS: &str = "THIRD_PARTY.md";

/// Every row, EmuDome first, then the cores this build ships, then the other components.
pub fn licences() -> Vec<Licence> {
    licences_for(emudome_platform::CORES_PLATFORM.unwrap_or_default())
}

/// [`licences`] for the cores a build for `platform` ships.
fn licences_for(platform: &str) -> Vec<Licence> {
    let mut rows = vec![Licence {
        id: "emudome".into(),
        kind: LicenceKind::App,
        name: "EmuDome".into(),
        consoles: String::new(),
        spdx: env!("CARGO_PKG_LICENSE").into(),
        version: env!("CARGO_PKG_VERSION").into(),
        source: env!("CARGO_PKG_REPOSITORY").into(),
        files: vec![APP_LICENCE.into()],
    }];
    rows.extend(
        emudome_platform::shipped_cores(platform)
            .into_iter()
            .map(|c| Licence {
                source: format!("{}/tree/{}", c.repo, c.commit),
                id: c.id,
                kind: LicenceKind::Core,
                name: c.name,
                consoles: c.consoles,
                spdx: c.spdx,
                version: c.version,
                files: c.notices,
            }),
    );
    rows.push(Licence {
        id: "components".into(),
        kind: LicenceKind::Components,
        name: String::new(),
        consoles: String::new(),
        spdx: String::new(),
        version: String::new(),
        source: env!("CARGO_PKG_REPOSITORY").into(),
        files: vec![COMPONENTS.into()],
    });
    rows
}

/// Where `file` of row `id` is packaged, relative to the resources' root; `None` for a file the
/// row does not list (no other path is ever read).
fn packaged_path(rows: &[Licence], id: &str, file: &str) -> Option<String> {
    let row = rows.iter().find(|r| r.id == id)?;
    if !row.files.iter().any(|f| f == file) {
        return None;
    }
    Some(match row.kind {
        LicenceKind::App | LicenceKind::Components => file.to_owned(),
        LicenceKind::Core => format!("cores/notices/{file}"),
    })
}

/// The same file in the repository, for a development build (`cores/notices/<platform>/`).
fn repo_path(packaged: &str) -> PathBuf {
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..");
    match packaged.strip_prefix("cores/notices/") {
        Some(file) => root
            .join("cores/notices")
            .join(emudome_platform::CORES_PLATFORM.unwrap_or_default())
            .join(file),
        None if packaged == APP_LICENCE => root.join("LICENSE"),
        None => root.join(packaged),
    }
}

/// The licences page's rows.
#[tauri::command]
pub fn about_licences() -> Vec<Licence> {
    licences()
}

/// The text of one licence file of a row.
#[tauri::command]
pub async fn about_licence_text(
    app: AppHandle,
    id: String,
    file: String,
) -> Result<String, ErrorCode> {
    crate::blocking(app, move |app| {
        let Some(packaged) = packaged_path(&licences(), &id, &file) else {
            log::warn!("licence {id}: no file {file}");
            return Err(ErrorCode::LicenceUnreadable);
        };
        // The APK's assets (Android only: the desktop's answer is none).
        if let Some(text) = emudome_platform::package_text(&packaged) {
            return Ok(text);
        }
        let mut tried = Vec::new();
        if let Ok(dir) = app.path().resource_dir() {
            tried.push(dir.join(&packaged));
        }
        if cfg!(debug_assertions) {
            tried.push(repo_path(&packaged));
        }
        let mut last = String::from("no resources folder");
        for path in tried {
            match std::fs::read(&path) {
                Ok(bytes) => return Ok(String::from_utf8_lossy(&bytes).into_owned()),
                Err(e) => last = format!("{}: {e}", path.display()),
            }
        }
        log::warn!("licence {id} {file} not read: {last}");
        Err(ErrorCode::LicenceUnreadable)
    })
    .await?
}

/// `about.log`: this run's log file, saved where the user chooses (the desktop's save dialog,
/// Android's `ACTION_CREATE_DOCUMENT`, Trello #314). `None` when the dialog was cancelled, else
/// the name of the file written.
#[tauri::command]
pub async fn about_export_log(app: AppHandle) -> Result<Option<String>, ErrorCode> {
    crate::blocking(app, |app| {
        if emudome_platform::log_file::current().is_none() {
            return Err(ErrorCode::LogUnavailable);
        }
        let failed = |kind: std::io::ErrorKind, detail: &dyn std::fmt::Display| {
            log::warn!("log not exported: {detail}");
            ErrorCode::LogExportFailed {
                cause: emudome_core::IoCause::from(kind),
            }
        };
        // Read before the dialog: a log that cannot be read asks the user nothing.
        let bytes = emudome_platform::log_file::read_current().map_err(|e| failed(e.kind(), &e))?;
        let request = emudome_platform::SaveRequest {
            name: emudome_platform::log_file::FILE_NAME,
            mime: "text/plain",
            filter: "Log",
            extensions: &["log"],
        };
        let name =
            crate::export::export_bytes(app, &request, &bytes).map_err(|e| failed(e.kind, &e))?;
        if let Some(name) = &name {
            log::info!("log exported as {name}");
        }
        Ok(name)
    })
    .await?
}

/// Starts writing the log file in `<app local data>/logs/` (setup, once the folder is known).
pub fn attach_log(app: &AppHandle) {
    let Some(dir) = crate::dirs::local_or_log(app, "the log file") else {
        return;
    };
    match emudome_platform::log_file::attach(&dir.join("logs")) {
        Ok(path) => log::info!("log file: {}", path.display()),
        Err(e) => log::warn!("no log file in this run: {e}"),
    }
}

#[cfg(test)]
mod tests {
    use super::{licences, licences_for, packaged_path, repo_path, LicenceKind};

    #[test]
    fn the_rows_are_the_app_the_shipped_cores_and_the_components() {
        let rows = licences();
        assert_eq!(rows[0].id, "emudome");
        assert_eq!(rows[0].spdx, "GPL-3.0-or-later");
        assert_eq!(rows.last().map(|r| r.kind), Some(LicenceKind::Components));
        for core in rows.iter().filter(|r| r.kind == LicenceKind::Core) {
            assert!(!core.spdx.is_empty(), "{}", core.id);
            assert!(core.source.contains("/tree/"), "{}", core.id);
            assert!(!core.files.is_empty(), "{}", core.id);
        }
    }

    #[test]
    fn only_the_files_a_row_lists_are_read() {
        let rows = licences();
        assert_eq!(
            packaged_path(&rows, "emudome", "LICENSE.txt").as_deref(),
            Some("LICENSE.txt")
        );
        assert_eq!(packaged_path(&rows, "emudome", "../secret"), None);
        assert_eq!(packaged_path(&rows, "nobody", "LICENSE.txt"), None);
        assert_eq!(
            packaged_path(&rows, "components", "THIRD_PARTY.md").as_deref(),
            Some("THIRD_PARTY.md")
        );
        if let Some(core) = rows.iter().find(|r| r.kind == LicenceKind::Core) {
            let file = &core.files[0];
            assert_eq!(
                packaged_path(&rows, &core.id, file),
                Some(format!("cores/notices/{file}"))
            );
        }
    }

    /// The Android APK carries every text its licences page asks for, under the path `about.rs` reads
    /// it at: each file of each row of an Android build is in `licence-assets.json` (the list Gradle's
    /// `emudomeLicences` copies; `scripts/cores.mjs check` holds it equal to what `cores.lock` gives).
    #[test]
    fn the_android_assets_hold_every_text_the_page_reads() {
        let list = repo_path("crates/emudome-platform/android/licence-assets.json");
        let list: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(&list).expect("the asset list")).unwrap();
        let assets = list["assets"].as_array().expect("assets");
        let into: Vec<&str> = assets.iter().filter_map(|a| a["into"].as_str()).collect();
        // A release APK: the cores it ships, `ship_debug` ones apart (listed, `debug_only`).
        let rows = licences_for("android-arm64-v8a");
        let mut read = 0;
        for row in &rows {
            for file in &row.files {
                let packaged = packaged_path(&rows, &row.id, file).expect("a listed file");
                assert!(
                    into.contains(&packaged.as_str()),
                    "{packaged} is not an asset"
                );
                read += 1;
            }
        }
        assert!(read >= 3, "the app, the cores and the components: {read}");
        // And nothing else is packaged: every asset is some row's file, or the cores' source offer
        // (shipped as a file; no row shows it) or a debug-only core's.
        let wanted: Vec<String> = rows
            .iter()
            .flat_map(|r| {
                r.files
                    .iter()
                    .filter_map(|f| packaged_path(&rows, &r.id, f))
            })
            .collect();
        for asset in assets {
            let into = asset["into"].as_str().expect("into");
            assert!(
                wanted.iter().any(|w| w == into)
                    || into == "cores/SOURCES.md"
                    || asset["debug_only"] == true,
                "{into} is packaged but no row reads it"
            );
        }
    }

    #[test]
    fn a_development_build_reads_the_repository_files() {
        assert!(repo_path("LICENSE.txt").ends_with("LICENSE"));
        assert!(repo_path("THIRD_PARTY.md").ends_with("THIRD_PARTY.md"));
        assert!(repo_path("LICENSE.txt").exists());
        assert!(repo_path("THIRD_PARTY.md").exists());
    }
}
