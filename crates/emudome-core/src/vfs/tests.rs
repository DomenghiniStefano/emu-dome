use std::ffi::{CStr, CString};
use std::os::raw::{c_uint, c_void};
use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;

use libretro_sys::{
    retro_vfs_file_handle, RETRO_VFS_FILE_ACCESS_READ, RETRO_VFS_FILE_ACCESS_READ_WRITE,
    RETRO_VFS_FILE_ACCESS_UPDATE_EXISTING, RETRO_VFS_FILE_ACCESS_WRITE,
    RETRO_VFS_SEEK_POSITION_CURRENT, RETRO_VFS_SEEK_POSITION_END, RETRO_VFS_SEEK_POSITION_START,
};

use super::{
    vfs_close, vfs_flush, vfs_get_path, vfs_open, vfs_read, vfs_remove, vfs_rename, vfs_seek,
    vfs_size, vfs_tell, vfs_truncate, vfs_write, withheld, ReadAt, Served, INTERFACE, VERSION,
};
use crate::settings::test_dir::TestDir;

const READ: c_uint = RETRO_VFS_FILE_ACCESS_READ;
const WRITE: c_uint = RETRO_VFS_FILE_ACCESS_WRITE;
const READ_WRITE: c_uint = RETRO_VFS_FILE_ACCESS_READ_WRITE;
const UPDATE: c_uint = RETRO_VFS_FILE_ACCESS_UPDATE_EXISTING;

/// A fake provider's document: its bytes in memory, read only at an offset (never by a path).
struct Document {
    bytes: Vec<u8>,
    reads: AtomicUsize,
}

impl Document {
    fn new(len: usize) -> Arc<Self> {
        Arc::new(Self {
            bytes: (0..len).map(|i| (i * 7 + i / 251) as u8).collect(),
            reads: AtomicUsize::new(0),
        })
    }
}

impl ReadAt for Document {
    fn read_at(&self, buf: &mut [u8], offset: u64) -> std::io::Result<usize> {
        self.reads.fetch_add(1, Ordering::Relaxed);
        let start = usize::try_from(offset)
            .unwrap_or(usize::MAX)
            .min(self.bytes.len());
        // A provider may answer fewer bytes than asked: at most 4096 at a time.
        let n = buf.len().min(self.bytes.len() - start).min(4096);
        buf[..n].copy_from_slice(&self.bytes[start..start + n]);
        Ok(n)
    }

    fn size(&self) -> std::io::Result<u64> {
        Ok(self.bytes.len() as u64)
    }
}

fn c(path: &Path) -> CString {
    CString::new(path.to_str().unwrap()).unwrap()
}

fn open(path: &CStr, mode: c_uint) -> *mut retro_vfs_file_handle {
    unsafe { vfs_open(path.as_ptr(), mode, 0) }
}

fn read(h: *mut retro_vfs_file_handle, len: usize) -> Vec<u8> {
    let mut buf = vec![0u8; len];
    let n = unsafe { vfs_read(h, buf.as_mut_ptr() as *mut c_void, len as u64) };
    assert!(n >= 0, "read failed");
    buf.truncate(n as usize);
    buf
}

fn write(h: *mut retro_vfs_file_handle, bytes: &[u8]) -> i64 {
    unsafe { vfs_write(h, bytes.as_ptr() as *const c_void, bytes.len() as u64) }
}

fn seek(h: *mut retro_vfs_file_handle, offset: i64, origin: i32) -> i64 {
    unsafe { vfs_seek(h, offset, origin) }
}

fn close(h: *mut retro_vfs_file_handle) {
    assert_eq!(unsafe { vfs_close(h) }, 0);
}

fn tell(h: *mut retro_vfs_file_handle) -> i64 {
    unsafe { vfs_tell(h) }
}

fn size(h: *mut retro_vfs_file_handle) -> i64 {
    unsafe { vfs_size(h) }
}

#[test]
fn the_table_is_complete_up_to_truncate_at_version_two() {
    // libretro-common installs a frontend's functions only from v2, and reads `truncate` always.
    const { assert!(VERSION >= 2) };
    let t = INTERFACE;
    assert!(t.get_path.is_some() && t.open.is_some() && t.close.is_some());
    assert!(t.size.is_some() && t.tell.is_some() && t.seek.is_some());
    assert!(t.read.is_some() && t.write.is_some() && t.flush.is_some());
    assert!(t.remove.is_some() && t.rename.is_some() && t.truncate.is_some());
}

