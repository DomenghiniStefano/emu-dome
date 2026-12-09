//! libretro's VFS interface served by the host (Trello #321): the file functions a core uses
//! instead of its own `fopen` when the frontend offers them (`GET_VFS_INTERFACE`).
//!
//! Why: Azahar (3DS, `need_fullpath`) opens the game by its path, several times (its NCCH
//! container reopens it for the ExeFS and the RomFS, each copy with its own position), from its
//! emulation thread and its file-system worker. An Android document whose descriptor the system
//! will not let EmuDome open again by path (`/proc/self/fd/<fd>` refused: Downloads on Android 17,
//! the S23) could not be given to it. Azahar's Android build reads every file through libretro's
//! VFS when the frontend offers one (`HAVE_LIBRETRO_VFS`, its `environment.cpp`), so the host
//! serves the game from the descriptor it already holds: a game path registered with
//! [`Served::register`] opens as a handle with a position of its own over that descriptor, read
//! with positional reads ([`ReadAt`], `pread`), so the copies and the threads never move each
//! other's position, nothing is opened again by path and nothing is copied. Writes to the game
//! are refused.
//!
//! Every other path is a plain file, opened the way libretro-common's own implementation opens it
//! (`vfs_implementation.c`, the one the core used before): the core's saves, system data and
//! caches behave as they did. Its quirks are kept on purpose: `READ_WRITE` empties the file
//! ("w+b"), `| UPDATE_EXISTING` never creates it ("r+b"), and `seek` answers 0 on success, not the
//! new position (Azahar's `IOFile::Seek` checks for 0).
//!
//! One trap of Azahar 2126.2: its `IOFile::GetFd()` takes the handle for libretro-common's own
//! struct (`filestream_get_vfs_handle(...)->fp`), which a frontend's handle is not. It runs only
//! on a file that opened, from `OpenFStream`, for the cheats file and `sysdata/aes_keys.txt`;
//! EmuDome writes neither (no cheats through libretro, no keys ever), so they are answered as
//! missing here ([`withheld`]) and that code never sees a handle.
//!
//! The functions are called from any of the core's threads, with no context: the served games
//! are a process-wide registry, locked only to open; each handle is its own object. Directory
//! functions (VFS v3) are not offered: Azahar uses the system's for those. Paths are UTF-8 (what
//! EmuDome hands the core, joined with the core's ASCII names); another path does not open.

use std::ffi::{c_void, CStr, CString};
use std::fs::{File, OpenOptions};
use std::io::{ErrorKind, Read, Seek, SeekFrom, Write};
use std::os::raw::{c_char, c_int, c_uint};
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

use libretro_sys::{
    retro_vfs_file_handle, retro_vfs_interface, RETRO_VFS_FILE_ACCESS_READ,
    RETRO_VFS_FILE_ACCESS_READ_WRITE, RETRO_VFS_FILE_ACCESS_UPDATE_EXISTING,
    RETRO_VFS_FILE_ACCESS_WRITE, RETRO_VFS_SEEK_POSITION_CURRENT, RETRO_VFS_SEEK_POSITION_END,
    RETRO_VFS_SEEK_POSITION_START,
};
use parking_lot::Mutex;

use crate::callbacks::guard;

/// The VFS API version the host offers: v2 (v1 plus `truncate`). libretro-common installs a
/// frontend's functions only from v2 (`FILESTREAM_REQUIRED_VFS_VERSION`), and reads `truncate`
/// whatever the version.
pub(crate) const VERSION: u32 = 2;

/// A file read at any offset without a shared position (`pread`), from any thread: what a served
/// game is read through. The app gives one over an Android document's descriptor
/// (`emudome_platform::read_at`); the tests give one in memory.
pub trait ReadAt: Send + Sync {
    /// Reads into `buf` from `offset`; 0 at the end.
    fn read_at(&self, buf: &mut [u8], offset: u64) -> std::io::Result<usize>;
    /// The file's size in bytes.
    fn size(&self) -> std::io::Result<u64>;
}

