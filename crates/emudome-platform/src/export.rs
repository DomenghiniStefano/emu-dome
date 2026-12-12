//! Saving a file where the user chooses (`about.log`, the saves' «Esporta…»): what the desktop
//! and Android share.
//!
//! The desktop's save dialog gives a path, written by the caller with its atomic helper (temp
//! file, fsync, rename). Android's `ACTION_CREATE_DOCUMENT` gives a `content://` document that
//! cannot be renamed into place, so its bytes go through a descriptor: prepared first in a
//! temporary file of the app's cache ([`stage`]), copied into the document, fsynced and closed
//! by `SystemBridge.writeDocument`; a failure there deletes the document, so no empty or
//! half-written file is left where the user chose (CLAUDE.md, engineering rule 1).
//! The pure parts are here, compiled and tested on every system; the system calls are in
//! `android.rs`.
#![cfg_attr(
    not(target_os = "android"),
    allow(dead_code, reason = "used by android.rs; tested on every system")
)]

use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

/// What [`crate::pick_save_target`] asks the user for: the file's suggested name and what the
/// system's dialog offers.
#[derive(Debug, Clone, Copy)]
pub struct SaveRequest<'a> {
    /// The suggested file name, with its extension.
    pub name: &'a str,
    /// The file's MIME type (Android's document provider names the file after it: a type it does
    /// not know for the name's extension makes it append its own, so `application/octet-stream`
    /// keeps the name as it is; the desktop ignores it).
    pub mime: &'a str,
    /// The desktop dialog's filter name (`Log`); ignored when `extensions` is empty.
    pub filter: &'a str,
    /// The desktop dialog's extensions; none offers every file.
    pub extensions: &'a [&'a str],
}

/// Where the user chose to save ([`crate::pick_save_target`]).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SaveTarget {
    /// The desktop: a path, written by the caller atomically.
    Path(PathBuf),
    /// Android: a `content://` document the picker created empty, written by
    /// [`crate::write_save_document`]. `name` is its display name as the provider gives it.
    Document { uri: String, name: Option<String> },
}

/// Why a file could not be saved: `kind` says what the interface tells the causes apart by
/// (`NotFound`, `PermissionDenied`, anything else), `detail` is for the log (it may hold a path
/// or a URI: never shown).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SaveFileError {
    pub kind: io::ErrorKind,
    pub detail: String,
}

impl SaveFileError {
    /// A failure that is not the file system's own (a JNI call, a picker that did not show):
    /// kind `Other`.
    pub fn other(detail: impl Into<String>) -> Self {
        Self {
            kind: io::ErrorKind::Other,
            detail: detail.into(),
        }
    }

    /// The error as an `io::Error`, for a caller that already maps those to its `ErrorCode`.
    pub fn into_io(self) -> io::Error {
        io::Error::new(self.kind, self.detail)
    }
}

impl std::fmt::Display for SaveFileError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.detail)
    }
}

impl From<io::Error> for SaveFileError {
    fn from(e: io::Error) -> Self {
        Self {
            kind: e.kind(),
            detail: e.to_string(),
        }
    }
}

/// The folder of the app's cache holding the files being prepared: removed whole at the first
/// export of a process (what a killed process left behind).
pub(crate) const EXPORT_DIR: &str = "export";

/// A temporary file of the cache holding the bytes to export; deleted when dropped, whatever
/// the outcome.
#[derive(Debug)]
pub(crate) struct Staged {
    path: PathBuf,
}

impl Staged {
    pub(crate) fn path(&self) -> &Path {
        &self.path
    }
}

impl Drop for Staged {
    fn drop(&mut self) {
        if let Err(e) = fs::remove_file(&self.path) {
            if e.kind() != io::ErrorKind::NotFound {
                log::warn!("staged export {}: {e}", self.path.display());
            }
        }
    }
}

/// Writes `bytes` to a new file under `<cache>/export/` and fsyncs it: what is copied into the
/// document afterwards has already been written whole, so a full cache fails here, before the
/// document is touched. The name is unique within the process (and no file is overwritten).
pub(crate) fn stage(cache_dir: &Path, bytes: &[u8]) -> io::Result<Staged> {
    static SEQ: AtomicU64 = AtomicU64::new(0);
    let dir = cache_dir.join(EXPORT_DIR);
    fs::create_dir_all(&dir)?;
    let path = dir.join(format!(
        "{}-{}.tmp",
        std::process::id(),
        SEQ.fetch_add(1, Ordering::Relaxed)
    ));
    let staged = Staged { path };
    // From here `staged`'s drop removes the file if the write fails.
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&staged.path)?;
    file.write_all(bytes)?;
    file.sync_all()?;
    Ok(staged)
}

