//! Moving the saves to another folder, on temporary folders only.

use std::collections::BTreeMap;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use super::{
    check, copy_file, finish, locate, run, run_with, unfinished, verified, write_location, Move,
    Places, Progress, JOURNAL_FILE, LOCATION_FILE, ROOM_MARGIN, STAMP,
};
use crate::save_path::{PathLimits, PathUnit};
use crate::settings::test_dir::TestDir;
use crate::{ErrorCode, IoCause};

/// Long paths on: no 3DS refusal unless a test asks for one.
const LONG: PathLimits = PathLimits {
    dir: 32_000,
    file: 32_000,
    unit: PathUnit::Utf16,
};

/// Windows without long paths.
const LEGACY: PathLimits = PathLimits {
    dir: 247,
    file: 259,
    unit: PathUnit::Utf16,
};

fn places(dir: &TestDir) -> Places {
    Places {
        local: dir.path("local"),
        default_root: dir.path("data/saves"),
    }
}

fn write_bytes(path: &Path, bytes: &[u8]) {
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, bytes).unwrap();
}

/// Saves as the app lays them out: two games (one a 3DS game with its NAND), the shared files,
/// a screenshot, and a temporary file of an interrupted write (not data, never copied).
fn user_saves(root: &Path) {
    let sram: Vec<u8> = (0..=255u8).cycle().take(128 * 1024).collect();
    write_bytes(&root.join("gba/1a/game.sav"), &sram);
    write_bytes(&root.join("gba/1a/slot1.state"), &[7; 3000]);
    write_bytes(&root.join("gba/1a/slot1.png"), &[1, 2, 3]);
    write_bytes(&root.join("gba/1a/backups/100.launch.sav"), &sram[..512]);
    write_bytes(&root.join("gba/1a/empty.sav"), &[]);
    write_bytes(
        &root.join("3ds/0004000000055d00/Azahar/nand/data/x/sysdata.bin"),
        &[5; 700],
    );
    write_bytes(&root.join("cores.json"), br#"{"$schema":1}"#);
    write_bytes(
        &root.join("screenshots/gba/1a/2026-12-29_10-00-00.png"),
        &[9; 400],
    );
    write_bytes(&root.join("gba/1a/.game.sav.1-0.emudome-tmp"), b"half");
}

/// Every file under `root` (path relative to it → bytes).
fn inventory(root: &Path) -> BTreeMap<String, Vec<u8>> {
    fn walk(root: &Path, at: &Path, out: &mut BTreeMap<String, Vec<u8>>) {
        let Ok(entries) = fs::read_dir(at) else {
            return;
        };
        for entry in entries {
            let path = entry.unwrap().path();
            if path.is_dir() {
                walk(root, &path, out);
            } else {
                let key = path
                    .strip_prefix(root)
                    .unwrap()
                    .to_string_lossy()
                    .replace('\\', "/");
                out.insert(key, fs::read(&path).unwrap());
            }
        }
    }
    let mut out = BTreeMap::new();
    walk(root, root, &mut out);
    out
}

/// `files` without the temporary file the move does not copy.
fn without_tmp(mut files: BTreeMap<String, Vec<u8>>) -> BTreeMap<String, Vec<u8>> {
    files.retain(|k, _| !k.ends_with(".emudome-tmp"));
    files
}

fn no_limit(_: &Path) -> Option<u64> {
    None
}

fn request<'a>(
    places: &'a Places,
    from: &'a Path,
    to: &'a Path,
    free_space: &'a dyn Fn(&Path) -> Option<u64>,
) -> Move<'a> {
    Move {
        places,
        from,
        to,
        limits: LONG,
        free_space,
        now_ms: 1000,
    }
}

fn ignore(_: Progress) {}

#[test]
fn the_saves_move_whole_and_the_location_follows() {
    let dir = TestDir::new("saves-move-whole");
    let p = places(&dir);
    let to = dir.path("D/My saves");
    user_saves(&p.default_root);
    let before = inventory(&p.default_root);
    let mut seen = Vec::new();

    let committed = run(
        &request(&p, &p.default_root, &to, &no_limit),
        &mut |progress| seen.push(progress),
    )
    .unwrap();

    // The location changed before anything was removed: both copies are whole.
    assert_eq!(inventory(&p.default_root), before);
    assert_eq!(locate(&p).root, to);
    assert_eq!(committed.files, 8);
    // The progress: once before the first file, then once per file, ending at the total.
    assert_eq!(seen.len(), 9);
    assert_eq!(seen.last().unwrap().files, seen.last().unwrap().total_files);
    assert_eq!(seen.last().unwrap().bytes, seen.last().unwrap().total_bytes);

    let left = finish(&p, &committed);

    assert_eq!(left, 0);
    let mut moved = inventory(&to);
    assert_eq!(moved.remove(STAMP), None, "the stamp goes");
    assert_eq!(moved, without_tmp(before));
    // The old folder: only the temporary file of an interrupted write, never data.
    assert_eq!(
        inventory(&p.default_root).into_keys().collect::<Vec<_>>(),
        vec!["gba/1a/.game.sav.1-0.emudome-tmp".to_owned()]
    );
    assert!(!p.local.join(JOURNAL_FILE).exists());
    let located = locate(&p);
    assert_eq!(located.root, to);
    assert!(located.custom);
    assert_eq!(located.unfinished, None);
    assert_eq!(located.problem, None);
}

