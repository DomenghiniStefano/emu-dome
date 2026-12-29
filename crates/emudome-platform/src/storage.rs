//! How much room is left on a disk (E13 «Telefono quasi pieno», Trello #29). One API for every
//! system: `fs2` asks Windows (`GetDiskFreeSpaceExW`) or the Unix `statvfs` (Linux, Android)
//! for the volume holding the path. Read only.

use std::io;
use std::path::{Path, PathBuf};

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

/// Where the removable or separately mounted volume of a library folder begins, from how its
/// path or picked tree is spelled: a Windows drive letter (`E:\`), a Linux mount under
/// `/media/<user>/`, `/run/media/<user>/` or `/mnt/`, a macOS one under `/Volumes/`, an Android
/// SD card's `/storage/<id>`. `None` when the spelling names no such volume (the system disk's
/// folders, a network share `\\server\share`, another provider's tree): then nothing is claimed.
fn volume_root(folder: &str) -> Option<PathBuf> {
    if let Some(volume) = crate::content::removable_tree_volume(folder) {
        return Some(PathBuf::from(format!("/storage/{volume}")));
    }
    let mut chars = folder.chars();
    if let (Some(drive), Some(':')) = (chars.next(), chars.next()) {
        return drive
            .is_ascii_alphabetic()
            .then(|| PathBuf::from(format!("{drive}:\\")));
    }
    for (mounts, depth) in [
        ("/run/media/", 2),
        ("/media/", 2),
        ("/mnt/", 1),
        ("/Volumes/", 1),
    ] {
        if let Some(rest) = folder.strip_prefix(mounts) {
            let parts: Vec<&str> = rest
                .split('/')
                .filter(|p| !p.is_empty())
                .take(depth)
                .collect();
            return (parts.len() == depth).then(|| PathBuf::from(mounts).join(parts.join("/")));
        }
    }
    None
}

/// Whether the disk or card a library folder is on is not there now (unplugged, ejected, not
/// mounted), as opposed to the folder being moved or deleted on a disk that is there. Only a
/// volume the system says does not exist counts: one it cannot look at does not.
pub fn volume_missing(folder: &str) -> bool {
    volume_root(folder).is_some_and(|root| matches!(root.try_exists(), Ok(false)))
}

#[cfg(test)]
mod tests {
    use super::{disk_space, same_volume, volume_missing, volume_root};
    use std::path::PathBuf;

    #[test]
    fn a_volume_is_read_from_how_the_folder_is_spelled() {
        for (folder, root) in [
            (r"E:\Giochi", Some(r"E:\")),
            ("E:/Giochi", Some(r"E:\")),
            ("/run/media/me/USB/Games", Some("/run/media/me/USB")),
            ("/media/me/USB", Some("/media/me/USB")),
            ("/mnt/games/gba", Some("/mnt/games")),
            ("/Volumes/USB/Games", Some("/Volumes/USB")),
            (
                "content://com.android.externalstorage.documents/tree/1A2B-3C4D%3AGames",
                Some("/storage/1A2B-3C4D"),
            ),
            (
                "content://com.android.externalstorage.documents/tree/primary%3AGames",
                None,
            ),
            ("content://cloud.provider/tree/abc", None),
            (r"\\nas\share\Games", None),
            ("/home/me/Games", None),
            ("/media/me", None),
        ] {
            assert_eq!(volume_root(folder), root.map(PathBuf::from), "{folder}");
        }
    }

    #[test]
    fn a_folder_gone_from_a_disk_that_is_there_is_not_a_missing_disk() {
        let dir = std::env::temp_dir().join("emudome-no-such-folder");
        assert!(!volume_missing(&dir.to_string_lossy()));
        assert!(volume_missing("/Volumes/emudome-no-such-volume/Games"));
    }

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
