//! The sync on the in-memory Drive: two devices, every way a run can end, and the data on both
//! sides after each (engineering rule 1).

use std::fs;

use emudome_core::GameKey;

use super::{
    excluded, library_snapshot, quick_stem, Area, Device, Direction, Keep, Syncer, CONFLICT_COPIES,
};
use crate::decide::Decision;
use crate::drive::fake::FakeDrive;
use crate::drive::{md5_hex, DriveApi, Properties};
use crate::index::SyncIndex;
use crate::marker::InUse;
use crate::test_http::TestDir;
use crate::SyncError;

/// One device: its data folder (saves, settings, the sync index) and its name.
struct Phone {
    dir: TestDir,
    device: Device,
    index: SyncIndex,
}

impl Phone {
    fn new(name: &str) -> Self {
        let dir = TestDir::new(&format!("sync-{name}"));
        let index = SyncIndex::open(&dir.path("sync"));
        Self {
            dir,
            device: Device {
                id: format!("id-{name}"),
                name: name.to_owned(),
            },
            index,
        }
    }

    fn game(&self) -> Area {
        let mut props = Properties::new();
        props.insert("playTime".into(), "3600".into());
        Area::game(&self.dir.path("saves"), &game(), props).with_title(Some("My Game"))
    }

    fn save(&self, rel: &str, bytes: &[u8]) {
        self.dir.write(&format!("saves/gba/1a2b/{rel}"), bytes);
    }

    fn read(&self, rel: &str) -> Option<Vec<u8>> {
        fs::read(self.dir.path(&format!("saves/gba/1a2b/{rel}"))).ok()
    }

    fn syncer<'a>(&'a mut self, drive: &'a FakeDrive) -> Syncer<'a, FakeDrive> {
        Syncer::new(drive, &self.index, self.device.clone())
    }
}

fn game() -> GameKey {
    GameKey::parse("gba:1a2b").unwrap()
}

fn drive_content(drive: &FakeDrive, path: &[&str]) -> Option<Vec<u8>> {
    drive.at(path).and_then(|f| drive.content(&f.id))
}

#[test]
fn backups_conflict_copies_and_temporary_files_never_sync() {
    for rel in [
        "backups/1700000000000.manual.sav",
        "conflicts/1-pc/game.sav",
        "broken-1700000000000.sav",
        ".game.sav.123-4.emudome-tmp",
        "sub/.x.json.1-1.emudome-tmp",
        "library.json.unreadable",
    ] {
        assert!(excluded(rel), "{rel}");
    }
    for rel in [
        "game.sav",
        "slot1.state",
        "melonDS DS/dldi_sd_card.bin",
        "backup.sav",
    ] {
        assert!(!excluded(rel), "{rel}");
    }
}

#[tokio::test]
async fn a_first_push_mirrors_the_game_folder_and_another_device_pulls_it() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    pc.save("game.sav", b"sav-1");
    pc.save("slot1.state", b"state-1");
    pc.save("melonDS DS/dldi_sd_card.bin", b"sd");
    pc.save("backups/1.manual.sav", b"old");
    pc.save("broken-1.sav", b"broken");
    pc.save(".game.sav.1-1.emudome-tmp", b"tmp");
    let area = pc.game();
    let out = pc
        .syncer(&drive)
        .push_after_exit(&area, 5_000)
        .await
        .unwrap();
    assert_eq!(
        out.pushed,
        vec![
            "gba/1a2b/game.sav",
            "gba/1a2b/melonDS DS/dldi_sd_card.bin",
            "gba/1a2b/slot1.state"
        ]
    );
    let paths: Vec<String> = drive.tree().into_iter().map(|(p, _)| p).collect();
    assert_eq!(
        paths,
        vec![
            "EmuDome",
            "EmuDome/Game Boy Advance",
            "EmuDome/Game Boy Advance/My Game",
            "EmuDome/Game Boy Advance/My Game/game.sav",
            "EmuDome/Game Boy Advance/My Game/melonDS DS",
            "EmuDome/Game Boy Advance/My Game/melonDS DS/dldi_sd_card.bin",
            "EmuDome/Game Boy Advance/My Game/slot1.state",
        ]
    );
    let sav = drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "game.sav"])
        .unwrap();
    assert_eq!(sav.app_properties["game"], "gba:1a2b");
    assert_eq!(sav.app_properties["device"], "id-pc");
    assert_eq!(sav.app_properties["deviceName"], "pc");
    assert_eq!(sav.app_properties["playTime"], "3600");
    let entry = pc.index.get("gba/1a2b/game.sav").unwrap();
    assert_eq!(entry.md5, md5_hex(b"sav-1"));
    assert_eq!(entry.id, sav.id);

    let mut phone = Phone::new("phone");
    let area = phone.game();
    let out = phone
        .syncer(&drive)
        .pull_before_launch(&area)
        .await
        .unwrap();
    assert_eq!(out.pulled.len(), 3);
    assert_eq!(phone.read("game.sav").unwrap(), b"sav-1");
    assert_eq!(phone.read("melonDS DS/dldi_sd_card.bin").unwrap(), b"sd");
    assert_eq!(phone.read("backups/1.manual.sav"), None);
    // Nothing left to do on either side.
    for device in [&mut pc, &mut phone] {
        let area = device.game();
        let steps = device.syncer(&drive).plan(&area).await.unwrap();
        assert!(steps.iter().all(|s| s.decision == Decision::InSync));
    }
}

#[tokio::test]
async fn played_on_one_device_then_the_other_each_gets_the_newer_save() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let mut phone = Phone::new("phone");
    pc.save("game.sav", b"v1");
    let (a, b) = (pc.game(), phone.game());
    pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();
    phone.syncer(&drive).pull_before_launch(&b).await.unwrap();

    phone.save("game.sav", b"v2-phone");
    let out = phone
        .syncer(&drive)
        .push_after_exit(&b, 5_000)
        .await
        .unwrap();
    assert_eq!(out.pushed, vec!["gba/1a2b/game.sav"]);
    // A pull run leaves this device's changes for later, a push run Drive's.
    pc.save("slot2.state", b"pc-state");
    let out = pc.syncer(&drive).pull_before_launch(&a).await.unwrap();
    assert_eq!(out.pulled, vec!["gba/1a2b/game.sav"]);
    assert_eq!(out.waiting, vec!["gba/1a2b/slot2.state"]);
    assert_eq!(pc.read("game.sav").unwrap(), b"v2-phone");
    assert!(drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "slot2.state"])
        .is_none());
}

#[tokio::test]
async fn a_save_or_a_game_folder_made_twice_on_drive_is_always_the_oldest_copy() {
    // A create whose answer was lost and that was sent again made a second copy (the REST
    // client now looks first, but older runs or two devices at once can leave one). Every
    // device reads and writes the oldest copy, whatever its index remembers, and no save is lost.
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let mut phone = Phone::new("phone");
    pc.save("game.sav", b"v1");
    let (a, b) = (pc.game(), phone.game());
    pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();
    let folder = drive
        .at(&["EmuDome", "Game Boy Advance", "My Game"])
        .unwrap();
    let oldest = drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "game.sav"])
        .unwrap();
    // The second copy of the save, and pc's index pointing at it (the retry's answer).
    let twin = drive
        .create(
            &folder.id,
            "game.sav",
            &oldest.app_properties,
            crate::drive::Content::Bytes(b"v1".to_vec()),
        )
        .await
        .unwrap();
    let mut entry = pc.index.get("gba/1a2b/game.sav").unwrap();
    entry.id = twin.id.clone();
    pc.index.set("gba/1a2b/game.sav", entry).unwrap();
    // A second folder tagged for the same game, newer, holding a stray save.
    let stray = drive
        .create_folder(&folder.parents[0], "My Game (2)", &folder.app_properties)
        .await
        .unwrap();
    drive
        .create(
            &stray.id,
            "game.sav",
            &Properties::new(),
            crate::drive::Content::Bytes(b"stray".to_vec()),
        )
        .await
        .unwrap();

    // pc plays on: its push goes over the oldest copy, in the oldest folder.
    pc.save("game.sav", b"v2-pc");
    let out = pc.syncer(&drive).push_after_exit(&a, 6_000).await.unwrap();
    assert_eq!(out.pushed, vec!["gba/1a2b/game.sav"]);
    assert_eq!(drive.content(&oldest.id).unwrap(), b"v2-pc");
    assert_eq!(pc.index.get("gba/1a2b/game.sav").unwrap().id, oldest.id);
    // The phone pulls that copy, never the twin nor the stray folder's.
    phone.syncer(&drive).pull_before_launch(&b).await.unwrap();
    assert_eq!(phone.read("game.sav").unwrap(), b"v2-pc");
    // And back: the phone's next save reaches pc the same way.
    phone.save("game.sav", b"v3-phone");
    phone
        .syncer(&drive)
        .push_after_exit(&b, 7_000)
        .await
        .unwrap();
    pc.syncer(&drive).pull_before_launch(&a).await.unwrap();
    assert_eq!(pc.read("game.sav").unwrap(), b"v3-phone");
    assert_eq!(drive.content(&oldest.id).unwrap(), b"v3-phone");
    // Nothing on Drive was deleted: the twin and the stray copy are still there, untouched.
    assert_eq!(drive.content(&twin.id).unwrap(), b"v1");
    for device in [&mut pc, &mut phone] {
        let area = device.game();
        let steps = device.syncer(&drive).plan(&area).await.unwrap();
        assert!(steps.iter().all(|s| s.decision == Decision::InSync));
    }
}