#[test]
fn the_copies_keep_the_originals_modification_time() {
    let dir = TestDir::new("saves-move-mtime");
    let p = places(&dir);
    let to = dir.path("other");
    let sav = p.default_root.join("gba/1a/game.sav");
    write_bytes(&sav, &[3; 100]);
    let long_ago = SystemTime::UNIX_EPOCH + Duration::from_secs(1_600_000_000);
    fs::File::options()
        .write(true)
        .open(&sav)
        .unwrap()
        .set_modified(long_ago)
        .unwrap();

    let committed = run(&request(&p, &p.default_root, &to, &no_limit), &mut ignore).unwrap();
    finish(&p, &committed);

    let copied = fs::metadata(to.join("gba/1a/game.sav")).unwrap();
    // «The newest save» is read from these times (resume): a move does not make every save new.
    let gap = copied.modified().unwrap().duration_since(long_ago).unwrap();
    assert!(gap < Duration::from_secs(2), "{gap:?}");
}

#[test]
fn an_interrupted_move_keeps_the_old_folder_in_use_and_goes_on_when_asked_again() {
    let dir = TestDir::new("saves-move-interrupted");
    let p = places(&dir);
    let to = dir.path("usb/saves");
    user_saves(&p.default_root);
    let before = inventory(&p.default_root);

    // The third file fails, as an unplugged disk or a crash would leave it.
    let mut calls = 0;
    let mut cut = |a: &Path, b: &Path| {
        calls += 1;
        if calls == 3 {
            return Err(io::Error::new(
                io::ErrorKind::NotFound,
                "the disk went away",
            ));
        }
        copy_file(a, b)
    };
    let failed = run_with(
        &request(&p, &p.default_root, &to, &no_limit),
        &mut ignore,
        &mut cut,
    );

    assert_eq!(
        failed,
        Err(ErrorCode::SavesMoveFailed {
            cause: IoCause::NotFound
        })
    );
    // Nothing lost, nothing switched: EmuDome keeps the old folder, whole.
    assert_eq!(inventory(&p.default_root), before);
    assert!(!p.local.join(LOCATION_FILE).exists());
    let located = locate(&p);
    assert_eq!(located.root, p.default_root);
    assert!(!located.custom);
    assert_eq!(located.unfinished, Some(to.clone()));
    assert_eq!(unfinished(&p, &p.default_root), Some(to.clone()));
    assert!(to.join(STAMP).is_file());

    // Asked again: the stamped folder is accepted, the two files already copied are not again.
    let mut copies = 0;
    let mut count = |a: &Path, b: &Path| {
        copies += 1;
        copy_file(a, b)
    };
    let committed = run_with(
        &request(&p, &p.default_root, &to, &no_limit),
        &mut ignore,
        &mut count,
    )
    .unwrap();
    assert_eq!(copies, 8 - 2);
    assert_eq!(finish(&p, &committed), 0);
    let mut moved = inventory(&to);
    moved.remove(STAMP);
    assert_eq!(moved, without_tmp(before));
    assert_eq!(unfinished(&p, &to), None);
    assert_eq!(locate(&p).unfinished, None);
}

#[test]
fn a_copy_that_differs_from_its_original_stops_the_move() {
    let dir = TestDir::new("saves-move-verify");
    let p = places(&dir);
    let to = dir.path("bad-disk");
    user_saves(&p.default_root);
    let before = inventory(&p.default_root);

    // A disk that writes something else than it was given.
    let mut corrupt = |a: &Path, b: &Path| verified(a, b, |_, b| fs::write(b, b"not the same"));
    let failed = run_with(
        &request(&p, &p.default_root, &to, &no_limit),
        &mut ignore,
        &mut corrupt,
    );

    assert_eq!(
        failed,
        Err(ErrorCode::SavesMoveFailed {
            cause: IoCause::Other
        })
    );
    assert_eq!(inventory(&p.default_root), before);
    assert_eq!(locate(&p).root, p.default_root);
}