#[test]
fn a_served_game_opens_from_its_descriptor_and_never_by_its_path() {
    let dir = TestDir::new("vfs-served");
    // The link's path: nothing is on disk there, so a reopen by path would fail the test.
    let path = c(&dir.path("content/42/Pokemon.3ds"));
    let doc = Document::new(10_000);
    let served = Served::register(&path, doc.clone());

    let h = open(&path, READ);
    assert!(!h.is_null());
    assert_eq!(size(h), 10_000);
    assert_eq!(unsafe { CStr::from_ptr(vfs_get_path(h)) }, path.as_c_str());
    // A read larger than the provider answers at once is filled.
    assert_eq!(read(h, 6000), doc.bytes[..6000]);
    assert!(doc.reads.load(Ordering::Relaxed) >= 2);
    assert_eq!(tell(h), 6000);
    // `seek` answers 0, as libretro-common's own implementation does.
    assert_eq!(seek(h, 0x100, RETRO_VFS_SEEK_POSITION_START), 0);
    assert_eq!(read(h, 4), doc.bytes[0x100..0x104]);
    assert_eq!(seek(h, 4, RETRO_VFS_SEEK_POSITION_CURRENT), 0);
    assert_eq!(tell(h), 0x108);
    assert_eq!(seek(h, -4, RETRO_VFS_SEEK_POSITION_END), 0);
    assert_eq!(read(h, 100), doc.bytes[9996..]);
    // At the end, and past it: nothing more.
    assert!(read(h, 10).is_empty());
    assert_eq!(seek(h, 50, RETRO_VFS_SEEK_POSITION_END), 0);
    assert!(read(h, 10).is_empty());
    // Before the start: refused, the position kept.
    assert_eq!(seek(h, -1, RETRO_VFS_SEEK_POSITION_START), -1);
    assert_eq!(seek(h, -20_000, RETRO_VFS_SEEK_POSITION_END), -1);
    assert_eq!(tell(h), 10_050);
    // A handle open when the session ends keeps reading.
    drop(served);
    assert_eq!(seek(h, 0, RETRO_VFS_SEEK_POSITION_START), 0);
    assert_eq!(read(h, 3), doc.bytes[..3]);
    close(h);
    // Once it ends, the path is only a path again: nothing there.
    assert!(open(&path, READ).is_null());
}

#[test]
fn each_open_of_the_game_keeps_its_own_position() {
    let dir = TestDir::new("vfs-positions");
    let path = c(&dir.path("game.3ds"));
    let doc = Document::new(1 << 16);
    let _served = Served::register(&path, doc.clone());
    // Azahar's NCCH container reopens the game for the ExeFS and the RomFS, each copy at its own
    // place, read in turn.
    let exefs = open(&path, READ);
    let romfs = open(&path, READ);
    assert_eq!(seek(romfs, 0x8000, RETRO_VFS_SEEK_POSITION_START), 0);
    for step in 0..8 {
        let a = read(exefs, 100);
        let b = read(romfs, 100);
        assert_eq!(a, doc.bytes[step * 100..step * 100 + 100]);
        assert_eq!(b, doc.bytes[0x8000 + step * 100..0x8000 + step * 100 + 100]);
    }
    close(exefs);
    close(romfs);
}

#[test]
fn threads_read_the_game_at_once_without_disturbing_each_other() {
    let dir = TestDir::new("vfs-threads");
    let path = c(&dir.path("game.cci"));
    let doc = Document::new(300_000);
    let _served = Served::register(&path, doc.clone());
    // The emulation thread and Azahar's file-system worker read the game at the same time.
    let workers: Vec<_> = (0..4)
        .map(|t| {
            let path = path.clone();
            let doc = doc.clone();
            std::thread::spawn(move || {
                let h = open(&path, READ);
                assert!(!h.is_null());
                let mut got = Vec::new();
                let chunk = 997 + t * 1237;
                loop {
                    let part = read(h, chunk);
                    if part.is_empty() {
                        break;
                    }
                    got.extend(part);
                }
                close(h);
                assert_eq!(got, doc.bytes);
            })
        })
        .collect();
    for w in workers {
        w.join().unwrap();
    }
}