/// The table handed to the core (`GET_VFS_INTERFACE`).
pub(crate) static INTERFACE: retro_vfs_interface = retro_vfs_interface {
    get_path: Some(vfs_get_path),
    open: Some(vfs_open),
    close: Some(vfs_close),
    size: Some(vfs_size),
    tell: Some(vfs_tell),
    seek: Some(vfs_seek),
    read: Some(vfs_read),
    write: Some(vfs_write),
    flush: Some(vfs_flush),
    remove: Some(vfs_remove),
    rename: Some(vfs_rename),
    truncate: Some(vfs_truncate),
};

struct ServedEntry {
    id: u64,
    path: Vec<u8>,
    source: Arc<dyn ReadAt>,
}

/// The games served from a descriptor, by the exact path the core was given.
static SERVED: Mutex<Vec<ServedEntry>> = parking_lot::const_mutex(Vec::new());
static NEXT_SERVED: AtomicU64 = AtomicU64::new(0);

/// A game served from `source` at `path` while this value lives (the session keeps it as long as
/// its core runs; a core let go keeps it forever, since it may still read). Handles already open
/// keep their source when it ends.
pub(crate) struct Served {
    id: u64,
}

impl Served {
    pub(crate) fn register(path: &CStr, source: Arc<dyn ReadAt>) -> Self {
        let id = NEXT_SERVED.fetch_add(1, Ordering::Relaxed);
        SERVED.lock().push(ServedEntry {
            id,
            path: path.to_bytes().to_vec(),
            source,
        });
        log::info!("vfs: {} served from its descriptor", path.to_string_lossy());
        Self { id }
    }
}

impl Drop for Served {
    fn drop(&mut self) {
        SERVED.lock().retain(|e| e.id != self.id);
    }
}

/// The source of the game served at `path`, the newest registration first.
fn served(path: &[u8]) -> Option<Arc<dyn ReadAt>> {
    SERVED
        .lock()
        .iter()
        .rev()
        .find(|e| e.path == path)
        .map(|e| e.source.clone())
}

/// How a mode opens a file on disk, as libretro-common's implementation does
/// (`retro_vfs_file_open_impl`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum OpenAs {
    /// "rb".
    Read,
    /// "wb": created, emptied.
    Write,
    /// "w+b": created, emptied.
    ReadWrite,
    /// "r+b": an existing file, kept.
    Update,
}

impl OpenAs {
    fn of(mode: c_uint) -> Option<Self> {
        const WRITE_UPDATE: c_uint =
            RETRO_VFS_FILE_ACCESS_WRITE | RETRO_VFS_FILE_ACCESS_UPDATE_EXISTING;
        const READ_WRITE_UPDATE: c_uint =
            RETRO_VFS_FILE_ACCESS_READ_WRITE | RETRO_VFS_FILE_ACCESS_UPDATE_EXISTING;
        match mode {
            RETRO_VFS_FILE_ACCESS_READ => Some(Self::Read),
            RETRO_VFS_FILE_ACCESS_WRITE => Some(Self::Write),
            RETRO_VFS_FILE_ACCESS_READ_WRITE => Some(Self::ReadWrite),
            WRITE_UPDATE | READ_WRITE_UPDATE => Some(Self::Update),
            _ => None,
        }
    }

    fn options(self) -> OpenOptions {
        let mut o = OpenOptions::new();
        match self {
            Self::Read => o.read(true),
            Self::Write => o.write(true).create(true).truncate(true),
            Self::ReadWrite => o.read(true).write(true).create(true).truncate(true),
            Self::Update => o.read(true).write(true),
        };
        o
    }
}

/// The files answered as missing: the ones Azahar reads only through `IOFile::GetFd()`, which
/// would take EmuDome's handle for libretro-common's own (see the module's comment).
fn withheld(path: &str) -> bool {
    let path = Path::new(path);
    let name = path.file_name().and_then(|n| n.to_str());
    let parent = path
        .parent()
        .and_then(Path::file_name)
        .and_then(|n| n.to_str());
    match (parent, name) {
        (Some("sysdata"), Some("aes_keys.txt")) => true,
        (Some("cheats"), Some(_)) => path.extension().is_some_and(|e| e == "txt"),
        _ => false,
    }
}

