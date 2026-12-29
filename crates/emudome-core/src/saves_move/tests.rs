//! Moving the saves to another folder, on temporary folders only.

use std::collections::BTreeMap;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use super::{
    check, copy_file, finish, locate, relocate, run, run_with, unfinished, verified,
    write_location, Committed, Move, Places, Progress, JOURNAL_FILE, LEFTOVER_PREFIX,
    LOCATION_FILE, ROOM_MARGIN, STAMP,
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
fn a_folder_with_emudome_saves_of_its_own_is_refused_and_left_as_it_is() {
    let dir = TestDir::new("saves-move-taken");
    let p = places(&dir);
    let to = dir.path("Old install");
    user_saves(&p.default_root);
    write_bytes(&to.join("gba/9f/game.sav"), b"theirs");

    assert_eq!(
        run(&request(&p, &p.default_root, &to, &no_limit), &mut ignore).unwrap_err(),
        ErrorCode::SavesMoveFolderNotEmpty
    );
    assert_eq!(
        inventory(&to),
        BTreeMap::from([("gba/9f/game.sav".to_owned(), b"theirs".to_vec())])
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

fn set_mtime(path: &Path, at: SystemTime) {
    fs::File::options()
        .write(true)
        .open(path)
        .unwrap()
        .set_modified(at)
        .unwrap();
}

#[test]
fn moving_from_a_chosen_folder_that_is_not_there_is_refused_whatever_the_target() {
    let dir = TestDir::new("saves-move-from-missing");
    let p = places(&dir);
    let gone = dir.path("unplugged/saves");
    write_location(&p, &gone).unwrap();
    let elsewhere = dir.path("elsewhere");
    let missing = ErrorCode::SavesFolderMissing {
        folder: gone.to_string_lossy().into_owned(),
    };

    // «Riportali nella cartella di EmuDome», or another folder: nothing to copy, never committed.
    for to in [p.default_root.clone(), elsewhere.clone()] {
        assert_eq!(
            run(&request(&p, &gone, &to, &no_limit), &mut ignore).unwrap_err(),
            missing
        );
    }
    assert_eq!(locate(&p).root, gone);
    assert!(!p.local.join(JOURNAL_FILE).exists());
    assert!(!elsewhere.exists());
    assert!(!p.default_root.exists());
}

#[test]
fn the_saves_are_ready_only_where_they_can_be_read_and_written() {
    let dir = TestDir::new("saves-move-ready");
    let p = places(&dir);
    // EmuDome's own folder, not made yet: ready (no saves so far).
    assert_eq!(locate(&p).ready(), Ok(p.default_root.clone()));

    // A chosen folder that is not there: not ready, and looked at again each time.
    let usb = dir.path("usb/saves");
    write_location(&p, &usb).unwrap();
    let located = locate(&p);
    assert_eq!(
        located.ready(),
        Err(ErrorCode::SavesFolderMissing {
            folder: usb.to_string_lossy().into_owned()
        })
    );
    fs::create_dir_all(&usb).unwrap();
    assert_eq!(located.ready(), Ok(usb.clone()));

    // An unreadable location: never EmuDome's own folder with nothing in it.
    write_bytes(&p.local.join(LOCATION_FILE), b"garbage");
    assert_eq!(
        locate(&p).ready(),
        Err(ErrorCode::SavesLocationUnreadable {
            cause: IoCause::Other
        })
    );
}

#[test]
fn what_is_not_emudomes_in_a_chosen_folder_is_never_moved_nor_removed() {
    let dir = TestDir::new("saves-move-others");
    let p = places(&dir);
    let stick = dir.path("stick");
    // The folder chosen holds the user's own things: they are not in the way, and stay.
    write_bytes(&stick.join("photos/a.jpg"), b"jpeg");
    write_bytes(&stick.join("notes.txt"), b"mine");
    user_saves(&p.default_root);
    let saves = without_tmp(inventory(&p.default_root));
    let there = run(
        &request(&p, &p.default_root, &stick, &no_limit),
        &mut ignore,
    )
    .unwrap();
    assert_eq!(there.others, 0);
    finish(&p, &there);
    assert_eq!(fs::read(stick.join("notes.txt")).unwrap(), b"mine".to_vec());

    // Moving on: only EmuDome's entries go; the user's stay, counted, never removed.
    let next = dir.path("next");
    let moved = run(&request(&p, &stick, &next, &no_limit), &mut ignore).unwrap();
    assert_eq!(moved.others, 2);
    assert_eq!(finish(&p, &moved), 0);
    assert_eq!(inventory(&next), saves);
    assert_eq!(
        inventory(&stick),
        BTreeMap::from([
            ("notes.txt".to_owned(), b"mine".to_vec()),
            ("photos/a.jpg".to_owned(), b"jpeg".to_vec()),
        ])
    );
}

#[test]
fn a_stamp_without_its_journal_lets_nothing_be_removed_or_overwritten() {
    let dir = TestDir::new("saves-move-stale-stamp");
    let p = places(&dir);
    let b = dir.path("B");
    user_saves(&p.default_root);
    // A move to B that stopped, then the journal gone (a start that could not see B): B keeps
    // copies and a stamp naming these saves.
    write_bytes(
        &b.join("gba/1a/game.sav"),
        b"older copy, the only one of this",
    );
    write_bytes(
        &b.join("gba/7c/game.sav"),
        b"a game the saves no longer have",
    );
    write_bytes(&b.join(STAMP), p.default_root.to_string_lossy().as_bytes());
    let before = inventory(&b);

    assert_eq!(
        run(&request(&p, &p.default_root, &b, &no_limit), &mut ignore).unwrap_err(),
        ErrorCode::SavesMoveFolderNotEmpty
    );
    assert_eq!(inventory(&b), before);
}

#[test]
fn a_stamp_in_the_folder_in_use_is_taken_away_at_start() {
    let dir = TestDir::new("saves-move-live-stamp");
    let p = places(&dir);
    let live = dir.path("live");
    user_saves(&live);
    write_bytes(&live.join(STAMP), b"Z:/old");
    write_location(&p, &live).unwrap();

    assert_eq!(locate(&p).root, live);

    assert!(!live.join(STAMP).exists());
    assert!(live.join("gba/1a/game.sav").is_file());
}

#[test]
fn what_an_earlier_move_left_in_emudomes_folder_is_set_aside_on_the_way_back() {
    let dir = TestDir::new("saves-move-leftover");
    let p = places(&dir);
    let custom = dir.path("custom");
    user_saves(&custom);
    write_location(&p, &custom).unwrap();
    // A file that stayed behind once (changed after its copy).
    write_bytes(&p.default_root.join("gba/1a/slot2.state"), b"left behind");
    let saves = without_tmp(inventory(&custom));

    let back = run(
        &request(&p, &custom, &p.default_root, &no_limit),
        &mut ignore,
    )
    .unwrap();
    finish(&p, &back);

    let aside = back.set_aside.clone().unwrap();
    assert!(aside
        .file_name()
        .unwrap()
        .to_string_lossy()
        .starts_with(LEFTOVER_PREFIX));
    assert_eq!(aside.parent(), p.default_root.parent());
    // Never deleted: whole, beside the saves.
    assert_eq!(
        fs::read(aside.join("gba/1a/slot2.state")).unwrap(),
        b"left behind".to_vec()
    );
    assert_eq!(without_tmp(inventory(&p.default_root)), saves);
    assert_eq!(locate(&p).root, p.default_root);
}

#[test]
fn a_resumed_move_gives_the_copies_it_keeps_their_originals_time() {
    let dir = TestDir::new("saves-move-resume-time");
    let p = places(&dir);
    let to = dir.path("to");
    let sav = p.default_root.join("gba/1a/game.sav");
    write_bytes(&sav, &[4; 64]);
    let long_ago = SystemTime::UNIX_EPOCH + Duration::from_secs(1_600_000_000);
    set_mtime(&sav, long_ago);
    // An earlier pass of this move copied it (equal bytes) but stopped before its time was set.
    write_bytes(&to.join("gba/1a/game.sav"), &[4; 64]);
    write_bytes(&to.join(STAMP), p.default_root.to_string_lossy().as_bytes());
    let journal = format!(
        r#"{{"$schema":1,"from":{:?},"to":{:?},"started":1}}"#,
        p.default_root.to_string_lossy(),
        to.to_string_lossy()
    );
    write_bytes(&p.local.join(JOURNAL_FILE), journal.as_bytes());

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

    assert_eq!(copies, 0, "equal: not copied again");
    let kept = fs::metadata(to.join("gba/1a/game.sav")).unwrap();
    let gap = kept.modified().unwrap().duration_since(long_ago).unwrap();
    assert!(gap < Duration::from_secs(2), "{gap:?}");
    // So the old copy goes: it is the same file, same time.
    assert_eq!(finish(&p, &committed), 0);
    assert!(!sav.exists());
}

#[test]
fn a_start_keeps_the_journal_while_it_cannot_finish() {
    let dir = TestDir::new("saves-move-keep-journal");
    let p = places(&dir);
    let to = dir.path("usb/saves");
    user_saves(&p.default_root);
    run(&request(&p, &p.default_root, &to, &no_limit), &mut ignore).unwrap();
    // The new folder's disk is unplugged before the old copies went.
    fs::rename(&to, dir.path("usb/away")).unwrap();

    let located = locate(&p);

    assert_eq!(located.root, to);
    assert!(
        p.local.join(JOURNAL_FILE).is_file(),
        "kept for a later start"
    );
    assert!(p.default_root.join("gba/1a/game.sav").is_file());

    // The location unreadable: the journal may be the only record of where the saves are.
    write_bytes(&p.local.join(LOCATION_FILE), b"garbage");
    locate(&p);
    assert!(p.local.join(JOURNAL_FILE).is_file());
}

#[test]
fn two_names_of_one_folder_never_remove_its_files() {
    let dir = TestDir::new("saves-move-one-folder");
    let p = places(&dir);
    user_saves(&p.default_root);
    let before = inventory(&p.default_root);
    let committed = Committed {
        from: p.default_root.clone(),
        to: p.default_root.join("."),
        files: 8,
        bytes: 0,
        others: 0,
        set_aside: None,
    };

    assert_eq!(finish(&p, &committed), 0);

    assert_eq!(inventory(&p.default_root), before);
}

#[test]
fn a_folder_gone_for_good_is_replaced_by_one_that_holds_the_saves() {
    let dir = TestDir::new("saves-move-relocate");
    let p = places(&dir);
    let gone = dir.path("E/saves");
    let found = dir.path("F/saves");
    user_saves(&found);
    write_location(&p, &gone).unwrap();

    // A folder that is not there either is refused.
    let nowhere = dir.path("G/saves");
    assert_eq!(
        relocate(&p, &gone, &nowhere, 5),
        Err(ErrorCode::SavesFolderMissing {
            folder: nowhere.to_string_lossy().into_owned()
        })
    );
    assert_eq!(relocate(&p, &gone, &found, 5), Ok(()));
    let located = locate(&p);
    assert_eq!(located.root, found);
    assert_eq!(located.ready(), Ok(found.clone()));
    // Nothing copied, nothing removed.
    assert!(found.join("gba/1a/game.sav").is_file());

    // While the saves can be used where they are, they are moved instead.
    assert_eq!(
        relocate(&p, &found, &p.default_root, 6),
        Err(ErrorCode::SavesRelocateNotNeeded)
    );
}

#[test]
fn an_unreadable_location_is_set_aside_when_the_saves_are_looked_for_elsewhere() {
    let dir = TestDir::new("saves-move-relocate-unreadable");
    let p = places(&dir);
    write_bytes(&p.local.join(LOCATION_FILE), b"garbage");

    assert_eq!(relocate(&p, &p.default_root, &p.default_root, 7), Ok(()));

    // Never written over: kept beside, whole.
    assert_eq!(
        fs::read(p.local.join("saves-location.unreadable-7.json")).unwrap(),
        b"garbage".to_vec()
    );
    let located = locate(&p);
    assert_eq!(located.problem, None);
    assert_eq!(located.ready(), Ok(p.default_root.clone()));
}