#[tokio::test]
async fn played_on_both_is_asked_and_both_saves_survive_either_choice() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let mut phone = Phone::new("phone");
    pc.save("game.sav", b"base");
    let (a, b) = (pc.game(), phone.game());
    pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();
    phone.syncer(&drive).pull_before_launch(&b).await.unwrap();

    // Both play offline from the same base.
    pc.save("game.sav", b"pc-progress");
    phone.save("game.sav", b"phone-progress");
    phone
        .syncer(&drive)
        .push_after_exit(&b, 5_000)
        .await
        .unwrap();

    // The PC finds a conflict: nothing moves, either way.
    for direction in [Direction::Pull, Direction::Push, Direction::Both] {
        let out = pc.syncer(&drive).run(&a, direction).await.unwrap();
        assert!(out.pulled.is_empty() && out.pushed.is_empty());
        assert_eq!(out.conflicts.len(), 1);
        let c = &out.conflicts[0];
        assert_eq!(c.path, "gba/1a2b/game.sav");
        assert_eq!(c.remote_device.as_deref(), Some("phone"));
        assert_eq!(c.remote_play_time, Some(3600));
        assert_eq!(c.local_size, 11);
        assert_eq!(c.remote_size, 14);
    }
    assert_eq!(pc.read("game.sav").unwrap(), b"pc-progress");
    assert_eq!(
        drive_content(
            &drive,
            &["EmuDome", "Game Boy Advance", "My Game", "game.sav"]
        )
        .unwrap(),
        b"phone-progress"
    );

    // The PC keeps its own: Drive's copy (the phone's) stays on Drive as a copy.
    assert!(pc
        .syncer(&drive)
        .resolve(&a, "game.sav", Keep::Local, 5)
        .await
        .unwrap());
    assert_eq!(
        drive_content(
            &drive,
            &["EmuDome", "Game Boy Advance", "My Game", "game.sav"]
        )
        .unwrap(),
        b"pc-progress"
    );
    assert_eq!(
        drive_content(
            &drive,
            &[
                "EmuDome",
                "Game Boy Advance",
                "My Game",
                "conflicts",
                "5-phone",
                "game.sav"
            ]
        )
        .unwrap(),
        b"phone-progress"
    );
    assert_eq!(pc.read("game.sav").unwrap(), b"pc-progress");
    assert_eq!(
        pc.read("conflicts/5-phone/game.sav").unwrap(),
        b"phone-progress",
        "and here, where the game's backups list it"
    );
    // Settled: a second resolve finds nothing to do.
    assert!(!pc
        .syncer(&drive)
        .resolve(&a, "game.sav", Keep::Local, 6)
        .await
        .unwrap());

    // The phone's own save is the one Drive had (now kept as the copy): it simply gets the
    // PC's.
    let out = phone.syncer(&drive).run(&b, Direction::Pull).await.unwrap();
    assert_eq!(out.pulled, vec!["gba/1a2b/game.sav"]);
    assert_eq!(phone.read("game.sav").unwrap(), b"pc-progress");

    // Played on both again; this time the PC keeps Drive's (the phone's): its own stays on the
    // PC as a copy.
    pc.save("game.sav", b"pc-2");
    phone.save("game.sav", b"phone-2");
    phone
        .syncer(&drive)
        .push_after_exit(&b, 5_000)
        .await
        .unwrap();
    assert!(pc
        .syncer(&drive)
        .resolve(&a, "game.sav", Keep::Remote, 7)
        .await
        .unwrap());
    assert_eq!(pc.read("game.sav").unwrap(), b"phone-2");
    assert_eq!(pc.read("conflicts/7-pc/game.sav").unwrap(), b"pc-2");
    // The kept copies never sync, and both devices are settled.
    for device in [&mut pc, &mut phone] {
        let area = device.game();
        let out = device
            .syncer(&drive)
            .run(&area, Direction::Both)
            .await
            .unwrap();
        assert!(out.pulled.is_empty() && out.pushed.is_empty() && out.conflicts.is_empty());
    }
    assert!(drive
        .at(&[
            "EmuDome",
            "Game Boy Advance",
            "My Game",
            "conflicts",
            "7-pc"
        ])
        .is_none());
}

/// The names of the folders under the game's local `conflicts/`.
fn kept(device: &Phone) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(device.dir.path("saves/gba/1a2b/conflicts"))
        .into_iter()
        .flatten()
        .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
        .collect();
    names.sort();
    names
}

#[tokio::test]
async fn an_answer_that_fails_and_is_given_again_keeps_one_local_copy() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let mut phone = Phone::new("phone");
    pc.save("game.sav", b"base");
    let (a, b) = (pc.game(), phone.game());
    pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();
    phone.syncer(&drive).pull_before_launch(&b).await.unwrap();
    pc.save("game.sav", b"pc-progress");
    phone.save("game.sav", b"phone-progress");
    phone
        .syncer(&drive)
        .push_after_exit(&b, 5_000)
        .await
        .unwrap();

    // «This device»: the phone's save comes down, then Drive refuses its copy, twice.
    drive.fail_on(Some("copy"));
    for now in [5, 6] {
        assert!(pc
            .syncer(&drive)
            .resolve(&a, "game.sav", Keep::Local, now)
            .await
            .is_err());
    }
    assert_eq!(kept(&pc), ["5-phone"]);

    // «Drive's»: this device's save is kept, then the download fails, twice.
    drive.fail_on(Some("download"));
    for now in [7, 8] {
        assert!(pc
            .syncer(&drive)
            .resolve(&a, "game.sav", Keep::Remote, now)
            .await
            .is_err());
    }
    assert_eq!(kept(&pc), ["5-phone", "7-pc"]);
    assert_eq!(pc.read("game.sav").unwrap(), b"pc-progress");

    drive.fail_on(None);
    assert!(pc
        .syncer(&drive)
        .resolve(&a, "game.sav", Keep::Remote, 9)
        .await
        .unwrap());
    assert_eq!(kept(&pc), ["5-phone", "7-pc"]);
    assert_eq!(pc.read("game.sav").unwrap(), b"phone-progress");
    assert_eq!(pc.read("conflicts/7-pc/game.sav").unwrap(), b"pc-progress");
}

#[tokio::test]
async fn an_answer_whose_push_failed_after_the_copy_makes_no_second_copy_on_drive() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let mut phone = Phone::new("phone");
    pc.save("game.sav", b"base");
    let (a, b) = (pc.game(), phone.game());
    pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();
    phone.syncer(&drive).pull_before_launch(&b).await.unwrap();
    pc.save("game.sav", b"pc-progress");
    phone.save("game.sav", b"phone-progress");
    phone
        .syncer(&drive)
        .push_after_exit(&b, 5_000)
        .await
        .unwrap();

    drive.fail_on(Some("update"));
    assert!(pc
        .syncer(&drive)
        .resolve(&a, "game.sav", Keep::Local, 5)
        .await
        .is_err());
    drive.fail_on(None);
    assert!(pc
        .syncer(&drive)
        .resolve(&a, "game.sav", Keep::Local, 6)
        .await
        .unwrap());

    let copies: Vec<String> = drive
        .tree()
        .into_iter()
        .filter(|(path, f)| !f.folder && path.contains("/conflicts/"))
        .map(|(path, _)| path)
        .collect();
    assert_eq!(
        copies,
        ["EmuDome/Game Boy Advance/My Game/conflicts/5-phone/game.sav"]
    );
    assert_eq!(kept(&pc), ["5-phone"]);
    assert_eq!(
        drive_content(
            &drive,
            &["EmuDome", "Game Boy Advance", "My Game", "game.sav"]
        )
        .unwrap(),
        b"pc-progress"
    );
}

#[tokio::test]
async fn old_copies_drive_also_holds_are_removed_and_this_devices_own_never() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let mut phone = Phone::new("phone");
    pc.save("game.sav", b"base");
    let (a, b) = (pc.game(), phone.game());
    pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();

    // Two conflicts more than the cap: the first keeps Drive's (this device's copy is then the
    // only one of its version), the others keep this device's.
    let rounds = CONFLICT_COPIES as u64 + 2;
    for round in 0..=rounds {
        phone.syncer(&drive).pull_before_launch(&b).await.unwrap();
        pc.save("game.sav", format!("pc-{round}").as_bytes());
        phone.save("game.sav", format!("phone-{round}").as_bytes());
        phone
            .syncer(&drive)
            .push_after_exit(&b, 5_000)
            .await
            .unwrap();
        let keep = if round == 0 {
            Keep::Remote
        } else {
            Keep::Local
        };
        assert!(pc
            .syncer(&drive)
            .resolve(&a, "game.sav", keep, 100 + round)
            .await
            .unwrap());
    }

    let mut expected = vec!["100-pc".to_owned()];
    expected.extend((3..=rounds).map(|r| format!("{}-phone", 100 + r)));
    assert_eq!(kept(&pc), expected);
    assert_eq!(pc.read("conflicts/100-pc/game.sav").unwrap(), b"pc-0");
    // What left this device is still on Drive.
    assert_eq!(
        drive_content(
            &drive,
            &[
                "EmuDome",
                "Game Boy Advance",
                "My Game",
                "conflicts",
                "101-phone",
                "game.sav"
            ]
        )
        .unwrap(),
        b"phone-1"
    );
}

#[tokio::test]
async fn an_answer_whose_download_fails_or_does_not_match_changes_nothing() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let mut phone = Phone::new("phone");
    pc.save("game.sav", b"base");
    let (a, b) = (pc.game(), phone.game());
    pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();
    phone.syncer(&drive).pull_before_launch(&b).await.unwrap();
    pc.save("game.sav", b"pc-progress");
    phone.save("game.sav", b"phone-progress");
    phone
        .syncer(&drive)
        .push_after_exit(&b, 5_000)
        .await
        .unwrap();
    let path = ["EmuDome", "Game Boy Advance", "My Game", "game.sav"];
    let remote = drive.at(&path).unwrap();

    for broken in ["the download fails", "the bytes do not match"] {
        if broken == "the download fails" {
            drive.fail_on(Some("download"));
        } else {
            drive.fail_on(None);
            drive.corrupt(&remote.id, b"half");
        }
        for keep in [Keep::Local, Keep::Both] {
            let answer = pc.syncer(&drive).resolve(&a, "game.sav", keep, 5).await;
            assert!(matches!(answer, Err(SyncError::Request(_))), "{broken}");
        }
        assert!(kept(&pc).is_empty(), "{broken}");
        assert_eq!(pc.read("game.sav").unwrap(), b"pc-progress", "{broken}");
        assert_eq!(drive.at(&path).unwrap().md5, remote.md5, "{broken}");
        let out = pc.syncer(&drive).run(&a, Direction::Both).await;
        assert_eq!(out.unwrap().conflicts.len(), 1, "{broken}");
    }
}

