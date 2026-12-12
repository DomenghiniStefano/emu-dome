//! Saving bytes where the user chooses (`about.log`, the saves' «Esporta…»; Trello #314): the
//! system's save dialog, then the write that suits what it gave.
//!
//! - Desktop: a path, written with the atomic helper (temp file, fsync, rename): never a half
//!   file where an old one was.
//! - Android: a `content://` document `ACTION_CREATE_DOCUMENT` created empty, written through
//!   its descriptor by `emudome_platform::write_save_document`, which deletes it when the write
//!   fails: an error leaves no file behind. A rename over a URI is not possible.
//!
//! The callers read their bytes first (a source that cannot be read fails before the user is
//! asked anything), then call [`export_bytes`]. A failure is a [`SaveFileError`]: its `kind`
//! becomes the `IoCause` of the caller's `ErrorCode`, its `detail` (which may name a path) goes
//! to the log only.

use std::path::{Path, PathBuf};

use emudome_platform::{SaveFileError, SaveRequest, SaveTarget};
use tauri::{AppHandle, Manager};

/// Asks where to save (`request`) and writes `bytes` there. `Ok(None)` when the user cancels,
/// else the name of the file written: the file's name, or the document's display name.
/// Blocks on the dialog and the provider: run it on a blocking thread.
pub fn export_bytes(
    app: &AppHandle,
    request: &SaveRequest,
    bytes: &[u8],
) -> Result<Option<String>, SaveFileError> {
    let Some(target) = emudome_platform::pick_save_target(app, request)? else {
        return Ok(None);
    };
    let cache = || {
        app.path()
            .app_cache_dir()
            .map_err(|e| SaveFileError::other(format!("no cache folder: {e}")))
    };
    write_target(target, request.name, bytes, cache).map(Some)
}

/// Writes `bytes` to what the dialog chose and answers the name of the file written
/// (`requested`, the name that was suggested, when a document's provider gave none). `cache`
/// finds the app's cache folder, asked only for a document (it is the Tauri runtime's, kept out
/// of what the tests reach).
fn write_target(
    target: SaveTarget,
    requested: &str,
    bytes: &[u8],
    cache: impl FnOnce() -> Result<PathBuf, SaveFileError>,
) -> Result<String, SaveFileError> {
    match target {
        SaveTarget::Path(path) => {
            emudome_core::write_atomic(&path, bytes).map_err(|e| SaveFileError {
                kind: e.kind(),
                detail: format!("{}: {e}", path.display()),
            })?;
            Ok(file_name(&path, requested))
        }
        SaveTarget::Document { uri, name } => {
            emudome_platform::write_save_document(&uri, bytes, &cache()?)?;
            Ok(name
                .filter(|n| !n.is_empty())
                .unwrap_or_else(|| requested.to_owned()))
        }
    }
}

fn file_name(path: &Path, requested: &str) -> String {
    path.file_name().map_or_else(
        || requested.to_owned(),
        |n| n.to_string_lossy().into_owned(),
    )
}

#[cfg(test)]
mod tests {
    use super::write_target;
    use emudome_platform::{SaveFileError, SaveTarget};
    use std::fs;
    use std::io::ErrorKind;
    use std::path::PathBuf;

    fn scratch(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("emudome-exp-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("scratch folder");
        dir
    }

    fn no_cache() -> Result<PathBuf, SaveFileError> {
        Err(SaveFileError::other("the cache is not asked for a path"))
    }

    #[test]
    fn a_path_is_written_whole_and_named_after_the_file() {
        let dir = scratch("path");
        let dest = dir.join("emudome.log");
        fs::write(&dest, b"old and longer than the new bytes").expect("old file");
        let name = write_target(
            SaveTarget::Path(dest.clone()),
            "suggested.log",
            b"new",
            no_cache,
        )
        .expect("written");
        assert_eq!(name, "emudome.log");
        assert_eq!(fs::read(&dest).expect("read"), b"new");
        fs::remove_dir_all(&dir).expect("cleanup");
    }

    #[test]
    fn a_path_that_cannot_be_written_says_why_and_leaves_no_file() {
        let dir = scratch("blocked");
        // A file where the destination's folder should be.
        let file = dir.join("not-a-folder");
        fs::write(&file, b"x").expect("file");
        let e = write_target(
            SaveTarget::Path(file.join("out.sav")),
            "out.sav",
            b"data",
            no_cache,
        )
        .expect_err("refused");
        assert_ne!(e.kind, ErrorKind::Unsupported);
        assert_eq!(fs::read(&file).expect("untouched"), b"x");
        fs::remove_dir_all(&dir).expect("cleanup");
    }

    #[test]
    fn a_document_needs_the_cache_and_fails_cleanly_without_it() {
        let e = write_target(
            SaveTarget::Document {
                uri: "content://x/doc".to_owned(),
                name: Some("emudome.log".to_owned()),
            },
            "emudome.log",
            b"data",
            || Err(SaveFileError::other("no cache folder")),
        )
        .expect_err("no cache");
        assert_eq!(e.kind, ErrorKind::Other);
    }

    #[test]
    fn a_document_on_the_desktop_is_refused_not_written_anywhere() {
        let dir = scratch("document");
        // The desktop has no documents; Android's write is not run by unit tests.
        let e = write_target(
            SaveTarget::Document {
                uri: "content://x/doc".to_owned(),
                name: None,
            },
            "emudome.log",
            b"data",
            || Ok(dir.clone()),
        )
        .expect_err("refused");
        assert_eq!(e.kind, ErrorKind::Unsupported);
        fs::remove_dir_all(&dir).expect("cleanup");
    }
}