#[test]
fn a_folder_inside_the_saves_or_holding_them_is_refused_before_anything_is_written() {
    let dir = TestDir::new("saves-move-inside");
    let p = places(&dir);
    user_saves(&p.default_root);
    let before = inventory(&dir.path(""));

    for to in [
        p.default_root.join("gba"),
        p.default_root.join("new/sub"),
        dir.path("data"),
    ] {
        assert_eq!(
            check(&request(&p, &p.default_root, &to, &no_limit)).unwrap_err(),
            ErrorCode::SavesMoveInsideSaves,
            "{}",
            to.display()
        );
        assert_eq!(
            run(&request(&p, &p.default_root, &to, &no_limit), &mut ignore).unwrap_err(),
            ErrorCode::SavesMoveInsideSaves
        );
    }
    // Not a file written: no journal, no stamp, no location.
    assert_eq!(inventory(&dir.path("")), before);
}

#[test]
fn the_folder_the_saves_are_in_is_refused_however_it_is_written() {
    let dir = TestDir::new("saves-move-same");
    let p = places(&dir);
    user_saves(&p.default_root);

    for to in [p.default_root.clone(), p.default_root.join(".")] {
        assert_eq!(
            check(&request(&p, &p.default_root, &to, &no_limit)).unwrap_err(),
            ErrorCode::SavesMoveSameFolder
        );
    }
}

#[test]
fn a_disk_without_room_for_the_saves_is_refused() {
    let dir = TestDir::new("saves-move-room");
    let p = places(&dir);
    let to = dir.path("small-card");
    user_saves(&p.default_root);
    let asked = std::cell::RefCell::new(Vec::<PathBuf>::new());
    let little = |at: &Path| {
        asked.borrow_mut().push(at.to_path_buf());
        Some(1000)
    };

    let refused = run(&request(&p, &p.default_root, &to, &little), &mut ignore).unwrap_err();

    let ErrorCode::SavesMoveNoRoom { needed, free } = refused else {
        panic!("{refused:?}");
    };
    assert_eq!(free, 1000);
    assert!(needed > ROOM_MARGIN);
    // Asked of the nearest folder that exists: the one chosen is not made yet.
    assert_eq!(asked.borrow().as_slice(), &[dir.path("")]);
    assert!(!to.exists());
    assert!(!p.local.join(JOURNAL_FILE).exists());

    // Enough room: it moves.
    let plenty = |_: &Path| Some(u64::MAX);
    assert!(run(&request(&p, &p.default_root, &to, &plenty), &mut ignore).is_ok());
}

#[test]
fn a_folder_with_files_of_its_own_is_refused_and_left_as_it_is() {
    let dir = TestDir::new("saves-move-taken");
    let p = places(&dir);
    let to = dir.path("Documents");
    user_saves(&p.default_root);
    write_bytes(&to.join("notes.txt"), b"mine");

    assert_eq!(
        run(&request(&p, &p.default_root, &to, &no_limit), &mut ignore).unwrap_err(),
        ErrorCode::SavesMoveFolderNotEmpty
    );
    assert_eq!(
        inventory(&to),
        BTreeMap::from([("notes.txt".to_owned(), b"mine".to_vec())])
    );

    // An unfinished copy of ANOTHER folder's saves is not mixed with these either.
    let other = dir.path("Other copy");
    write_bytes(&other.join("gba/2b/game.sav"), &[1; 10]);
    write_bytes(&other.join(STAMP), b"Z:/somewhere/else");
    assert_eq!(
        check(&request(&p, &p.default_root, &other, &no_limit)).unwrap_err(),
        ErrorCode::SavesMoveFolderNotEmpty
    );
}

#[test]
fn a_folder_too_long_for_a_3ds_games_files_is_refused() {
    let dir = TestDir::new("saves-move-3ds-path");
    let p = places(&dir);
    user_saves(&p.default_root);
    // Azahar's deepest file is 93 characters under the game's folder (`3ds/<20 hex>`): a saves'
    // folder of 150 characters is over Windows' 259 without long paths.
    let to = PathBuf::from(format!("C:/{}", "a".repeat(147)));
    let mut legacy = request(&p, &p.default_root, &to, &no_limit);
    legacy.limits = LEGACY;

    let refused = check(&legacy).unwrap_err();

    let ErrorCode::SavesMovePathTooLong { length, limit } = refused else {
        panic!("{refused:?}");
    };
    assert_eq!(limit, 247);
    assert!(length > limit);
    // With long paths it is fine (nothing to create here: only checked).
    legacy.limits = LONG;
    assert!(matches!(
        check(&legacy),
        Ok(_) | Err(ErrorCode::SavesMoveFailed { .. })
    ));
}