#[tokio::test]
async fn a_quick_save_kept_over_drives_brings_drives_copy_here_for_the_backups() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let mut phone = Phone::new("phone");
    pc.save("slot1.state", b"base");
    let (a, b) = (pc.game(), phone.game());
    pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();
    assert!(!pc.syncer(&drive).unsent(&a).await.unwrap());
    phone.syncer(&drive).pull_before_launch(&b).await.unwrap();
    pc.save("slot1.state", b"pc-state");
    assert!(
        pc.syncer(&drive).unsent(&a).await.unwrap(),
        "not on Drive yet"
    );
    phone.save("slot1.state", b"phone-state");
    phone
        .syncer(&drive)
        .push_after_exit(&b, 5_000)
        .await
        .unwrap();

    assert!(pc
        .syncer(&drive)
        .resolve(&a, "slot1.state", Keep::Local, 5)
        .await
        .unwrap());
    assert_eq!(pc.read("slot1.state").unwrap(), b"pc-state");
    assert_eq!(
        pc.read("conflicts/5-phone/slot1.state").unwrap(),
        b"phone-state"
    );
}

/// Every version of every file, local or on Drive, is one of `allowed`.
fn assert_whole(bytes: Option<Vec<u8>>, allowed: &[&[u8]]) {
    let bytes = bytes.expect("the file is there");
    assert!(
        allowed.contains(&bytes.as_slice()),
        "a file that is neither version: {bytes:?}"
    );
}

#[tokio::test]
async fn a_pull_cut_off_at_any_call_leaves_whole_files_and_finishes_later() {
    let names = ["game.sav", "slot1.state", "slot2.state", "slot3.state"];
    for cut in 0..14 {
        let drive = FakeDrive::new();
        let mut pc = Phone::new("pc");
        let mut phone = Phone::new("phone");
        for n in names {
            pc.save(n, format!("old-{n}").as_bytes());
        }
        let (a, b) = (pc.game(), phone.game());
        pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();
        phone.syncer(&drive).pull_before_launch(&b).await.unwrap();
        for n in names {
            pc.save(n, format!("new-{n}").as_bytes());
        }
        pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();

        drive.offline_after(Some(cut));
        let result = phone.syncer(&drive).pull_before_launch(&b).await;
        for n in names {
            let (old, new) = (format!("old-{n}"), format!("new-{n}"));
            assert_whole(phone.read(n), &[old.as_bytes(), new.as_bytes()]);
            // The index says synced only what was.
            let entry = phone.index.get(&format!("gba/1a2b/{n}")).unwrap();
            assert_eq!(entry.md5, md5_hex(&phone.read(n).unwrap()), "cut {cut}");
        }
        if result.is_ok() {
            break;
        }
        assert!(matches!(result, Err(SyncError::Offline(_))));
        drive.offline_after(None);
        let out = phone.syncer(&drive).pull_before_launch(&b).await.unwrap();
        assert!(
            out.conflicts.is_empty(),
            "cut {cut}: an interruption is no conflict"
        );
        for n in names {
            assert_eq!(phone.read(n).unwrap(), format!("new-{n}").as_bytes());
        }
    }
}

#[tokio::test]
async fn a_push_cut_off_at_any_call_leaves_drive_whole_and_finishes_later() {
    let names = ["game.sav", "slot1.state", "melonDS DS/sd.bin"];
    for cut in 0..20 {
        let drive = FakeDrive::new();
        let mut pc = Phone::new("pc");
        for n in names {
            pc.save(n, format!("old-{n}").as_bytes());
        }
        let a = pc.game();
        pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();
        for n in names {
            pc.save(n, format!("new-{n}").as_bytes());
        }
        pc.save("slot9.state", b"brand new");

        drive.offline_after(Some(cut));
        let result = pc.syncer(&drive).push_after_exit(&a, 5_000).await;
        for n in names {
            let path: Vec<&str> = ["EmuDome", "Game Boy Advance", "My Game"]
                .into_iter()
                .chain(n.split('/'))
                .collect();
            let (old, new) = (format!("old-{n}"), format!("new-{n}"));
            assert_whole(
                drive_content(&drive, &path),
                &[old.as_bytes(), new.as_bytes()],
            );
            assert_eq!(
                pc.read(n).unwrap(),
                new.as_bytes(),
                "the local file is never touched"
            );
        }
        if result.is_ok() {
            break;
        }
        drive.offline_after(None);
        let out = pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();
        assert!(
            out.conflicts.is_empty(),
            "cut {cut}: an interruption is no conflict"
        );
        for n in names {
            let path: Vec<&str> = ["EmuDome", "Game Boy Advance", "My Game"]
                .into_iter()
                .chain(n.split('/'))
                .collect();
            assert_eq!(
                drive_content(&drive, &path).unwrap(),
                format!("new-{n}").as_bytes()
            );
        }
        let created = drive
            .tree()
            .into_iter()
            .filter(|(p, _)| p.ends_with("slot9.state"))
            .count();
        assert_eq!(created, 1, "cut {cut}: a file is never uploaded twice");
    }
}

#[tokio::test]
async fn a_full_drive_refuses_the_push_and_changes_nothing() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    pc.save("game.sav", b"12345");
    let a = pc.game();
    pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();
    drive.set_limit(Some(6));
    pc.save("game.sav", b"1234567890");
    let e = pc
        .syncer(&drive)
        .push_after_exit(&a, 5_000)
        .await
        .unwrap_err();
    assert!(
        matches!(e, SyncError::QuotaFull { needed: 10, .. }),
        "{e:?}"
    );
    assert_eq!(
        drive_content(
            &drive,
            &["EmuDome", "Game Boy Advance", "My Game", "game.sav"]
        )
        .unwrap(),
        b"12345"
    );
    assert_eq!(
        pc.index.get("gba/1a2b/game.sav").unwrap().md5,
        md5_hex(b"12345")
    );
}

#[tokio::test]
async fn a_file_changed_between_plan_and_transfer_waits_for_the_next_sync() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let mut phone = Phone::new("phone");
    pc.save("game.sav", b"v1");
    let (a, b) = (pc.game(), phone.game());
    pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();
    phone.syncer(&drive).pull_before_launch(&b).await.unwrap();
    pc.save("game.sav", b"v2");
    pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();

    // The phone plans a pull, then its own game writes the save before the transfer.
    let steps = phone.syncer(&drive).plan(&b).await.unwrap();
    assert_eq!(steps[0].decision, Decision::Pull);
    phone.save("game.sav", b"phone-wrote");
    assert!(phone
        .syncer(&drive)
        .pull(&b, &steps[0])
        .await
        .unwrap()
        .is_none());
    assert_eq!(phone.read("game.sav").unwrap(), b"phone-wrote");

    // The PC plans a push, then Drive's copy changes before the upload.
    pc.save("game.sav", b"v3");
    let steps = pc.syncer(&drive).plan(&a).await.unwrap();
    assert_eq!(steps[0].decision, Decision::Push);
    let id = drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "game.sav"])
        .unwrap()
        .id;
    drive.overwrite(&id, b"from-elsewhere");
    assert!(pc
        .syncer(&drive)
        .push(&a, &steps[0])
        .await
        .unwrap()
        .is_none());
    assert_eq!(drive.content(&id).unwrap(), b"from-elsewhere");
    // Next sync: both changed, so it asks.
    let out = pc.syncer(&drive).run(&a, Direction::Both).await.unwrap();
    assert_eq!(out.conflicts.len(), 1);
}

#[tokio::test]
async fn another_file_under_the_name_is_a_conflict_not_a_pull_over_what_was_synced() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let mut phone = Phone::new("phone");
    let (a, b) = (pc.game(), phone.game());
    pc.save("game.sav", b"pc");
    pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();
    // The listed file is no longer the one this PC made (another device's, made at once).
    let path = ["EmuDome", "Game Boy Advance", "My Game", "game.sav"];
    drive.remove(&drive.at(&path).unwrap().id);
    phone.save("game.sav", b"phone");
    phone
        .syncer(&drive)
        .push_after_exit(&b, 5_000)
        .await
        .unwrap();
    let steps = pc.syncer(&drive).plan(&a).await.unwrap();
    assert_eq!(steps[0].decision, Decision::Conflict);
}

#[tokio::test]
async fn deleted_on_one_side_comes_back_from_the_other() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    pc.save("game.sav", b"v1");
    pc.save("slot1.state", b"s1");
    let a = pc.game();
    pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();
    fs::remove_file(pc.dir.path("saves/gba/1a2b/slot1.state")).unwrap();
    let id = drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "game.sav"])
        .unwrap()
        .id;
    drive.remove(&id);
    let out = pc.syncer(&drive).run(&a, Direction::Both).await.unwrap();
    assert_eq!(out.pulled, vec!["gba/1a2b/slot1.state"]);
    assert_eq!(out.pushed, vec!["gba/1a2b/game.sav"]);
    assert_eq!(pc.read("slot1.state").unwrap(), b"s1");
    assert_eq!(
        drive_content(
            &drive,
            &["EmuDome", "Game Boy Advance", "My Game", "game.sav"]
        )
        .unwrap(),
        b"v1"
    );
}