enum Kind {
    /// A game served from its descriptor, at a position of this handle's own.
    Served {
        source: Arc<dyn ReadAt>,
        pos: u64,
    },
    Disk(File),
}

/// What a `retro_vfs_file_handle` points to.
struct Handle {
    path: CString,
    kind: Mutex<Kind>,
}

/// Opens `path` as `mode` asks: a served game (read only), else a file on disk.
fn open_handle(path: &CStr, mode: c_uint) -> Option<Handle> {
    let Some(how) = OpenAs::of(mode) else {
        log::warn!(
            "vfs: {} opened with mode {mode:#x}: refused",
            path.to_string_lossy()
        );
        return None;
    };
    if let Some(source) = served(path.to_bytes()) {
        if how != OpenAs::Read {
            log::warn!(
                "vfs: the game {} opened for writing ({how:?}): refused",
                path.to_string_lossy()
            );
            return None;
        }
        log::info!(
            "vfs: the game {} opened from its descriptor",
            path.to_string_lossy()
        );
        return Some(Handle {
            path: path.to_owned(),
            kind: Mutex::new(Kind::Served { source, pos: 0 }),
        });
    }
    let text = match path.to_str() {
        Ok(text) if !text.is_empty() => text,
        Ok(_) => return None,
        Err(_) => {
            log::warn!("vfs: {} is not UTF-8: not opened", path.to_string_lossy());
            return None;
        }
    };
    if withheld(text) {
        log::info!("vfs: {text} answered as missing (read only through a file descriptor)");
        return None;
    }
    match how.options().open(text) {
        Ok(file) => Some(Handle {
            path: path.to_owned(),
            kind: Mutex::new(Kind::Disk(file)),
        }),
        Err(e) => {
            // The core looks for files that are not there all the time: not a warning.
            log::debug!("vfs: {text} ({how:?}): {e}");
            None
        }
    }
}

/// Calls `step` until `len` bytes are done, the end (0), or an error: what was done before an
/// error counts (as `fread` / `fwrite` do), an error before anything is the error.
fn fill(
    len: usize,
    mut step: impl FnMut(usize) -> std::io::Result<usize>,
) -> std::io::Result<usize> {
    let mut done = 0;
    while done < len {
        match step(done) {
            Ok(0) => break,
            Ok(n) => done += n,
            Err(e) if e.kind() == ErrorKind::Interrupted => {}
            Err(e) if done > 0 => {
                log::debug!("vfs: stopped after {done} bytes: {e}");
                break;
            }
            Err(e) => return Err(e),
        }
    }
    Ok(done)
}

fn not_writable() -> std::io::Error {
    std::io::Error::new(ErrorKind::PermissionDenied, "the game is read only")
}

impl Kind {
    fn size(&self) -> std::io::Result<u64> {
        match self {
            Kind::Served { source, .. } => source.size(),
            Kind::Disk(file) => file.metadata().map(|m| m.len()),
        }
    }

    fn tell(&mut self) -> std::io::Result<u64> {
        match self {
            Kind::Served { pos, .. } => Ok(*pos),
            Kind::Disk(file) => file.stream_position(),
        }
    }