#[test]
fn the_game_is_never_written_removed_or_renamed() {
    let dir = TestDir::new("vfs-readonly");
    let path = c(&dir.path("game.3ds"));
    let _served = Served::register(&path, Document::new(64));
    for mode in [WRITE, READ_WRITE, WRITE | UPDATE, READ_WRITE | UPDATE] {
        assert!(open(&path, mode).is_null(), "mode {mode:#x}");
    }
    let other = c(&dir.path("other"));
    std::fs::write(dir.path("other"), b"x").unwrap();
    unsafe {
        assert_eq!(vfs_remove(path.as_ptr()), -1);
        assert_eq!(vfs_rename(path.as_ptr(), other.as_ptr()), -1);
        assert_eq!(vfs_rename(other.as_ptr(), path.as_ptr()), -1);
    }
    assert!(dir.path("other").exists());
    assert!(!dir.path("game.3ds").exists());
    // A read handle refuses writes and truncation too.
    let h = open(&path, READ);
    assert_eq!(write(h, b"no"), -1);
    assert_eq!(unsafe { vfs_truncate(h, 0) }, -1);
    assert_eq!(read(h, 64).len(), 64);
    close(h);
}

#[test]
fn files_on_disk_open_as_libretro_common_opens_them() {
    let dir = TestDir::new("vfs-modes");
    let file = dir.path("nand/data/save.bin");
    std::fs::create_dir_all(file.parent().unwrap()).unwrap();
    let path = c(&file);

    // Read, and the modes that never create: nothing there, nothing opened, nothing made.
    for mode in [READ, WRITE | UPDATE, READ_WRITE | UPDATE] {
        assert!(open(&path, mode).is_null(), "mode {mode:#x}");
        assert!(!file.exists(), "mode {mode:#x} created the file");
    }
    // Modes libretro does not define: refused.
    for mode in [0, UPDATE, 8, READ | 8] {
        assert!(open(&path, mode).is_null(), "mode {mode:#x}");
    }
    // "wb" creates; "wb" again empties.
    let h = open(&path, WRITE);
    assert!(!h.is_null());
    assert_eq!(write(h, b"old content"), 11);
    close(h);
    let h = open(&path, WRITE);
    close(h);
    assert_eq!(std::fs::read(&file).unwrap(), b"");
    // "w+b" empties too, and reads what it wrote.
    std::fs::write(&file, b"old content").unwrap();
    let h = open(&path, READ_WRITE);
    assert_eq!(size(h), 0);
    assert_eq!(write(h, b"abc"), 3);
    assert_eq!(seek(h, 0, RETRO_VFS_SEEK_POSITION_START), 0);
    assert_eq!(read(h, 10), b"abc");
    close(h);
    // "r+b" keeps the content and starts at 0; "a" is the same with a seek to the end
    // (rfopen does that seek).
    std::fs::write(&file, b"0123456789").unwrap();
    let h = open(&path, READ_WRITE | UPDATE);
    assert_eq!(size(h), 10);
    assert_eq!(write(h, b"AB"), 2);
    close(h);
    let h = open(&path, WRITE | UPDATE);
    assert_eq!(seek(h, 0, RETRO_VFS_SEEK_POSITION_END), 0);
    assert_eq!(write(h, b"!"), 1);
    close(h);
    assert_eq!(std::fs::read(&file).unwrap(), b"AB23456789!");
    // A read-only handle does not write.
    let h = open(&path, READ);
    assert_eq!(write(h, b"x"), -1);
    assert_eq!(read(h, 2), b"AB");
    close(h);
}