#[tokio::test]
async fn the_in_use_marker_tells_the_other_device_and_goes_at_exit() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let mut phone = Phone::new("phone");
    let (a, b) = (pc.game(), phone.game());
    assert_eq!(
        phone.syncer(&drive).in_use(&b, 0).await.unwrap(),
        InUse::Free
    );
    pc.syncer(&drive).claim(&a, 1_000).await.unwrap();
    pc.syncer(&drive).claim(&a, 121_000).await.unwrap();
    assert_eq!(
        pc.syncer(&drive).in_use(&a, 121_000).await.unwrap(),
        InUse::Here
    );
    assert_eq!(
        phone.syncer(&drive).in_use(&b, 130_000).await.unwrap(),
        InUse::Elsewhere {
            name: "pc".into(),
            since: 1_000,
            beat: 121_000
        }
    );
    // The phone cannot take the PC's marker away; it can still play (it is only told).
    phone.syncer(&drive).release(&b).await.unwrap();
    assert!(matches!(
        phone.syncer(&drive).in_use(&b, 130_000).await.unwrap(),
        InUse::Elsewhere { .. }
    ));
    pc.save("game.sav", b"x");
    pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();
    assert_eq!(
        phone.syncer(&drive).in_use(&b, 130_000).await.unwrap(),
        InUse::Free
    );
}

#[tokio::test]
async fn a_push_while_the_game_runs_keeps_the_marker_and_the_push_after_exit_goes_on_from_it() {
    let drive = FakeDrive::new();
    let mut phone = Phone::new("phone");
    let mut pc = Phone::new("pc");
    let (a, b) = (phone.game(), pc.game());
    phone.syncer(&drive).claim(&a, 1_000).await.unwrap();
    phone.save("game.sav", b"flushed-1");
    phone.save("auto.state", b"auto-1");

    // The phone goes to the background: its flushed saves go up, the game is still open.
    let out = phone.syncer(&drive).push_while_running(&a).await.unwrap();
    assert_eq!(out.pushed.len(), 2);
    assert_eq!(
        drive_content(
            &drive,
            &["EmuDome", "Game Boy Advance", "My Game", "game.sav"]
        )
        .unwrap(),
        b"flushed-1"
    );
    assert!(matches!(
        pc.syncer(&drive).in_use(&b, 2_000).await.unwrap(),
        InUse::Elsewhere { .. }
    ));

    // Played on, then closed: the push after exit sends only what changed since, and the
    // marker goes.
    phone.save("game.sav", b"at-exit");
    let out = phone
        .syncer(&drive)
        .push_after_exit(&a, 5_000)
        .await
        .unwrap();
    assert_eq!(out.pushed, vec!["gba/1a2b/game.sav"]);
    assert!(out.conflicts.is_empty());
    assert_eq!(
        pc.syncer(&drive).in_use(&b, 3_000).await.unwrap(),
        InUse::Free
    );

    // The other device gets the newest of each file; nothing on the phone changed.
    pc.syncer(&drive).pull_before_launch(&b).await.unwrap();
    assert_eq!(pc.read("game.sav").unwrap(), b"at-exit");
    assert_eq!(pc.read("auto.state").unwrap(), b"auto-1");
    assert_eq!(phone.read("game.sav").unwrap(), b"at-exit");
    assert_eq!(phone.read("auto.state").unwrap(), b"auto-1");
}

#[tokio::test]
async fn a_push_while_the_game_runs_never_pulls_over_the_running_game() {
    let drive = FakeDrive::new();
    let mut phone = Phone::new("phone");
    let mut pc = Phone::new("pc");
    let (a, b) = (phone.game(), pc.game());
    pc.save("slot1.state", b"pc-state");
    pc.syncer(&drive).push_after_exit(&b, 5_000).await.unwrap();

    // Drive has a file the phone does not: a push while running leaves it for later.
    phone.save("game.sav", b"phone");
    let out = phone.syncer(&drive).push_while_running(&a).await.unwrap();
    assert_eq!(out.pushed, vec!["gba/1a2b/game.sav"]);
    assert_eq!(out.waiting, vec!["gba/1a2b/slot1.state"]);
    assert!(phone.read("slot1.state").is_none());
}

#[tokio::test]
async fn settings_sync_without_the_per_device_values() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    pc.dir.write("settings/global.json", b"{\"$schema\":1}");
    pc.dir.write("settings/console/gba.json", b"{}");
    pc.dir.write("settings/game/gba-1a2b.json", b"{}");
    pc.dir
        .write("local-settings/device.json", b"{\"per\":\"device\"}");
    let area = Area::settings(&pc.dir.path("settings"));
    let out = pc.syncer(&drive).run(&area, Direction::Push).await.unwrap();
    assert_eq!(
        out.pushed,
        vec![
            "settings/console/gba.json",
            "settings/game/gba-1a2b.json",
            "settings/global.json"
        ]
    );
    assert!(drive.tree().iter().all(|(p, _)| !p.contains("device.json")));
}

#[tokio::test]
async fn the_library_list_says_what_the_device_has_never_where() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let record: emudome_core::library::GameRecord = serde_json::from_value(serde_json::json!({
        "id": "gba:1a2b", "console": "gba", "title": "HEADER", "name": "My Game",
        "path": "D:/secret/roms/My Game.gba", "folder": "D:/secret/roms", "size": 1, "mtime": 1,
        "available": true, "listed": true, "playTimeSecs": 61, "lastPlayed": 9, "addedAt": 1,
        "cover": "generated", "userCover": null, "coverRev": 0, "hasIcon": false,
        "favourite": false, "hidden": false, "code": null, "version": null
    }))
    .unwrap();
    let bytes = library_snapshot(&pc.device, [&record], 42);
    let text = String::from_utf8(bytes.clone()).unwrap();
    assert!(!text.contains("secret") && !text.contains(".gba"), "{text}");
    let json: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(
        json["games"][0],
        serde_json::json!({ "id": "gba:1a2b", "title": "My Game", "playTimeSecs": 61, "lastPlayed": 9 })
    );
    let folder = vec!["library".to_owned()];
    let name = format!("{}.json", pc.device.id);
    let first = pc
        .syncer(&drive)
        .publish(&folder, &name, bytes.clone())
        .await
        .unwrap();
    let again = pc
        .syncer(&drive)
        .publish(&folder, &name, b"{}".to_vec())
        .await
        .unwrap();
    assert_eq!(first.id, again.id, "the device's own file, replaced");
    assert_eq!(drive.content(&first.id).unwrap(), b"{}");
    assert_eq!(
        drive
            .list(&drive.at(&["EmuDome", "library"]).unwrap().id)
            .await
            .unwrap()
            .len(),
        1
    );
}

// ---- The marker after the close (#195) ----

#[tokio::test]
async fn the_marker_says_closing_while_the_push_runs_and_goes_when_it_went_through() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let mut phone = Phone::new("phone");
    let (a, b) = (pc.game(), phone.game());
    pc.syncer(&drive).claim(&a, 1_000).await.unwrap();
    // As the push starts: closing, since the close, nothing measured yet.
    pc.syncer(&drive)
        .mark_closed(&a, 4_000, true)
        .await
        .unwrap();
    assert_eq!(
        phone.syncer(&drive).in_use(&b, 5_000).await.unwrap(),
        InUse::Closing {
            name: "pc".into(),
            done: 0,
            total: 0,
            beat: 4_000
        }
    );
    // The push itself writes it (before its files), then takes it off once they went up.
    pc.save("game.sav", b"x");
    let writes = drive.calls_of("set_properties");
    let out = pc.syncer(&drive).push_after_exit(&a, 4_000).await.unwrap();
    assert_eq!(out.pushed, vec!["gba/1a2b/game.sav"]);
    assert_eq!(
        drive.calls_of("set_properties") - writes,
        2,
        "closing, then cleared"
    );
    assert_eq!(
        phone.syncer(&drive).in_use(&b, 5_000).await.unwrap(),
        InUse::Free
    );
    assert_eq!(
        drive_content(
            &drive,
            &["EmuDome", "Game Boy Advance", "My Game", "game.sav"]
        )
        .unwrap(),
        b"x"
    );
}

#[tokio::test]
async fn a_push_that_fails_leaves_the_marker_saying_not_uploaded_until_one_goes_through() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let mut phone = Phone::new("phone");
    let (a, b) = (pc.game(), phone.game());
    pc.syncer(&drive).claim(&a, 1_000).await.unwrap();
    pc.save("game.sav", b"played");
    drive.set_limit(Some(1));
    let e = pc
        .syncer(&drive)
        .push_after_exit(&a, 4_000)
        .await
        .unwrap_err();
    assert!(matches!(e, SyncError::QuotaFull { .. }), "{e:?}");
    // Whatever the time: Drive's saves stay older until this device pushes.
    for now in [5_000, 10_000_000] {
        assert_eq!(
            phone.syncer(&drive).in_use(&b, now).await.unwrap(),
            InUse::NotUploaded {
                name: "pc".into(),
                closed: 4_000
            }
        );
    }
    assert_eq!(pc.read("game.sav").unwrap(), b"played", "nothing lost here");
    // A later push (at start, «Riprova») keeps the time of the close while it runs, then clears.
    drive.set_limit(None);
    pc.syncer(&drive).push_after_exit(&a, 9_000).await.unwrap();
    assert_eq!(
        phone.syncer(&drive).in_use(&b, 10_000).await.unwrap(),
        InUse::Free
    );
}

#[tokio::test]
async fn a_push_left_for_later_marks_not_uploaded_and_a_sync_clears_it() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let mut phone = Phone::new("phone");
    let (a, b) = (pc.game(), phone.game());
    pc.syncer(&drive).claim(&a, 1_000).await.unwrap();
    pc.syncer(&drive)
        .mark_not_uploaded(&a, 3_000)
        .await
        .unwrap();
    assert_eq!(
        phone.syncer(&drive).in_use(&b, 4_000).await.unwrap(),
        InUse::NotUploaded {
            name: "pc".into(),
            closed: 3_000
        }
    );
    // Played again here: the marker is open again, a new session.
    pc.syncer(&drive).claim(&a, 6_000).await.unwrap();
    assert_eq!(
        phone.syncer(&drive).in_use(&b, 7_000).await.unwrap(),
        InUse::Elsewhere {
            name: "pc".into(),
            since: 6_000,
            beat: 6_000
        }
    );
    pc.syncer(&drive).release(&a).await.unwrap();
    assert_eq!(
        phone.syncer(&drive).in_use(&b, 7_000).await.unwrap(),
        InUse::Free
    );
}