    /// Moves the position; past the end is allowed (as `fseeko`), before the start is not.
    fn seek(&mut self, offset: i64, origin: c_int) -> std::io::Result<()> {
        let invalid = || std::io::Error::new(ErrorKind::InvalidInput, "bad seek");
        match self {
            Kind::Served { source, pos } => {
                let base = match origin {
                    RETRO_VFS_SEEK_POSITION_START => 0,
                    RETRO_VFS_SEEK_POSITION_CURRENT => *pos,
                    RETRO_VFS_SEEK_POSITION_END => source.size()?,
                    _ => return Err(invalid()),
                };
                *pos = base.checked_add_signed(offset).ok_or_else(invalid)?;
            }
            Kind::Disk(file) => {
                let from = match origin {
                    RETRO_VFS_SEEK_POSITION_START => {
                        SeekFrom::Start(u64::try_from(offset).map_err(|_| invalid())?)
                    }
                    RETRO_VFS_SEEK_POSITION_CURRENT => SeekFrom::Current(offset),
                    RETRO_VFS_SEEK_POSITION_END => SeekFrom::End(offset),
                    _ => return Err(invalid()),
                };
                file.seek(from)?;
            }
        }
        Ok(())
    }

    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        match self {
            Kind::Served { source, pos } => {
                let start = *pos;
                let n = fill(buf.len(), |done| {
                    source.read_at(&mut buf[done..], start + done as u64)
                })?;
                *pos += n as u64;
                Ok(n)
            }
            Kind::Disk(file) => fill(buf.len(), |done| file.read(&mut buf[done..])),
        }
    }

    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        match self {
            Kind::Served { .. } => Err(not_writable()),
            Kind::Disk(file) => fill(buf.len(), |done| file.write(&buf[done..])),
        }
    }

    fn truncate(&mut self, length: i64) -> std::io::Result<()> {
        match self {
            Kind::Served { .. } => Err(not_writable()),
            Kind::Disk(file) => {
                let length = u64::try_from(length)
                    .map_err(|_| std::io::Error::new(ErrorKind::InvalidInput, "negative size"))?;
                file.set_len(length)
            }
        }
    }

    /// Nothing is buffered here: a write is with the system once it returns (libretro-common's
    /// `fflush` did no more).
    fn flush(&mut self) -> std::io::Result<()> {
        match self {
            Kind::Served { .. } => Ok(()),
            Kind::Disk(file) => file.flush(),
        }
    }
}

/// The handle behind a core's pointer, if not null.
///
/// # Safety
/// `stream` is null or a pointer [`vfs_open`] returned and [`vfs_close`] has not taken back.
unsafe fn handle<'a>(stream: *mut retro_vfs_file_handle) -> Option<&'a Handle> {
    (stream as *const Handle).as_ref()
}

/// How a failed call is logged: a write that failed may be lost data; a read or a seek that
/// failed is the core's to handle.
#[derive(Clone, Copy)]
enum Failure {
    Quiet,
    Loud,
}

/// Runs `f` on an open handle's file; `fallback` with no handle, after a panic or an error
/// (logged as `failure` says, with what was asked).
unsafe fn on_file<R: Copy>(
    what: &str,
    failure: Failure,
    stream: *mut retro_vfs_file_handle,
    fallback: R,
    f: impl FnOnce(&mut Kind) -> std::io::Result<R>,
) -> R {
    guard(what, fallback, || {
        let Some(h) = handle(stream) else {
            return fallback;
        };
        match f(&mut h.kind.lock()) {
            Ok(r) => r,
            Err(e) => {
                let path = h.path.to_string_lossy();
                match failure {
                    Failure::Loud => log::warn!("{what} {path}: {e}"),
                    Failure::Quiet => log::debug!("{what} {path}: {e}"),
                }
                fallback
            }
        }
    })
}

unsafe extern "C" fn vfs_get_path(stream: *mut retro_vfs_file_handle) -> *const c_char {
    guard("vfs get_path", std::ptr::null(), || {
        handle(stream).map_or(std::ptr::null(), |h| h.path.as_ptr())
    })
}

unsafe extern "C" fn vfs_open(
    path: *const c_char,
    mode: c_uint,
    _hints: c_uint,
) -> *mut retro_vfs_file_handle {
    guard("vfs open", std::ptr::null_mut(), || {
        if path.is_null() {
            return std::ptr::null_mut();
        }
        match open_handle(CStr::from_ptr(path), mode) {
            Some(h) => Box::into_raw(Box::new(h)) as *mut retro_vfs_file_handle,
            None => std::ptr::null_mut(),
        }
    })
}

unsafe extern "C" fn vfs_close(stream: *mut retro_vfs_file_handle) -> c_int {
    guard("vfs close", -1, || {
        if stream.is_null() {
            return -1;
        }
        drop(Box::from_raw(stream as *mut Handle));
        0
    })
}

unsafe extern "C" fn vfs_size(stream: *mut retro_vfs_file_handle) -> i64 {
    on_file("vfs size", Failure::Quiet, stream, -1, |k| {
        k.size().map(|n| i64::try_from(n).unwrap_or(i64::MAX))
    })
}

