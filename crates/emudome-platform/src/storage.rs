//! How much room is left on a disk (E13 «Telefono quasi pieno», Trello #29). One API for every
//! system: `fs2` asks Windows (`GetDiskFreeSpaceExW`) or the Unix `statvfs` (Linux, Android)
//! for the volume holding the path. Read only.

use std::io;
use std::path::Path;

/// The room on the volume that holds a path, in bytes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct DiskSpace {
    /// What this process may still write (the user's quota, not the root's reserve).
    pub free: u64,
    /// The volume's size.
    pub total: u64,
}

/// The room on the volume that holds `path`, an existing file or folder (Windows answers for a
/// missing path on an existing drive too; the Unix systems refuse it).
pub fn disk_space(path: &Path) -> io::Result<DiskSpace> {
    Ok(DiskSpace {
        free: fs2::available_space(path)?,
        total: fs2::total_space(path)?,
    })
}

/// The volume an existing file or folder is on, as a key two paths on one volume share.
/// Unix (Linux, Android, macOS): the device number (`st_dev`). Elsewhere (Windows): the drive
/// or share prefix of the canonical path, case-insensitive; a folder mounted from another
/// volume inside a drive is not told apart there.
#[cfg(unix)]
fn volume_key(path: &Path) -> io::Result<String> {
    use std::os::unix::fs::MetadataExt;
    Ok(std::fs::metadata(path)?.dev().to_string())
}

#[cfg(not(unix))]
fn volume_key(path: &Path) -> io::Result<String> {
    use std::path::Component;
    let real = path.canonicalize()?;
    match real.components().next() {
        Some(Component::Prefix(prefix)) => Ok(prefix.as_os_str().to_string_lossy().to_lowercase()),
        Some(_) | None => Err(io::Error::new(
            io::ErrorKind::Unsupported,
            "path has no volume prefix",
        )),
    }
}

/// Whether two existing paths are on the same volume (the same disk for `disk_space`). An
/// error when either cannot be read: the caller decides what an unknown volume means.
pub fn same_volume(a: &Path, b: &Path) -> io::Result<bool> {
    Ok(volume_key(a)? == volume_key(b)?)
}

#[cfg(test)]
mod tests {
    use super::{disk_space, same_volume};

    #[test]
    fn a_folder_and_a_file_inside_it_are_on_one_volume() {
        let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
        assert!(same_volume(dir, &dir.join("Cargo.toml")).unwrap());
        assert!(same_volume(dir, &dir.join("missing-for-sure")).is_err());
    }

    #[test]
    fn the_folder_of_this_crate_has_a_size_and_some_room() {
        let space = disk_space(std::path::Path::new(env!("CARGO_MANIFEST_DIR"))).unwrap();
        assert!(space.total > 0);
        assert!(space.free <= space.total);
    }
}