#[tokio::test]
async fn another_devices_marker_is_never_touched_after_the_close() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let mut phone = Phone::new("phone");
    let (a, b) = (pc.game(), phone.game());
    pc.save("game.sav", b"pc");
    pc.syncer(&drive).push_after_exit(&a, 1_000).await.unwrap();
    // The phone plays it (anyway) while the PC closes its own session.
    phone.syncer(&drive).claim(&b, 2_000).await.unwrap();
    pc.save("game.sav", b"pc-2");
    pc.syncer(&drive).push_after_exit(&a, 3_000).await.unwrap();
    pc.syncer(&drive)
        .mark_not_uploaded(&a, 3_000)
        .await
        .unwrap();
    assert!(pc
        .syncer(&drive)
        .mark_closed(&a, 3_000, true)
        .await
        .unwrap()
        .is_none());
    drive.set_limit(Some(1));
    pc.save("game.sav", b"pc-3");
    assert!(pc.syncer(&drive).push_after_exit(&a, 4_000).await.is_err());
    assert_eq!(
        pc.syncer(&drive).in_use(&a, 5_000).await.unwrap(),
        InUse::Elsewhere {
            name: "phone".into(),
            since: 2_000,
            beat: 2_000
        }
    );
    assert_eq!(
        phone.syncer(&drive).in_use(&b, 5_000).await.unwrap(),
        InUse::Here
    );
}

#[tokio::test]
async fn a_marker_of_an_old_id_with_this_devices_name_stays_until_the_game_is_played() {
    // #407: the same phone with its data cleared (a new sync index, so a new device id) is
    // another device for the marker. Its pushes leave the old id's «not uploaded» marker alone
    // (it may be another device with the same name); playing the game replaces it.
    let drive = FakeDrive::new();
    let mut old = Phone::new("a71");
    let mut new = Phone::new("a71");
    new.device.id = "id-a71-after-clear".into();
    let (a, b) = (old.game(), new.game());
    old.syncer(&drive).claim(&a, 1_000).await.unwrap();
    old.save("game.sav", b"old");
    drive.set_limit(Some(1));
    assert!(old.syncer(&drive).push_after_exit(&a, 2_000).await.is_err());
    drive.set_limit(None);
    let told = InUse::NotUploaded {
        name: "a71".into(),
        closed: 2_000,
    };
    new.save("game.sav", b"new");
    new.syncer(&drive).push_after_exit(&b, 3_000).await.unwrap();
    assert_eq!(new.syncer(&drive).in_use(&b, 4_000).await.unwrap(), told);
    new.syncer(&drive).run(&b, Direction::Both).await.unwrap();
    assert_eq!(new.syncer(&drive).in_use(&b, 5_000).await.unwrap(), told);
    // «Gioca comunque»: its claim takes the marker over, its push after exit takes it off.
    new.syncer(&drive).claim(&b, 6_000).await.unwrap();
    new.save("game.sav", b"new-2");
    new.syncer(&drive).push_after_exit(&b, 7_000).await.unwrap();
    assert_eq!(
        old.syncer(&drive).in_use(&a, 8_000).await.unwrap(),
        InUse::Free
    );
    assert_eq!(old.read("game.sav").unwrap(), b"old", "nothing lost there");
}

#[tokio::test]
async fn a_push_with_nothing_to_send_writes_no_closing_marker() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let a = pc.game();
    pc.save("game.sav", b"x");
    pc.syncer(&drive).push_after_exit(&a, 1_000).await.unwrap();
    let writes = drive.calls_of("set_properties");
    pc.syncer(&drive).push_after_exit(&a, 2_000).await.unwrap();
    assert_eq!(drive.calls_of("set_properties"), writes);
}

#[tokio::test]
async fn saves_already_equal_on_both_sides_are_never_downloaded_again() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    pc.save("game.sav", b"same");
    pc.save("slot1.state", b"state");
    let a = pc.game();
    pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();

    // Synced before: the index knows the content.
    let out = pc.syncer(&drive).pull_before_launch(&a).await.unwrap();
    assert!(out.pulled.is_empty(), "{:?}", out.pulled);
    assert_eq!(drive.calls_of("download"), 0);

    // Never synced on this device (a new index), the same bytes already here: still nothing.
    let mut phone = Phone::new("phone");
    phone.save("game.sav", b"same");
    phone.save("slot1.state", b"state");
    let b = phone.game();
    let out = phone.syncer(&drive).pull_before_launch(&b).await.unwrap();
    assert!(out.pulled.is_empty(), "{:?}", out.pulled);
    assert!(out.conflicts.is_empty());
    assert_eq!(drive.calls_of("download"), 0);
    assert_eq!(
        phone.index.get("gba/1a2b/game.sav").unwrap().md5,
        md5_hex(b"same"),
        "recorded as synced"
    );
}

#[tokio::test]
async fn a_run_tells_its_total_before_the_first_file_moves() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    pc.save("game.sav", b"12345");
    pc.save("slot1.state", b"123");
    let a = pc.game();
    pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();

    let mut phone = Phone::new("phone");
    let b = phone.game();
    let told = std::sync::Mutex::new(Vec::new());
    let progress = |done: u64, total: u64| told.lock().unwrap().push((done, total));
    phone
        .syncer(&drive)
        .with_progress(&progress)
        .pull_before_launch(&b)
        .await
        .unwrap();
    let told = told.into_inner().unwrap();
    assert_eq!(told.first(), Some(&(0, 8)), "{told:?}");
    assert_eq!(told.last(), Some(&(8, 8)), "{told:?}");

    // Nothing to move: nothing told, the total stays unknown.
    let told = std::sync::Mutex::new(Vec::new());
    let progress = |done: u64, total: u64| told.lock().unwrap().push((done, total));
    phone
        .syncer(&drive)
        .with_progress(&progress)
        .pull_before_launch(&b)
        .await
        .unwrap();
    assert!(told.into_inner().unwrap().is_empty());
}

#[tokio::test]
async fn a_transfer_is_logged_by_its_logical_path_and_size_never_a_local_one() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let mut phone = Phone::new("phone");
    pc.save("game.sav", b"12345");
    let (a, b) = (pc.game(), phone.game());

    let steps = pc.syncer(&drive).plan(&a).await.unwrap();
    let pushed = pc
        .syncer(&drive)
        .push(&a, &steps[0])
        .await
        .unwrap()
        .expect("the push went through");
    assert_eq!(pushed.path, "gba/1a2b/game.sav");
    assert_eq!(pushed.bytes, 5);
    assert_eq!(pushed.mode, "multipart");
    let line = pushed.line();
    assert!(
        line.starts_with("cloud: Push gba/1a2b/game.sav: 5 bytes in "),
        "{line}"
    );
    assert!(line.ends_with(" KiB/s, multipart)"), "{line}");
    assert!(!line.contains("sync-pc") && !line.contains('\\'), "{line}");

    let steps = phone.syncer(&drive).plan(&b).await.unwrap();
    let pulled = phone
        .syncer(&drive)
        .pull(&b, &steps[0])
        .await
        .unwrap()
        .expect("the pull went through");
    assert_eq!(pulled.path, "gba/1a2b/game.sav");
    assert_eq!(pulled.bytes, 5);
    assert_eq!(pulled.line().split(' ').nth(1), Some("Pull"));
    assert!(
        pulled.line().ends_with(" KiB/s, download)"),
        "{}",
        pulled.line()
    );
}

#[test]
fn a_transfer_line_gives_kib_per_second_and_an_upload_above_the_multipart_limit_is_resumable() {
    let t = super::Transfer {
        direction: "Push",
        path: "nds/abc/auto.state".into(),
        bytes: 100 * 1024,
        ms: 1_000,
        mode: "resumable",
    };
    assert_eq!(
        t.line(),
        "cloud: Push nds/abc/auto.state: 102400 bytes in 1000 ms (100 KiB/s, resumable)"
    );
    // A zero-millisecond transfer does not divide by zero.
    let instant = super::Transfer { ms: 0, ..t };
    assert!(
        instant.line().contains("(100000 KiB/s, resumable)"),
        "{}",
        instant.line()
    );
    assert_eq!(
        super::upload_mode(crate::drive::rest::MULTIPART_MAX),
        "multipart"
    );
    assert_eq!(
        super::upload_mode(crate::drive::rest::MULTIPART_MAX + 1),
        "resumable"
    );
}

fn small_files() -> [&'static str; 7] {
    [
        "game.sav",
        "slot1.state",
        "slot2.state",
        "slot3.state",
        "auto.state",
        "melonDS DS/sd.bin",
        "slot1.png",
    ]
}

fn drive_path(n: &str) -> Vec<&str> {
    ["EmuDome", "Game Boy Advance", "My Game"]
        .into_iter()
        .chain(n.split('/'))
        .collect()
}