/// Engineering rule 1: a save written through the VFS survives the close, a reopen, an update in
/// place, a truncation, and a replacement by rename.
#[test]
fn a_save_written_through_the_vfs_survives_every_step() {
    let dir = TestDir::new("vfs-survival");
    let save = dir.path("Azahar/sdmc/Nintendo 3DS/title/00040000/00055d00/data/00000001.sav");
    std::fs::create_dir_all(save.parent().unwrap()).unwrap();
    let path = c(&save);
    let content: Vec<u8> = (0..200_000u32).map(|i| (i % 253) as u8).collect();

    // Written, flushed, closed (Azahar's `IOFile(path, "wb")`).
    let h = open(&path, WRITE);
    assert_eq!(write(h, &content), content.len() as i64);
    assert_eq!(unsafe { vfs_flush(h) }, 0);
    close(h);
    // Reopened and read back whole.
    let h = open(&path, READ);
    assert_eq!(size(h), content.len() as i64);
    assert_eq!(read(h, content.len() + 10), content);
    close(h);

    // Updated in place, then truncated ("r+b", `IOFile::Resize`).
    let h = open(&path, READ_WRITE | UPDATE);
    assert_eq!(seek(h, 1000, RETRO_VFS_SEEK_POSITION_START), 0);
    assert_eq!(write(h, b"EMUDOME"), 7);
    assert_eq!(unsafe { vfs_truncate(h, 4096) }, 0);
    assert_eq!(size(h), 4096);
    // Truncation keeps the position.
    assert_eq!(tell(h), 1007);
    close(h);
    let mut expected = content[..4096].to_vec();
    expected[1000..1007].copy_from_slice(b"EMUDOME");
    assert_eq!(std::fs::read(&save).unwrap(), expected);

    // Replaced by rename: a new copy written beside it, then moved over it.
    let temp = save.with_extension("tmp");
    let temp_c = c(&temp);
    let h = open(&temp_c, WRITE);
    assert_eq!(write(h, b"new save"), 8);
    close(h);
    assert_eq!(unsafe { vfs_rename(temp_c.as_ptr(), path.as_ptr()) }, 0);
    assert_eq!(std::fs::read(&save).unwrap(), b"new save");
    assert!(!temp.exists());

    // Removed: a file, then its folder once empty; a folder with files is not.
    let folder = save.parent().unwrap();
    assert_eq!(unsafe { vfs_remove(c(folder).as_ptr()) }, -1);
    assert!(save.exists());
    assert_eq!(unsafe { vfs_remove(path.as_ptr()) }, 0);
    assert!(!save.exists());
    assert_eq!(unsafe { vfs_remove(c(folder).as_ptr()) }, 0);
    assert!(!folder.exists());
    assert_eq!(unsafe { vfs_remove(path.as_ptr()) }, -1);
}

#[test]
fn the_files_azahar_reads_only_through_a_descriptor_are_answered_as_missing() {
    let dir = TestDir::new("vfs-withheld");
    dir.write("user/sysdata/aes_keys.txt", "keys");
    dir.write("user/cheats/0004000000055D00.txt", "cheat");
    dir.write("user/sysdata/other.txt", "other");
    for rel in [
        "user/sysdata/aes_keys.txt",
        "user/cheats/0004000000055D00.txt",
    ] {
        assert!(open(&c(&dir.path(rel)), READ).is_null(), "{rel}");
    }
    let h = open(&c(&dir.path("user/sysdata/other.txt")), READ);
    assert!(!h.is_null());
    close(h);

    assert!(withheld(
        "/data/user/0/app/files/saves/n3ds/ab/Azahar/sysdata/aes_keys.txt"
    ));
    assert!(withheld("x/cheats/0004000000055D00.txt"));
    assert!(!withheld("x/cheats/readme.md"));
    assert!(!withheld("x/sysdata/aes_keys.bin"));
    assert!(!withheld("x/aes_keys.txt"));
    assert!(!withheld("cheats.txt"));
}

#[test]
fn null_and_unusable_arguments_are_refused_without_a_crash() {
    unsafe {
        let null = std::ptr::null_mut();
        assert!(vfs_open(std::ptr::null(), READ, 0).is_null());
        assert!(open(c"", READ).is_null());
        assert_eq!(vfs_close(null), -1);
        assert_eq!(vfs_size(null), -1);
        assert_eq!(vfs_tell(null), -1);
        assert_eq!(vfs_seek(null, 0, RETRO_VFS_SEEK_POSITION_START), -1);
        assert_eq!(vfs_read(null, std::ptr::null_mut(), 4), -1);
        assert_eq!(vfs_flush(null), -1);
        assert_eq!(vfs_truncate(null, 0), -1);
        assert!(vfs_get_path(null).is_null());
        assert_eq!(vfs_remove(std::ptr::null()), -1);
        assert_eq!(vfs_rename(std::ptr::null(), std::ptr::null()), -1);
    }
    let dir = TestDir::new("vfs-args");
    let path = c(&dir.path("f"));
    let h = open(&path, READ_WRITE);
    assert_eq!(unsafe { vfs_read(h, std::ptr::null_mut(), 4) }, -1);
    assert_eq!(unsafe { vfs_write(h, std::ptr::null(), 4) }, -1);
    assert_eq!(unsafe { vfs_write(h, std::ptr::null(), 0) }, 0);
    assert_eq!(seek(h, 0, 7), -1);
    assert_eq!(unsafe { vfs_truncate(h, -1) }, -1);
    close(h);
}