#[test]
fn the_saves_go_back_to_emudomes_own_folder() {
    let dir = TestDir::new("saves-move-back");
    let p = places(&dir);
    let custom = dir.path("custom");
    user_saves(&p.default_root);
    let before = without_tmp(inventory(&p.default_root));
    let there = run(
        &request(&p, &p.default_root, &custom, &no_limit),
        &mut ignore,
    )
    .unwrap();
    finish(&p, &there);
    assert!(p.local.join(LOCATION_FILE).is_file());

    // EmuDome's own folder still holds the temporary file only: not files of the user's.
    let back = run(
        &request(&p, &custom, &p.default_root, &no_limit),
        &mut ignore,
    )
    .unwrap();
    assert_eq!(finish(&p, &back), 0);

    assert!(!p.local.join(LOCATION_FILE).exists());
    let located = locate(&p);
    assert_eq!(located.root, p.default_root);
    assert!(!located.custom);
    assert_eq!(without_tmp(inventory(&p.default_root)), before);
    // The user's folder itself stays, empty.
    assert!(custom.is_dir());
    assert!(inventory(&custom).is_empty());
}

#[test]
fn an_unreadable_location_is_never_written_over_and_the_saves_do_not_move() {
    let dir = TestDir::new("saves-move-unreadable");
    let p = places(&dir);
    user_saves(&p.default_root);
    write_bytes(&p.local.join(LOCATION_FILE), b"{ not json");

    let located = locate(&p);
    assert_eq!(located.root, p.default_root);
    assert_eq!(
        located.problem,
        Some(ErrorCode::SavesLocationUnreadable {
            cause: IoCause::Other
        })
    );
    let to = dir.path("elsewhere");
    assert_eq!(
        run(&request(&p, &p.default_root, &to, &no_limit), &mut ignore).unwrap_err(),
        ErrorCode::SavesLocationUnreadable {
            cause: IoCause::Other
        }
    );
    assert_eq!(
        fs::read(p.local.join(LOCATION_FILE)).unwrap(),
        b"{ not json".to_vec()
    );
    assert!(!to.exists());
    // A relative path is not a place either.
    write_bytes(
        &p.local.join(LOCATION_FILE),
        br#"{"$schema":1,"dir":"saves"}"#,
    );
    assert!(locate(&p).problem.is_some());
}

#[test]
fn a_start_after_the_location_changed_finishes_removing_the_old_copies() {
    let dir = TestDir::new("saves-move-resume-cleanup");
    let p = places(&dir);
    let to = dir.path("new");
    user_saves(&p.default_root);
    let before = without_tmp(inventory(&p.default_root));
    // Committed, then the app stopped before `finish`.
    run(&request(&p, &p.default_root, &to, &no_limit), &mut ignore).unwrap();
    assert!(p.local.join(JOURNAL_FILE).is_file());

    let located = locate(&p);

    assert_eq!(located.root, to);
    assert_eq!(located.unfinished, None);
    assert!(!p.local.join(JOURNAL_FILE).exists());
    assert!(!to.join(STAMP).exists());
    assert!(without_tmp(inventory(&p.default_root)).is_empty());
    assert_eq!(inventory(&to), before);
}

#[test]
fn an_old_file_changed_after_its_copy_stays_where_it_is() {
    let dir = TestDir::new("saves-move-changed");
    let p = places(&dir);
    let to = dir.path("new");
    user_saves(&p.default_root);
    let committed = run(&request(&p, &p.default_root, &to, &no_limit), &mut ignore).unwrap();
    // Something wrote into the old folder after the copy (it never should: nothing runs then).
    write_bytes(&p.default_root.join("gba/1a/slot1.state"), &[8; 3001]);

    assert_eq!(finish(&p, &committed), 1);
    assert_eq!(
        fs::read(p.default_root.join("gba/1a/slot1.state")).unwrap(),
        vec![8; 3001]
    );
    assert_eq!(
        fs::read(to.join("gba/1a/slot1.state")).unwrap(),
        vec![7; 3000]
    );
}

#[test]
fn a_device_with_no_saves_yet_moves_at_once() {
    let dir = TestDir::new("saves-move-empty");
    let p = places(&dir);
    let to = dir.path("first");

    let committed = run(&request(&p, &p.default_root, &to, &no_limit), &mut ignore).unwrap();

    assert_eq!(committed.files, 0);
    assert_eq!(finish(&p, &committed), 0);
    assert_eq!(locate(&p).root, to);
}

#[test]
fn a_missing_folder_is_told_at_start() {
    let dir = TestDir::new("saves-move-missing");
    let p = places(&dir);
    let gone = dir.path("unplugged/saves");
    write_location(&p, &gone).unwrap();

    let located = locate(&p);

    assert_eq!(located.root, gone);
    assert_eq!(
        located.problem,
        Some(ErrorCode::SavesFolderMissing {
            folder: gone.to_string_lossy().into_owned()
        })
    );
}