#[tokio::test]
async fn the_small_files_of_a_push_go_up_together_and_the_index_matches_drive() {
    let drive = FakeDrive::new();
    drive.set_upload_delay(Some(std::time::Duration::from_millis(40)));
    let mut pc = Phone::new("pc");
    for n in small_files() {
        pc.save(n, format!("first-{n}").as_bytes());
    }
    let a = pc.game();
    let told = parking_lot::Mutex::new(Vec::new());
    let progress = |done: u64, total: u64| told.lock().push((done, total));
    let out = Syncer::new(&drive, &pc.index, pc.device.clone())
        .with_progress(&progress)
        .push_after_exit(&a, 5_000)
        .await
        .unwrap();
    assert_eq!(out.pushed.len(), small_files().len());
    assert!(out.waiting.is_empty() && out.conflicts.is_empty());
    assert!(
        drive.peak_uploads() > 1 && drive.peak_uploads() <= super::PUSH_PARALLEL,
        "{} uploads at once",
        drive.peak_uploads()
    );
    assert_eq!(drive.calls_of("create"), small_files().len());
    for n in small_files() {
        assert_eq!(
            drive_content(&drive, &drive_path(n)).unwrap(),
            format!("first-{n}").as_bytes()
        );
        let entry = pc.index.get(&format!("gba/1a2b/{n}")).unwrap();
        assert_eq!(entry.md5, md5_hex(format!("first-{n}").as_bytes()));
        assert_eq!(entry.id, drive.at(&drive_path(n)).unwrap().id);
    }
    // The progress reached the total, and never went back.
    {
        let told = told.lock();
        let total = told.last().unwrap().1;
        assert_eq!(told.last().unwrap().0, total);
        assert!(told.windows(2).all(|w| w[0].0 <= w[1].0));
    }

    // Changed again: the same files go up as updates, in parallel too.
    for n in small_files() {
        pc.save(n, format!("second-{n}").as_bytes());
    }
    let out = pc.syncer(&drive).push_after_exit(&a, 6_000).await.unwrap();
    assert_eq!(out.pushed.len(), small_files().len());
    assert_eq!(drive.calls_of("update"), small_files().len());
    for n in small_files() {
        assert_eq!(
            pc.index.get(&format!("gba/1a2b/{n}")).unwrap().md5,
            md5_hex(format!("second-{n}").as_bytes())
        );
    }
}

#[tokio::test]
async fn a_small_file_that_fails_fails_the_push_and_the_others_are_remembered_only_if_they_went_up()
{
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    for n in small_files() {
        pc.save(n, format!("first-{n}").as_bytes());
    }
    let a = pc.game();
    pc.syncer(&drive).push_after_exit(&a, 5_000).await.unwrap();
    let used: u64 = small_files()
        .iter()
        .map(|n| format!("first-{n}").len() as u64)
        .sum();
    // The same size everywhere but one file, which grows past what Drive has room for.
    drive.set_limit(Some(used + 5));
    for n in small_files() {
        let new = if n == "slot2.state" {
            "x".repeat(200)
        } else {
            format!("secnd-{n}")
        };
        pc.save(n, new.as_bytes());
    }
    drive.set_upload_delay(Some(std::time::Duration::from_millis(20)));
    let e = pc
        .syncer(&drive)
        .push_after_exit(&a, 6_000)
        .await
        .unwrap_err();
    assert!(matches!(e, SyncError::QuotaFull { .. }), "{e:?}");
    // Every file: the index says what Drive holds, never more.
    for n in small_files() {
        let on_drive = drive_content(&drive, &drive_path(n)).unwrap();
        let entry = pc.index.get(&format!("gba/1a2b/{n}")).unwrap();
        assert_eq!(
            entry.md5,
            md5_hex(&on_drive),
            "{n}: the index says what Drive has"
        );
    }
    let failed = drive_content(&drive, &drive_path("slot2.state")).unwrap();
    assert_eq!(
        failed, b"first-slot2.state",
        "the file that failed is untouched"
    );
    assert_eq!(
        pc.read("slot2.state").unwrap().len(),
        200,
        "the local file is never touched"
    );
    // Room again: the next push finishes the job, and nothing is a conflict.
    drive.set_limit(None);
    drive.set_upload_delay(None);
    let out = pc.syncer(&drive).push_after_exit(&a, 7_000).await.unwrap();
    assert!(out.conflicts.is_empty() && out.waiting.is_empty());
    for n in small_files() {
        let local = pc.read(n).unwrap();
        assert_eq!(drive_content(&drive, &drive_path(n)).unwrap(), local);
        assert_eq!(
            pc.index.get(&format!("gba/1a2b/{n}")).unwrap().md5,
            md5_hex(&local)
        );
    }
}

#[tokio::test]
async fn a_big_save_moves_the_push_progress_piece_by_piece() {
    // #237: a DS quick save of 19 MB after «Salva e chiudi» held the bar at «0 byte di 19 MB»
    // for its whole trip: the push told its bytes only once a file had gone up. A file above
    // the multipart limit goes up a piece at a time, and the progress follows each piece.
    use crate::drive::rest::{MULTIPART_MAX, PIECE};
    let drive = FakeDrive::new();
    let pc = Phone::new("pc");
    let big: Vec<u8> = (0..MULTIPART_MAX + PIECE + 1000)
        .map(|i| (i % 251) as u8)
        .collect();
    pc.save("game.sav", &[7u8; 512]);
    pc.save("auto.state", &big);
    let a = pc.game();
    let told = parking_lot::Mutex::new(Vec::new());
    let progress = |done: u64, total: u64| told.lock().push((done, total));
    let out = Syncer::new(&drive, &pc.index, pc.device.clone())
        .with_progress(&progress)
        .push_after_exit(&a, 5_000)
        .await
        .unwrap();
    assert_eq!(out.pushed, vec!["gba/1a2b/auto.state", "gba/1a2b/game.sav"]);
    let total = big.len() as u64 + 512;
    let told = told.into_inner();
    assert_eq!(told.first(), Some(&(0, total)), "{told:?}");
    assert_eq!(told.last(), Some(&(total, total)), "{told:?}");
    assert!(told.iter().all(|t| t.1 == total), "{told:?}");
    assert!(
        told.windows(2).all(|w| w[0].0 <= w[1].0),
        "never back: {told:?}"
    );
    // The pieces go through a `watch`, which keeps the newest value only: on a busy machine two
    // pieces can be told as one step (#477), so the test asks for a step inside the big file,
    // not for every piece.
    assert!(
        told.iter().any(|t| t.0 > 0 && t.0 < big.len() as u64),
        "moves inside the big file: {told:?}"
    );
    // The data: Drive holds every byte, the index says what Drive holds.
    assert_eq!(
        drive_content(&drive, &drive_path("auto.state")).unwrap(),
        big
    );
    assert_eq!(
        pc.index.get("gba/1a2b/auto.state").unwrap().md5,
        md5_hex(&big)
    );
    assert_eq!(pc.read("auto.state").unwrap(), big, "nothing changed here");
}

#[tokio::test]
async fn a_cancelled_push_starts_no_small_file() {
    let drive = FakeDrive::new();
    let pc = Phone::new("pc");
    for n in small_files() {
        pc.save(n, format!("first-{n}").as_bytes());
    }
    let a = pc.game();
    let stop = std::sync::atomic::AtomicBool::new(true);
    let out = Syncer::new(&drive, &pc.index, pc.device.clone())
        .with_cancel(&stop)
        .run(&a, Direction::Push)
        .await
        .unwrap();
    assert!(out.pushed.is_empty());
    assert_eq!(out.waiting.len(), small_files().len());
    assert_eq!(drive.calls_of("create"), 0);
}

// ---- A core's device caches stay on the device (Azahar's shaders) ----

const AZAHAR_GAME: &str = "3ds:0004000000aaaa00";
const SHADER: &str = "Azahar/shaders/vulkan/_fs.vkch";
const PIPELINE: &str = "Azahar/shaders/pipeline/a.bin";
const NAND_SAVE: &str = "Azahar/nand/data/00000000000000000000000000000000/extdata/a.dat";

impl Phone {
    fn azahar_game(&self) -> Area {
        let key = GameKey::parse(AZAHAR_GAME).unwrap();
        Area::game(&self.dir.path("saves"), &key, Properties::new()).with_title(Some("Fun 3DS"))
    }

    fn save_3ds(&self, rel: &str, bytes: &[u8]) {
        self.dir
            .write(&format!("saves/3ds/0004000000aaaa00/{rel}"), bytes);
    }

    fn read_3ds(&self, rel: &str) -> Option<Vec<u8>> {
        fs::read(self.dir.path(&format!("saves/3ds/0004000000aaaa00/{rel}"))).ok()
    }
}

fn azahar_drive_path(rel: &str) -> Vec<&str> {
    let mut path = vec!["EmuDome", "Nintendo 3DS", "Fun 3DS"];
    path.extend(rel.split('/'));
    path
}

#[tokio::test]
async fn an_azahar_game_never_pushes_its_shader_cache() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    pc.save_3ds(SHADER, b"gpu-specific");
    pc.save_3ds(PIPELINE, b"pipeline");
    pc.save_3ds(NAND_SAVE, b"real save");
    let area = pc.azahar_game();
    let out = pc
        .syncer(&drive)
        .push_after_exit(&area, 5_000)
        .await
        .unwrap();
    assert_eq!(
        out.pushed,
        vec![format!("3ds/0004000000aaaa00/{NAND_SAVE}")]
    );
    assert!(drive.at(&azahar_drive_path(SHADER)).is_none());
    assert!(drive.at(&azahar_drive_path(PIPELINE)).is_none());
    assert!(drive.at(&azahar_drive_path(NAND_SAVE)).is_some());
    assert!(pc
        .index
        .get(&format!("3ds/0004000000aaaa00/{SHADER}"))
        .is_none());
    // The cache is still here, and the next plan has nothing about it.
    assert_eq!(pc.read_3ds(SHADER).unwrap(), b"gpu-specific");
    let steps = pc.syncer(&drive).plan(&area).await.unwrap();
    assert!(steps.iter().all(|s| !s.rel.starts_with("Azahar/shaders")));
}