/// Removes what a process killed in the middle of an export left in `<cache>/export/`; a missing
/// folder is the usual case.
pub(crate) fn clear_leftovers(cache_dir: &Path) {
    let dir = cache_dir.join(EXPORT_DIR);
    if let Err(e) = fs::remove_dir_all(&dir) {
        if e.kind() != io::ErrorKind::NotFound {
            log::warn!("old staged exports in {}: {e}", dir.display());
        }
    }
}

/// `SystemBridge.writeDocument`'s answer: 0 written, or the negative code of why not (the
/// `OPEN_*` codes of `openDocument`: -2 the document is gone, -3 the system refused, -1 any
/// other failure). `None` when it was written.
pub(crate) fn write_failure(code: i32) -> Option<io::ErrorKind> {
    (code != 0).then(|| crate::content::open_failure(code))
}

#[cfg(test)]
mod tests {
    use super::{clear_leftovers, stage, write_failure, SaveFileError, EXPORT_DIR};
    use std::fs;
    use std::io::ErrorKind;
    use std::path::PathBuf;

    fn scratch(name: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("emudome-export-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("scratch folder");
        dir
    }

    #[test]
    fn staged_bytes_are_in_the_cache_whole_and_gone_when_dropped() {
        let cache = scratch("staged");
        let bytes = vec![0xA5u8; 100_000];
        let staged = stage(&cache, &bytes).expect("staged");
        let path = staged.path().to_path_buf();
        assert!(path.starts_with(cache.join(EXPORT_DIR)));
        assert_eq!(fs::read(&path).expect("read back"), bytes);
        drop(staged);
        assert!(!path.exists(), "the temporary file is removed");
        fs::remove_dir_all(&cache).expect("cleanup");
    }

    #[test]
    fn two_exports_never_share_a_file() {
        let cache = scratch("unique");
        let a = stage(&cache, b"one").expect("first");
        let b = stage(&cache, b"two").expect("second");
        assert_ne!(a.path(), b.path());
        assert_eq!(fs::read(a.path()).expect("a"), b"one");
        assert_eq!(fs::read(b.path()).expect("b"), b"two");
        fs::remove_dir_all(&cache).expect("cleanup");
    }

    #[test]
    fn an_empty_export_is_staged_too() {
        let cache = scratch("empty");
        let staged = stage(&cache, b"").expect("staged");
        assert_eq!(fs::metadata(staged.path()).expect("meta").len(), 0);
        fs::remove_dir_all(&cache).expect("cleanup");
    }

    #[test]
    fn a_cache_that_cannot_be_written_fails_before_anything_is_touched() {
        let cache = scratch("blocked");
        // A file where the cache folder should be: the staging folder cannot be made.
        let not_a_folder = cache.join("cache");
        fs::write(&not_a_folder, b"x").expect("file");
        assert!(stage(&not_a_folder, b"data").is_err());
        fs::remove_dir_all(&cache).expect("cleanup");
    }

    #[test]
    fn leftovers_of_a_killed_process_are_cleared() {
        let cache = scratch("leftovers");
        // Nothing there: not an error.
        clear_leftovers(&cache);
        let dir = cache.join(EXPORT_DIR);
        fs::create_dir_all(&dir).expect("folder");
        fs::write(dir.join("1-1.tmp"), b"left").expect("leftover");
        clear_leftovers(&cache);
        assert!(!dir.exists());
        fs::remove_dir_all(&cache).expect("cleanup");
    }

    #[test]
    fn the_bridges_answer_says_why_a_write_failed() {
        assert_eq!(write_failure(0), None);
        assert_eq!(write_failure(-2), Some(ErrorKind::NotFound));
        assert_eq!(write_failure(-3), Some(ErrorKind::PermissionDenied));
        assert_eq!(write_failure(-1), Some(ErrorKind::Other));
        assert_eq!(write_failure(-99), Some(ErrorKind::Other));
    }

    #[test]
    fn an_io_error_keeps_its_kind_both_ways() {
        let e = std::io::Error::new(ErrorKind::PermissionDenied, "no");
        let save: SaveFileError = e.into();
        assert_eq!(save.kind, ErrorKind::PermissionDenied);
        assert_eq!(save.into_io().kind(), ErrorKind::PermissionDenied);
        assert_eq!(SaveFileError::other("x").kind, ErrorKind::Other);
    }
}