unsafe extern "C" fn vfs_tell(stream: *mut retro_vfs_file_handle) -> i64 {
    on_file("vfs tell", Failure::Quiet, stream, -1, |k| {
        k.tell().map(|n| i64::try_from(n).unwrap_or(i64::MAX))
    })
}

/// 0 on success, as libretro-common's implementation answers (`fseeko`'s result), -1 on error.
unsafe extern "C" fn vfs_seek(
    stream: *mut retro_vfs_file_handle,
    offset: i64,
    seek_position: c_int,
) -> i64 {
    on_file("vfs seek", Failure::Quiet, stream, -1, |k| {
        k.seek(offset, seek_position).map(|()| 0)
    })
}

unsafe extern "C" fn vfs_read(stream: *mut retro_vfs_file_handle, s: *mut c_void, len: u64) -> i64 {
    if s.is_null() {
        return -1;
    }
    on_file("vfs read", Failure::Quiet, stream, -1, |k| {
        let len = usize::try_from(len).unwrap_or(usize::MAX);
        // SAFETY: the core hands a buffer of `len` bytes.
        let buf = std::slice::from_raw_parts_mut(s as *mut u8, len);
        k.read(buf).map(|n| n as i64)
    })
}

unsafe extern "C" fn vfs_write(
    stream: *mut retro_vfs_file_handle,
    s: *const c_void,
    len: u64,
) -> i64 {
    if len == 0 {
        return 0;
    }
    if s.is_null() {
        return -1;
    }
    on_file("vfs write", Failure::Loud, stream, -1, |k| {
        let len = usize::try_from(len).unwrap_or(usize::MAX);
        // SAFETY: the core hands `len` bytes.
        let buf = std::slice::from_raw_parts(s as *const u8, len);
        k.write(buf).map(|n| n as i64)
    })
}

unsafe extern "C" fn vfs_flush(stream: *mut retro_vfs_file_handle) -> c_int {
    on_file("vfs flush", Failure::Loud, stream, -1, |k| {
        k.flush().map(|()| 0)
    })
}

unsafe extern "C" fn vfs_truncate(stream: *mut retro_vfs_file_handle, length: i64) -> i64 {
    on_file("vfs truncate", Failure::Loud, stream, -1, |k| {
        k.truncate(length).map(|()| 0)
    })
}

/// A path the core names, for `remove` / `rename`: never a served game, never empty, UTF-8.
unsafe fn plain_path<'a>(path: *const c_char) -> Option<&'a str> {
    if path.is_null() {
        return None;
    }
    let path = CStr::from_ptr(path);
    if served(path.to_bytes()).is_some() {
        log::warn!(
            "vfs: the game {} asked to be removed or renamed: refused",
            path.to_string_lossy()
        );
        return None;
    }
    path.to_str().ok().filter(|p| !p.is_empty())
}

/// `remove(3)`: a file, or an empty folder.
unsafe extern "C" fn vfs_remove(path: *const c_char) -> c_int {
    guard("vfs remove", -1, || {
        let Some(path) = plain_path(path) else {
            return -1;
        };
        let removed = match std::fs::symlink_metadata(path) {
            Ok(m) if m.is_dir() => std::fs::remove_dir(path),
            Ok(_) | Err(_) => std::fs::remove_file(path),
        };
        match removed {
            Ok(()) => 0,
            Err(e) => {
                log::debug!("vfs remove {path}: {e}");
                -1
            }
        }
    })
}

/// `rename(3)`: replaces `new_path` if it is there.
unsafe extern "C" fn vfs_rename(old_path: *const c_char, new_path: *const c_char) -> c_int {
    guard("vfs rename", -1, || {
        let (Some(old), Some(new)) = (plain_path(old_path), plain_path(new_path)) else {
            return -1;
        };
        match std::fs::rename(old, new) {
            Ok(()) => 0,
            Err(e) => {
                log::warn!("vfs rename {old} -> {new}: {e}");
                -1
            }
        }
    })
}

#[cfg(test)]
mod tests;