#[tokio::test]
async fn shader_files_already_on_drive_are_trashed_not_pulled_and_a_deleted_cache_stays_deleted() {
    let drive = FakeDrive::new();
    // An older build put the cache on Drive, and this device synced it once.
    let mut old = Phone::new("old");
    old.save_3ds(SHADER, b"from-another-gpu");
    old.save_3ds(NAND_SAVE, b"real save");
    let mut older_area = old.azahar_game();
    older_area.core = None;
    old.syncer(&drive)
        .push_after_exit(&older_area, 5_000)
        .await
        .unwrap();
    let on_drive = drive.at(&azahar_drive_path(SHADER)).unwrap();

    let mut phone = Phone::new("phone");
    let area = phone.azahar_game();
    // The index remembers the cache from that older sync; the file was then deleted here.
    phone
        .index
        .set(
            &format!("3ds/0004000000aaaa00/{SHADER}"),
            crate::index::Entry {
                id: on_drive.id.clone(),
                md5: md5_hex(b"from-another-gpu"),
                modified: on_drive.modified,
                size: 16,
            },
        )
        .unwrap();
    let out = phone
        .syncer(&drive)
        .pull_before_launch(&area)
        .await
        .unwrap();
    assert_eq!(
        out.pulled,
        vec![format!("3ds/0004000000aaaa00/{NAND_SAVE}")]
    );
    assert_eq!(phone.read_3ds(SHADER), None, "not pulled");
    assert_eq!(phone.read_3ds(NAND_SAVE).unwrap(), b"real save");

    // The core writes a cache of its own; a push and a pull leave both copies as they are.
    phone.save_3ds(SHADER, b"this-gpu");
    let out = phone
        .syncer(&drive)
        .run(&area, Direction::Both)
        .await
        .unwrap();
    assert!(out.pushed.is_empty() && out.pulled.is_empty(), "{out:?}");
    assert_eq!(phone.read_3ds(SHADER).unwrap(), b"this-gpu");
    fs::remove_file(
        phone
            .dir
            .path(&format!("saves/3ds/0004000000aaaa00/{SHADER}")),
    )
    .unwrap();
    let out = phone
        .syncer(&drive)
        .run(&area, Direction::Both)
        .await
        .unwrap();
    assert!(out.pushed.is_empty() && out.pulled.is_empty(), "{out:?}");
    assert_eq!(
        phone.read_3ds(SHADER),
        None,
        "a deleted cache does not come back"
    );

    // Drive's old copy went to the trash (its folder, once, at the first plan), and the
    // index forgot it; nothing is pulled from it and nothing was deleted for good.
    assert!(drive.at(&azahar_drive_path(SHADER)).is_none());
    assert_eq!(
        drive
            .trashed()
            .iter()
            .map(|f| f.name.as_str())
            .collect::<Vec<_>>(),
        vec!["shaders"]
    );
    assert_eq!(drive.calls_of("trash"), 1);
    assert!(phone
        .index
        .get(&format!("3ds/0004000000aaaa00/{SHADER}"))
        .is_none());
    assert_eq!(on_drive.name, "_fs.vkch");
}

/// An older build's game folder on Drive, as it pushed it: the cache, the saves beside it.
async fn old_build_pushes(drive: &FakeDrive) -> Phone {
    let mut old = Phone::new("old");
    old.save_3ds(SHADER, b"gpu-1");
    old.save_3ds(PIPELINE, b"pipeline");
    old.save_3ds(NAND_SAVE, b"nand save");
    old.save_3ds("Azahar/sdmc/Nintendo 3DS/a.dat", b"sdmc save");
    old.save_3ds("Azahar/sysdata/00000001.sav", b"sysdata");
    old.save_3ds("game.sav", b"plain save");
    let mut area = old.azahar_game();
    area.core = None;
    old.syncer(drive)
        .push_after_exit(&area, 5_000)
        .await
        .unwrap();
    old
}

const KEPT_ON_DRIVE: [&str; 5] = [
    NAND_SAVE,
    "Azahar/sdmc/Nintendo 3DS/a.dat",
    "Azahar/sysdata/00000001.sav",
    "game.sav",
    "Azahar/nand",
];

#[tokio::test]
async fn the_cleanup_trashes_only_the_cache_and_is_idempotent() {
    let drive = FakeDrive::new();
    let _old = old_build_pushes(&drive).await;
    assert!(drive.at(&azahar_drive_path(SHADER)).is_some());
    assert!(drive.at(&azahar_drive_path(PIPELINE)).is_some());
    // A device that has this game: the cache is not its own, the saves are.
    let mut phone = Phone::new("phone");
    phone.save_3ds(NAND_SAVE, b"nand save");
    let area = phone.azahar_game();
    let key = "3ds/0004000000aaaa00";
    // The index holds the cache paths (an older build's sync) and the saves.
    for rel in [SHADER, PIPELINE, NAND_SAVE] {
        let on_drive = drive.at(&azahar_drive_path(rel)).unwrap();
        phone
            .index
            .set(
                &format!("{key}/{rel}"),
                crate::index::Entry {
                    id: on_drive.id,
                    md5: "x".into(),
                    modified: 1,
                    size: 1,
                },
            )
            .unwrap();
    }
    phone
        .syncer(&drive)
        .run(&area, Direction::Both)
        .await
        .unwrap();

    // Only the cache folder went to the trash, once.
    let trashed: Vec<String> = drive.trashed().into_iter().map(|f| f.name).collect();
    assert_eq!(trashed, vec!["shaders"]);
    assert!(drive.at(&azahar_drive_path("Azahar/shaders")).is_none());
    for rel in KEPT_ON_DRIVE {
        assert!(
            drive.at(&azahar_drive_path(rel)).is_some(),
            "{rel} stays on Drive"
        );
    }
    assert_eq!(
        drive_content(&drive, &azahar_drive_path(NAND_SAVE)).unwrap(),
        b"nand save"
    );
    // The saves still sync both ways: the others came down, nothing of the cache did.
    assert_eq!(phone.read_3ds("game.sav").unwrap(), b"plain save");
    assert_eq!(
        phone.read_3ds("Azahar/sysdata/00000001.sav").unwrap(),
        b"sysdata"
    );
    assert_eq!(phone.read_3ds(SHADER), None);
    // The index lost the cache's entries and kept the saves'.
    assert!(phone
        .index
        .under(&format!("{key}/Azahar/shaders"))
        .is_empty());
    assert!(phone.index.get(&format!("{key}/{NAND_SAVE}")).is_some());
    assert!(phone.index.get(&format!("{key}/game.sav")).is_some());

    // A second run (this device and another) trashes nothing more.
    let calls = drive.calls_of("trash");
    phone
        .syncer(&drive)
        .run(&area, Direction::Both)
        .await
        .unwrap();
    let mut other = Phone::new("other");
    let other_area = other.azahar_game();
    other
        .syncer(&drive)
        .run(&other_area, Direction::Both)
        .await
        .unwrap();
    assert_eq!(drive.calls_of("trash"), calls);
    assert_eq!(drive.trashed().len(), 1);
}

#[tokio::test]
async fn a_cache_that_cannot_be_trashed_does_not_fail_the_sync_and_is_tried_again() {
    let drive = FakeDrive::new();
    let _old = old_build_pushes(&drive).await;
    let mut phone = Phone::new("phone");
    phone.save_3ds(NAND_SAVE, b"changed here");
    let area = phone.azahar_game();
    let key = "3ds/0004000000aaaa00";
    let on_drive = drive.at(&azahar_drive_path(SHADER)).unwrap();
    phone
        .index
        .set(
            &format!("{key}/{SHADER}"),
            crate::index::Entry {
                id: on_drive.id,
                md5: "x".into(),
                modified: 1,
                size: 1,
            },
        )
        .unwrap();
    drive.fail_on(Some("trash"));
    let out = phone
        .syncer(&drive)
        .run(&area, Direction::Both)
        .await
        .expect("a failed trash does not fail the sync");
    assert!(drive.trashed().is_empty());
    assert!(
        drive.at(&azahar_drive_path(SHADER)).is_some(),
        "still on Drive"
    );
    assert!(drive.calls_of("trash") >= 1);
    // The rest of the sync went through (a pull of the others' files).
    assert!(
        out.pulled.iter().any(|p| p.ends_with("game.sav")),
        "{out:?}"
    );
    assert_eq!(phone.read_3ds("game.sav").unwrap(), b"plain save");
    // The index entry is dropped anyway: nothing reads it.
    assert!(phone.index.get(&format!("{key}/{SHADER}")).is_none());

    // Drive answers again: the next sync trashes it.
    drive.fail_on(None);
    phone
        .syncer(&drive)
        .run(&area, Direction::Both)
        .await
        .unwrap();
    assert!(drive.at(&azahar_drive_path(SHADER)).is_none());
    assert_eq!(drive.trashed().len(), 1);
}

#[tokio::test]
async fn a_gba_games_azahar_shaders_folder_is_never_trashed() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    pc.save(SHADER, b"x");
    pc.save("game.sav", b"sav");
    let area = pc.game();
    pc.syncer(&drive)
        .push_after_exit(&area, 5_000)
        .await
        .unwrap();
    let mut other = Phone::new("other");
    let other_area = other.game();
    other
        .syncer(&drive)
        .run(&other_area, Direction::Both)
        .await
        .unwrap();
    pc.syncer(&drive).run(&area, Direction::Both).await.unwrap();
    assert_eq!(drive.calls_of("trash"), 0);
    assert!(drive.trashed().is_empty());
    assert_eq!(other.read(SHADER).unwrap(), b"x");
}

#[tokio::test]
async fn the_other_cores_keep_every_folder_in_sync() {
    // Only a core that lists a cache folder leaves it out: a GBA game's `Azahar/shaders/` is
    // an ordinary folder.
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    pc.save(SHADER, b"x");
    let area = pc.game();
    let out = pc
        .syncer(&drive)
        .push_after_exit(&area, 5_000)
        .await
        .unwrap();
    assert_eq!(out.pushed, vec![format!("gba/1a2b/{SHADER}")]);
}

// ---- A local file that is gone between the plan and the push is skipped ----

/// The path of a game save of the gba test game.
fn saved_path(pc: &Phone, rel: &str) -> std::path::PathBuf {
    pc.dir.path(&format!("saves/gba/1a2b/{rel}"))
}

#[tokio::test]
async fn small_files_gone_since_the_plan_are_skipped_and_the_others_go_up() {
    // Several small files go up together; one sequentially (a single small file).
    for names in [
        vec!["game.sav", "slot1.state", "slot2.state"],
        vec!["game.sav"],
    ] {
        let drive = FakeDrive::new();
        let mut pc = Phone::new("pc");
        for n in &names {
            pc.save(n, format!("v-{n}").as_bytes());
        }
        pc.save("cache.bin", b"core cache");
        let area = pc.game();
        let gone = saved_path(&pc, "cache.bin");
        let mut syncer = pc.syncer(&drive);
        let steps = syncer.plan(&area).await.unwrap();
        fs::remove_file(gone).unwrap();
        let out = syncer
            .carry_out(&area, Direction::Push, steps)
            .await
            .unwrap();
        let mut expected: Vec<String> = names.iter().map(|n| format!("gba/1a2b/{n}")).collect();
        expected.sort();
        assert_eq!(out.pushed, expected);
        assert!(drive
            .at(&["EmuDome", "Game Boy Advance", "My Game", "cache.bin"])
            .is_none());
        for n in &names {
            assert_eq!(
                pc.index.get(&format!("gba/1a2b/{n}")).unwrap().md5,
                md5_hex(format!("v-{n}").as_bytes())
            );
        }
        assert!(pc.index.get("gba/1a2b/cache.bin").is_none());
        // The next plan has no step for the file that went.
        let steps = pc.syncer(&drive).plan(&area).await.unwrap();
        assert!(steps.iter().all(|s| s.rel != "cache.bin"));
    }
}

#[tokio::test]
async fn a_big_file_gone_since_the_plan_is_skipped_too() {
    use crate::drive::rest::MULTIPART_MAX;
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    pc.save("game.sav", b"sav");
    let big = vec![9u8; (MULTIPART_MAX + 10) as usize];
    pc.save("auto.state", &big);
    let area = pc.game();
    let gone = saved_path(&pc, "auto.state");
    let mut syncer = pc.syncer(&drive);
    let steps = syncer.plan(&area).await.unwrap();
    fs::remove_file(gone).unwrap();
    let out = syncer
        .carry_out(&area, Direction::Push, steps)
        .await
        .unwrap();
    assert_eq!(out.pushed, vec!["gba/1a2b/game.sav"]);
    assert!(pc.index.get("gba/1a2b/auto.state").is_none());
}

#[tokio::test]
async fn a_file_that_cannot_be_read_still_fails_the_run() {
    // Gone is only NotFound: a file turned into a folder since the plan is another error (a
    // refused read on Windows, a directory on Linux), and the run still ends with it.
    for count in [1usize, 3] {
        let drive = FakeDrive::new();
        let mut pc = Phone::new("pc");
        let names = ["game.sav", "slot1.state", "slot2.state"];
        for n in &names[..count] {
            pc.save(n, b"x");
        }
        let area = pc.game();
        let path = saved_path(&pc, "game.sav");
        let mut syncer = pc.syncer(&drive);
        let steps = syncer.plan(&area).await.unwrap();
        fs::remove_file(&path).unwrap();
        fs::create_dir(&path).unwrap();
        let err = syncer
            .carry_out(&area, Direction::Push, steps)
            .await
            .unwrap_err();
        assert!(
            matches!(&err, SyncError::Local(cause, _) if *cause != emudome_core::IoCause::NotFound),
            "{count}: {err:?}"
        );
        assert!(pc.index.get("gba/1a2b/game.sav").is_none());
    }
}

// ---- Listing a game's tree costs its depth in calls, not its number of folders (#265) ----

/// A game with many small folders (a 3DS game's saves): `wide` folders one level down, each with
/// a file, and one chain of `deep` folders, its file at the bottom.
fn many_folders(pc: &Phone, wide: usize, deep: usize) -> Vec<String> {
    let mut rels = vec!["game.sav".to_owned()];
    for i in 0..wide {
        rels.push(format!("w{i}/f.bin"));
    }
    let chain: Vec<String> = (0..deep).map(|i| format!("c{i}")).collect();
    rels.push(format!("{}/deep.bin", chain.join("/")));
    for rel in &rels {
        pc.save(rel, rel.as_bytes());
    }
    rels.sort();
    rels
}

#[tokio::test]
async fn a_wide_and_deep_tree_is_listed_in_a_few_calls() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    let rels = many_folders(&pc, 100, 6);
    let area = pc.game();
    pc.syncer(&drive)
        .push_after_exit(&area, 5_000)
        .await
        .unwrap();

    // Another device plans the whole tree.
    let mut phone = Phone::new("phone");
    let area = phone.game();
    let before = (drive.calls_of("list_in"), drive.calls_of("list"));
    let steps = phone.syncer(&drive).plan(&area).await.unwrap();
    let mut planned: Vec<String> = steps.iter().map(|s| s.rel.clone()).collect();
    planned.sort();
    assert_eq!(planned, rels);
    assert!(steps.iter().all(|s| s.decision == Decision::Pull));
    // The game's folder (1 call), its 101 folders (3 calls of at most 40), then one call per
    // level of the chain: 1 + 3 + 5 = 9, where one call per folder was 107.
    assert_eq!(drive.calls_of("list_in") - before.0, 9);
    assert_eq!(
        drive.calls_of("list"),
        before.1,
        "no listing folder by folder"
    );
}

#[tokio::test]
async fn a_tree_listing_keeps_every_rule_of_the_folder_walk() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    pc.save("game.sav", b"sav");
    pc.save("sub/inner/slot1.state", b"state");
    pc.save("backups/1.manual.sav", b"never synced");
    let area = pc.game();
    pc.syncer(&drive)
        .push_after_exit(&area, 5_000)
        .await
        .unwrap();
    let game_folder = drive
        .at(&["EmuDome", "Game Boy Advance", "My Game"])
        .unwrap();
    let sub = drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "sub"])
        .unwrap();
    // Two devices made the same folder and the same file at once; the user dropped files in
    // the excluded places.
    let twin = drive
        .create_folder(&game_folder.id, "sub", &Properties::new())
        .await
        .unwrap();
    for (parent, name, bytes) in [
        (&sub.id, "same.bin", &b"older"[..]),
        (&twin.id, "same.bin", &b"newer"[..]),
        (&twin.id, "only-in-twin.bin", &b"t"[..]),
        (&game_folder.id, "broken-1.sav", &b"x"[..]),
    ] {
        drive
            .create(
                parent,
                name,
                &Properties::new(),
                crate::drive::Content::Bytes(bytes.to_vec()),
            )
            .await
            .unwrap();
    }
    let mut phone = Phone::new("phone");
    let area = phone.game();
    let steps = phone.syncer(&drive).plan(&area).await.unwrap();
    let rels: Vec<&str> = steps.iter().map(|s| s.rel.as_str()).collect();
    assert_eq!(
        rels,
        vec![
            "game.sav",
            "sub/inner/slot1.state",
            "sub/only-in-twin.bin",
            "sub/same.bin"
        ]
    );
    let same = steps.iter().find(|s| s.rel == "sub/same.bin").unwrap();
    assert_eq!(
        same.remote.as_ref().unwrap().md5.as_deref(),
        Some(md5_hex(b"older").as_str()),
        "the oldest of two with one name wins"
    );
}

#[tokio::test]
async fn a_tree_listing_that_fails_stops_the_plan_and_changes_nothing() {
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    many_folders(&pc, 5, 3);
    let area = pc.game();
    pc.syncer(&drive)
        .push_after_exit(&area, 5_000)
        .await
        .unwrap();
    let before = drive.tree().len();
    drive.fail_on(Some("list_in"));
    let mut phone = Phone::new("phone");
    let area = phone.game();
    assert!(phone.syncer(&drive).plan(&area).await.is_err());
    drive.fail_on(None);
    assert_eq!(drive.tree().len(), before);
    assert!(phone.read("game.sav").is_none());
}

#[test]
fn every_automatic_save_of_the_rotation_is_a_quick_save() {
    assert_eq!(quick_stem("auto.state"), Some("auto"));
    assert_eq!(quick_stem("auto-3.state"), Some("auto-3"));
    assert_eq!(quick_stem("auto-5.png"), Some("auto-5"));
    assert_eq!(quick_stem("auto-2.json"), Some("auto-2"));
    assert_eq!(quick_stem("slot4.json"), Some("slot4"));
    assert_eq!(quick_stem("auto-.state"), None);
    assert_eq!(quick_stem("auto-x.state"), None);
    assert_eq!(quick_stem("Azahar/auto-2.state"), None);
    assert_eq!(quick_stem("game.sav"), None);
}

#[tokio::test]
async fn a_pulled_file_keeps_drive_s_time_not_the_download_s() {
    // A save with no time in its record is ordered by its file's time (#197): a pull must not
    // make an older save look like the newest.
    let drive = FakeDrive::new();
    let mut pc = Phone::new("pc");
    pc.save("slot1.state", b"state-1");
    let area = pc.game();
    pc.syncer(&drive)
        .push_after_exit(&area, 5_000)
        .await
        .unwrap();
    let on_drive = drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "slot1.state"])
        .unwrap()
        .modified;

    let mut phone = Phone::new("phone");
    let area = phone.game();
    phone
        .syncer(&drive)
        .pull_before_launch(&area)
        .await
        .unwrap();
    let pulled = fs::metadata(phone.dir.path("saves/gba/1a2b/slot1.state"))
        .unwrap()
        .modified()
        .unwrap();
    let ms = u64::try_from(
        pulled
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis(),
    )
    .unwrap();
    assert_eq!(ms, on_drive);
}
