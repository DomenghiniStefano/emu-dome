//! [`super::CloudService`] on [`FakeDrive`]: the game flow, the pending pushes and the games on
//! Drive, with the data surviving every interruption.

use std::any::Any;
use std::fs;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, OnceLock, Weak};

use emudome_core::library::GameRecord;
use emudome_core::notifications::SyncProblem;
use emudome_core::settings::ConsoleId;
use emudome_core::GameKey;
use parking_lot::Mutex;

use super::{
    missing_room, reach, Choice, CloudService, Connection, Flags, FreeSpace, GameRef, GameState,
    Moment, Moved, Notice, Paths, Phase, Prefs, PushState, Reach, RetryContext, RowChange,
    StateFile, StateKeeper, DOWNLOAD_MARGIN,
};
use crate::activity::Activity;
use crate::drive::fake::FakeDrive;
use crate::drive::{GameSource, PendingUpload, UploadKeeper};
use crate::index::SyncIndex;
use crate::marker::InUse;
use crate::retry::{MAX_DELAY, ROOM_CHECK};
use crate::sync::{Area, Device, QuickSync, Syncer};
use crate::test_http::TestDir;
use crate::time::now_ms;
use crate::SyncError;

/// The bound on waiting for a step that takes milliseconds on an idle machine and never comes
/// when the code is wrong (a call that hangs, a run held up by one that hangs): generous, since
/// a machine loaded by parallel builds and tests made a pull of a few files take 12 s.
const PATIENCE: std::time::Duration = std::time::Duration::from_secs(60);

/// One device: its folders, its service on the shared Drive, and what it told the interface.
struct Peer {
    dir: TestDir,
    notices: Arc<Mutex<Vec<Notice>>>,
}

impl Peer {
    fn new(name: &str) -> Self {
        Self {
            dir: TestDir::new(&format!("service-{name}")),
            notices: Arc::default(),
        }
    }

    fn paths(&self) -> Paths {
        Paths {
            saves_root: self.dir.path("saves"),
            settings: self.dir.path("settings"),
            sync: self.dir.path("sync"),
            games: self.dir.path("games"),
        }
    }

    /// The service of one run (a new one = the app started again on the same folders).
    fn service(&self, drive: &FakeDrive, name: &str) -> CloudService<FakeDrive> {
        let notices = self.notices.clone();
        CloudService::new(
            drive.clone(),
            self.paths(),
            name.to_owned(),
            Arc::new(move |n| notices.lock().push(n)),
        )
    }

    /// A service whose user presses the X of the transfer named by the `at`-th progress notice
    /// of `phase` (counted from 1), as that notice arrives.
    fn stopping(&self, drive: &FakeDrive, phase: Phase, at: usize) -> Arc<CloudService<FakeDrive>> {
        let me: Arc<OnceLock<Weak<CloudService<FakeDrive>>>> = Arc::default();
        let seen = Arc::new(AtomicUsize::new(0));
        let notices = self.notices.clone();
        let slot = me.clone();
        let s = Arc::new(CloudService::new(
            drive.clone(),
            self.paths(),
            "PC".to_owned(),
            Arc::new(move |n| {
                if let Notice::Progress(p) = &n {
                    if p.phase == phase && seen.fetch_add(1, Ordering::SeqCst) + 1 == at {
                        assert!(p.cancellable, "{phase:?} offers its X");
                        let service = slot.get().and_then(Weak::upgrade).unwrap();
                        // A sync is stopped whole, whichever game it is on.
                        let target = if p.phase == Phase::Syncing {
                            None
                        } else {
                            p.game.as_ref()
                        };
                        assert!(service.cancel(target), "a transfer to stop");
                    }
                }
                notices.lock().push(n);
            }),
        ));
        assert!(me.set(Arc::downgrade(&s)).is_ok());
        s
    }

    fn save(&self, rel: &str, bytes: &[u8]) {
        self.dir.write(&format!("saves/gba/1a2b/{rel}"), bytes);
    }

    fn read(&self, rel: &str) -> Option<Vec<u8>> {
        fs::read(self.dir.path(&format!("saves/gba/1a2b/{rel}"))).ok()
    }
}

fn key() -> GameKey {
    GameKey::parse("gba:1a2b").unwrap()
}

fn game() -> GameRef {
    GameRef {
        key: key(),
        title: "My Game".into(),
        play_time: Some(60),
    }
}

fn record(path: &std::path::Path) -> GameRecord {
    serde_json::from_value(serde_json::json!({
        "id": "gba:1a2b", "console": "gba", "title": "MY GAME", "name": "My Game",
        "path": path.to_string_lossy(), "folder": null, "size": fs::metadata(path).map_or(0, |m| m.len()),
        "mtime": 1, "available": true, "listed": true, "playTimeSecs": 60, "lastPlayed": 9,
        "addedAt": 1, "cover": "generated", "userCover": null, "coverRev": 0, "hasIcon": false,
        "favourite": false, "hidden": false, "code": null, "version": null
    }))
    .unwrap()
}

const ON: Flags = Flags {
    configured: true,
    supported: true,
    signed_in: true,
    opens_links: true,
};

#[tokio::test]
async fn played_here_then_there_the_pull_before_launch_brings_the_newer_save() {
    let drive = FakeDrive::new();
    let pc = Peer::new("pull-pc");
    let deck = Peer::new("pull-deck");
    let prefs = Prefs::default();
    pc.save("game.sav", b"pc-1");
    let s = pc.service(&drive, "PC");
    s.mark_pending(&key()).unwrap();
    assert_eq!(s.status(ON).pending, vec![key()]);
    let out = s.push_game(&prefs, &game()).await.unwrap();
    assert_eq!(out.pushed, vec!["gba/1a2b/game.sav".to_owned()]);
    assert!(s.status(ON).pending.is_empty(), "pushed: no longer pending");

    let d = deck.service(&drive, "Deck");
    let out = d.pull_game(&prefs, &game()).await.unwrap();
    assert_eq!(out.pulled.len(), 1);
    assert_eq!(deck.read("game.sav").unwrap(), b"pc-1");
    let phases: Vec<Phase> = deck
        .notices
        .lock()
        .iter()
        .filter_map(|n| match n {
            Notice::Progress(p) => Some(p.phase),
            Notice::Status
            | Notice::Conflict(_)
            | Notice::InUse(_)
            | Notice::Push(_)
            | Notice::OtherDevices(_) => None,
        })
        .collect();
    assert_eq!(phases.first(), Some(&Phase::Pulling));
    assert_eq!(phases.last(), Some(&Phase::Done));
    // Every notice names the game by its title; a pull is not stopped by an X (G03 has its own).
    assert!(deck.notices.lock().iter().all(|n| match n {
        Notice::Progress(p) => p.title.as_deref() == Some("My Game") && !p.cancellable,
        Notice::Status
        | Notice::Conflict(_)
        | Notice::InUse(_)
        | Notice::Push(_)
        | Notice::OtherDevices(_) => true,
    }));

    // «Prima di aprire un gioco» off, or waiting for Wi-Fi: nothing comes down by itself.
    pc.save("game.sav", b"pc-2");
    s.push_game(&prefs, &game()).await.unwrap();
    for off in [
        Prefs {
            pull: false,
            ..prefs
        },
        Prefs {
            reach: Reach::Held,
            ..prefs
        },
    ] {
        assert!(d.pull_game(&off, &game()).await.unwrap().pulled.is_empty());
        assert_eq!(deck.read("game.sav").unwrap(), b"pc-1");
    }
    assert_eq!(d.pull_game(&prefs, &game()).await.unwrap().pulled.len(), 1);
    assert_eq!(deck.read("game.sav").unwrap(), b"pc-2");
}

#[test]
fn the_network_decides_what_the_sync_does_whatever_the_setting() {
    // «Solo con Wi-Fi» on or off against each state of the network.
    assert_eq!(reach(Connection::Offline, true), Reach::Offline);
    assert_eq!(reach(Connection::Offline, false), Reach::Offline);
    assert_eq!(reach(Connection::Unmetered, true), Reach::Open);
    assert_eq!(reach(Connection::Unmetered, false), Reach::Open);
    assert_eq!(reach(Connection::Metered, true), Reach::Held);
    assert_eq!(reach(Connection::Metered, false), Reach::Open);

    let with = |reach| Prefs {
        reach,
        ..Prefs::default()
    };
    // No network: nothing asks Drive before a game opens, but the automatic moments still stand
    // (a push after exit is tried and the game stays pending).
    let offline = with(Reach::Offline);
    assert!(offline.offline() && !offline.launch_check_needed());
    assert!(offline.allows(Moment::BeforeLaunch) && offline.allows(Moment::AfterExit));
    // On mobile data with Wi-Fi only: held, but there is a network to ask.
    let held = with(Reach::Held);
    assert!(!held.offline() && held.launch_check_needed());
    assert!(!held.allows(Moment::AfterExit));
    // A network that is free: everything as set.
    let open = with(Reach::Open);
    assert!(!open.offline() && open.launch_check_needed());
    // With no game syncing by itself the check is never needed.
    let manual = Prefs {
        pull: false,
        push: false,
        every: None,
        background: false,
        ..open
    };
    assert!(!manual.launch_check_needed());
}

#[tokio::test]
async fn with_no_network_a_game_opens_at_once_and_its_marker_waits_for_one() {
    let drive = FakeDrive::new();
    let pc = Peer::new("offline-pc");
    let deck = Peer::new("offline-deck");
    let online = Prefs::default();
    let offline = Prefs {
        reach: Reach::Offline,
        ..online
    };
    pc.save("game.sav", b"pc-1");
    let s = pc.service(&drive, "PC");
    s.push_game(&online, &game()).await.unwrap();
    let d = deck.service(&drive, "Deck");

    // The pull is skipped: nothing comes down, no progress is shown.
    assert!(d
        .pull_game(&offline, &game())
        .await
        .unwrap()
        .pulled
        .is_empty());
    assert!(deck.read("game.sav").is_none());
    assert!(deck.notices.lock().is_empty());

    // The marker is not claimed: another device sees the game free.
    d.claim(&offline, &key(), true).await.unwrap();
    assert_eq!(s.launch_check(&key()).await.unwrap(), InUse::Free);
    // The heartbeat waits too: one beat with no network claims nothing.
    let stop = AtomicBool::new(false);
    let beats = AtomicUsize::new(0);
    let prefs = || {
        beats.fetch_add(1, Ordering::SeqCst);
        stop.store(true, Ordering::SeqCst);
        offline
    };
    d.heartbeat(prefs, &key(), &stop).await;
    assert_eq!(beats.load(Ordering::SeqCst), 1);
    assert_eq!(s.launch_check(&key()).await.unwrap(), InUse::Free);

    // The network is back: the same calls reach Drive.
    d.claim(&online, &key(), true).await.unwrap();
    assert!(matches!(
        s.launch_check(&key()).await.unwrap(),
        InUse::Elsewhere { ref name, .. } if name == "Deck"
    ));
    assert_eq!(d.pull_game(&online, &game()).await.unwrap().pulled.len(), 1);
    assert_eq!(deck.read("game.sav").unwrap(), b"pc-1");
}

#[test]
fn each_moment_follows_its_own_setting_and_wifi_waits_only_the_automatic_ones() {
    let on = Prefs::default();
    let all = [
        Moment::BeforeLaunch,
        Moment::AfterExit,
        Moment::WhilePlaying,
        Moment::Background,
        Moment::AtStart,
        Moment::OnRequest,
    ];
    assert!(all.iter().all(|m| on.allows(*m)));
    let manual = Prefs {
        pull: false,
        push: false,
        every: None,
        background: false,
        start: false,
        ..on
    };
    for m in all {
        assert_eq!(manual.allows(m), m == Moment::OnRequest, "{m:?}");
    }
    assert!(!manual.games_sync_by_themselves());
    let mobile = Prefs {
        reach: Reach::Held,
        ..on
    };
    for m in all {
        assert_eq!(mobile.allows(m), m == Moment::OnRequest, "{m:?}");
    }
    // One moment off leaves the others on.
    let no_push = Prefs { push: false, ..on };
    assert!(!no_push.allows(Moment::AfterExit));
    assert!(no_push.allows(Moment::BeforeLaunch) && no_push.allows(Moment::AtStart));
    assert!(no_push.games_sync_by_themselves());
}

#[tokio::test]
async fn with_the_push_after_exit_off_the_game_stays_pending_until_a_sync() {
    let drive = FakeDrive::new();
    let pc = Peer::new("no-push-pc");
    pc.dir.write("roms/My Game.gba", &[3u8; 64]);
    let library = [record(&pc.dir.path("roms/My Game.gba"))];
    pc.save("game.sav", b"played");
    let s = pc.service(&drive, "PC");
    s.mark_pending(&key()).unwrap();
    let off = Prefs {
        push: false,
        ..Prefs::default()
    };
    assert!(s
        .push_after_exit(&off, &game())
        .await
        .unwrap()
        .pushed
        .is_empty());
    assert!(
        drive.tree().iter().all(|(_, f)| f.folder),
        "nothing on Drive"
    );
    assert_eq!(s.status(ON).pending, vec![key()], "still pending");
    // At start with `cloud.sstart` off, nothing either.
    let no_start = Prefs {
        start: false,
        ..off
    };
    s.sync_start(&no_start, &library, None).await.unwrap();
    assert_eq!(s.status(ON).pending, vec![key()]);
    // «Sincronizza ora» sends it whatever the moments say.
    s.sync_all(&no_start, &library, None).await.unwrap();
    assert!(s.status(ON).pending.is_empty());
    let sav = drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "game.sav"])
        .unwrap();
    assert_eq!(drive.content(&sav.id).unwrap(), b"played");
    // On: the push after exit goes up at once.
    pc.save("game.sav", b"again");
    s.mark_pending(&key()).unwrap();
    s.push_after_exit(&Prefs::default(), &game()).await.unwrap();
    assert_eq!(drive.content(&sav.id).unwrap(), b"again");
    assert!(s.status(ON).pending.is_empty());
}

#[tokio::test]
async fn changed_on_both_is_kept_for_g04_and_every_answer_keeps_both_versions() {
    let drive = FakeDrive::new();
    let pc = Peer::new("conflict-pc");
    let deck = Peer::new("conflict-deck");
    let prefs = Prefs::default();
    pc.save("game.sav", b"base");
    let s = pc.service(&drive, "PC");
    s.push_game(&prefs, &game()).await.unwrap();
    let d = deck.service(&drive, "Deck");
    d.pull_game(&prefs, &game()).await.unwrap();
    // Both play.
    pc.save("game.sav", b"pc");
    s.push_game(&prefs, &game()).await.unwrap();
    deck.save("game.sav", b"deck");
    let out = d.pull_game(&prefs, &game()).await.unwrap();
    assert_eq!(out.conflicts.len(), 1);
    assert_eq!(
        deck.read("game.sav").unwrap(),
        b"deck",
        "nothing overwritten"
    );
    assert_eq!(d.status(ON).conflicts, vec![key()]);
    let shown = deck
        .notices
        .lock()
        .iter()
        .find_map(|n| match n {
            Notice::Conflict(c) => Some(c.clone()),
            Notice::Status
            | Notice::Progress(_)
            | Notice::InUse(_)
            | Notice::Push(_)
            | Notice::OtherDevices(_) => None,
        })
        .unwrap();
    assert_eq!(shown.title, "My Game");
    assert_eq!(shown.remote.device.as_deref(), Some("PC"));
    assert_eq!(shown.local.device.as_deref(), Some("Deck"));
    assert_eq!(d.conflict(&game()).unwrap().files.len(), 1);

    // The conflict list survives a restart.
    let d = deck.service(&drive, "Deck");
    assert_eq!(d.status(ON).conflicts, vec![key()]);

    // «Tieni entrambe»: this device's goes on, Drive's kept on both sides.
    d.resolve(&prefs, &game(), Choice::Both).await.unwrap();
    assert!(d.status(ON).conflicts.is_empty());
    assert!(d.conflict(&game()).is_none());
    assert_eq!(deck.read("game.sav").unwrap(), b"deck");
    let kept: Vec<Vec<u8>> = walk(&deck.dir.path("saves/gba/1a2b/conflicts"));
    assert_eq!(kept, vec![b"pc".to_vec()], "Drive's version kept here");
    let on_drive: Vec<Vec<u8>> = drive
        .tree()
        .into_iter()
        .filter(|(p, f)| p.contains("/conflicts/") && !f.folder)
        .map(|(_, f)| drive.content(&f.id).unwrap())
        .collect();
    assert_eq!(on_drive, vec![b"pc".to_vec()], "and on Drive");
    let sav = drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "game.sav"])
        .unwrap();
    assert_eq!(drive.content(&sav.id).unwrap(), b"deck");
}

#[tokio::test]
async fn an_answer_to_a_conflict_leaves_the_files_of_a_game_that_is_open() {
    let drive = FakeDrive::new();
    let pc = Peer::new("answer-open-pc");
    let deck = Peer::new("answer-open-deck");
    let prefs = Prefs::default();
    pc.save("game.sav", b"base");
    let s = pc.service(&drive, "PC");
    s.push_game(&prefs, &game()).await.unwrap();
    let playing = Playing::default();
    let d = service_told(&deck, &drive, &playing);
    d.pull_game(&prefs, &game()).await.unwrap();
    pc.save("game.sav", b"pc");
    s.push_game(&prefs, &game()).await.unwrap();
    deck.save("game.sav", b"deck");
    d.pull_game(&prefs, &game()).await.unwrap();
    *playing.lock() = Some(key());
    assert_eq!(
        d.resolve(&prefs, &game(), Choice::Remote).await,
        Err(SyncError::GameOpen),
        "an answer not applied is not a success"
    );
    assert_eq!(deck.read("game.sav").unwrap(), b"deck");
    assert_eq!(d.status(ON).conflicts, vec![key()], "asked again");
    assert_eq!(d.status(ON).error, None, "nothing wrong with Drive");
    *playing.lock() = None;
    d.resolve(&prefs, &game(), Choice::Remote).await.unwrap();
    assert_eq!(deck.read("game.sav").unwrap(), b"pc");
}

#[tokio::test]
async fn a_game_opening_while_a_conflict_answer_runs_leaves_it_unanswered() {
    let drive = FakeDrive::new();
    let pc = Peer::new("answer-cut-pc");
    let deck = Peer::new("answer-cut-deck");
    let prefs = Prefs::default();
    pc.save("game.sav", b"base");
    let s = pc.service(&drive, "PC");
    s.push_game(&prefs, &game()).await.unwrap();
    let d = Arc::new(deck.service(&drive, "Deck"));
    d.pull_game(&prefs, &game()).await.unwrap();
    pc.save("game.sav", b"pc");
    s.push_game(&prefs, &game()).await.unwrap();
    deck.save("game.sav", b"deck");
    d.pull_game(&prefs, &game()).await.unwrap();

    drive.hang_on(Some("download"));
    let answering = {
        let d = d.clone();
        tokio::spawn(async move { d.resolve(&prefs, &game(), Choice::Remote).await })
    };
    tokio::time::timeout(PATIENCE, async {
        while drive.hung() == 0 {
            assert!(
                !answering.is_finished(),
                "the answer ended before the download"
            );
            tokio::time::sleep(std::time::Duration::from_millis(5)).await;
        }
    })
    .await
    .expect("the answer never reached the download");
    d.leave_game(&key()).await;

    assert_eq!(answering.await.unwrap(), Err(SyncError::GameOpen));
    assert_eq!(deck.read("game.sav").unwrap(), b"deck");
    assert_eq!(d.status(ON).conflicts, vec![key()]);
}

/// The kept files under `dir`, without the `.on-drive` notes that mark a copy Drive also holds.
fn walk(dir: &std::path::Path) -> Vec<Vec<u8>> {
    let mut out = Vec::new();
    let Ok(entries) = fs::read_dir(dir) else {
        return out;
    };
    for e in entries.flatten() {
        if e.path().is_dir() {
            out.extend(walk(&e.path()));
        } else if !e.file_name().to_string_lossy().ends_with(".on-drive") {
            out.push(fs::read(e.path()).unwrap());
        }
    }
    out
}

#[tokio::test]
async fn a_push_cut_off_at_any_call_stays_pending_and_the_next_start_finishes_it() {
    // Data survival for the new exit path (engineering rule 1): the game closed, its saves are
    // on the disk; the push after it is cut off at every possible call (no network, the app
    // quitting). The local files never change, Drive never holds half a file, and the next
    // start pushes what is left.
    for cut in 0..12 {
        let drive = FakeDrive::new();
        let pc = Peer::new(&format!("cut-{cut}"));
        let prefs = Prefs::default();
        pc.save("game.sav", b"after the session");
        pc.save("auto.state", &[7u8; 64]);
        let s = pc.service(&drive, "PC");
        s.mark_pending(&key()).unwrap();
        drive.offline_after(Some(cut));
        let first = s.push_game(&prefs, &game()).await;
        drive.offline_after(None);
        assert_eq!(pc.read("game.sav").unwrap(), b"after the session");
        assert_eq!(pc.read("auto.state").unwrap(), vec![7u8; 64]);
        for (path, f) in drive.tree() {
            if !f.folder {
                let content = drive.content(&f.id).unwrap();
                assert!(
                    content == b"after the session" || content == vec![7u8; 64],
                    "{path}: half a file on Drive"
                );
            }
        }
        if first.is_ok() {
            assert!(s.status(ON).pending.is_empty());
            continue;
        }
        assert!(matches!(first, Err(SyncError::Offline(_))));
        assert_eq!(
            s.status(ON).pending,
            vec![key()],
            "cut {cut}: still pending"
        );
        assert!(s.status(ON).error.is_some());
        // The app starts again.
        let again = pc.service(&drive, "PC");
        assert_eq!(again.status(ON).pending, vec![key()]);
        assert_eq!(
            again.push_pending(&prefs, &[game()], None).await.unwrap(),
            1
        );
        assert!(again.status(ON).pending.is_empty());
        let sav = drive
            .at(&["EmuDome", "Game Boy Advance", "My Game", "game.sav"])
            .unwrap();
        assert_eq!(drive.content(&sav.id).unwrap(), b"after the session");
        assert!(drive
            .at(&["EmuDome", "Game Boy Advance", "My Game", "auto.state"])
            .is_some());
    }
}

#[tokio::test]
async fn a_push_whose_process_dies_on_the_wire_stays_pending_and_the_next_start_finishes_it() {
    // Trello #319: when Android refuses the foreground service the process can be ended while a
    // push is on the wire. That is not an error the push returns (the cut-off test above): the
    // push is simply gone, dropped where it waits for Drive (here a request that never answers,
    // then its task dropped). The game was on the pending list before the push began, so the
    // local files are as the session left them, Drive holds no half file, and the next start
    // finds the game still pending and pushes it (engineering rule 1).
    for (n, hangs) in ["find_tagged", "create_folder", "create"]
        .into_iter()
        .enumerate()
    {
        let drive = FakeDrive::new();
        let pc = Peer::new(&format!("died-{n}"));
        let prefs = Prefs::default();
        pc.save("game.sav", b"after the session");
        pc.save("auto.state", &[7u8; 64]);
        let s = Arc::new(pc.service(&drive, "PC"));
        s.mark_pending(&key()).unwrap();
        drive.hang_on(Some(hangs));
        let pushing = {
            let s = s.clone();
            tokio::spawn(async move { s.push_after_exit(&prefs, &game()).await })
        };
        tokio::time::timeout(PATIENCE, async {
            while drive.hung() == 0 {
                assert!(!pushing.is_finished(), "{hangs}: the push ended before it");
                tokio::time::sleep(std::time::Duration::from_millis(5)).await;
            }
        })
        .await
        .unwrap_or_else(|_| panic!("{hangs}: the push never reached it"));
        // The process dies: nothing of the run is left, not even an error.
        pushing.abort();
        assert!(pushing.await.is_err(), "{hangs}: the push never finished");
        drop(s);
        drive.hang_on(None);

        assert_eq!(
            pc.read("game.sav").unwrap(),
            b"after the session",
            "{hangs}"
        );
        assert_eq!(pc.read("auto.state").unwrap(), vec![7u8; 64], "{hangs}");
        for (path, f) in drive.tree() {
            if !f.folder {
                let content = drive.content(&f.id).unwrap();
                assert!(
                    content == b"after the session" || content == vec![7u8; 64],
                    "{hangs}: {path}: half a file on Drive"
                );
            }
        }
        // The app starts again on the same folders.
        let again = pc.service(&drive, "PC");
        assert_eq!(again.status(ON).pending, vec![key()], "{hangs}: pending");
        assert_eq!(
            again.push_pending(&prefs, &[game()], None).await.unwrap(),
            1,
            "{hangs}"
        );
        assert!(again.status(ON).pending.is_empty(), "{hangs}");
        let sav = drive
            .at(&["EmuDome", "Game Boy Advance", "My Game", "game.sav"])
            .unwrap();
        assert_eq!(drive.content(&sav.id).unwrap(), b"after the session");
        let state = drive
            .at(&["EmuDome", "Game Boy Advance", "My Game", "auto.state"])
            .unwrap();
        assert_eq!(drive.content(&state.id).unwrap(), vec![7u8; 64]);
    }
}

#[tokio::test]
async fn the_open_game_is_not_pushed_at_start_and_a_skipped_pull_moves_nothing() {
    let drive = FakeDrive::new();
    let pc = Peer::new("skip-pc");
    let deck = Peer::new("skip-deck");
    let prefs = Prefs::default();
    pc.save("game.sav", b"pc");
    let s = pc.service(&drive, "PC");
    s.mark_pending(&key()).unwrap();
    assert_eq!(s.push_pending(&prefs, &[], Some(&key())).await.unwrap(), 0);
    assert_eq!(s.status(ON).pending, vec![key()]);
    s.push_pending(&prefs, &[], None).await.unwrap();

    // A cancelled run moves nothing and leaves the index true: the next one moves it all.
    let index = SyncIndex::open(&deck.dir.path("sync"));
    let device = Device {
        id: "deck".into(),
        name: "Deck".into(),
    };
    let area = Area::game(&deck.dir.path("saves"), &key(), Default::default());
    let cancel = AtomicBool::new(true);
    let out = Syncer::new(&drive, &index, device.clone())
        .with_cancel(&cancel)
        .pull_before_launch(&area)
        .await
        .unwrap();
    assert!(out.pulled.is_empty());
    assert_eq!(out.waiting, vec!["gba/1a2b/game.sav".to_owned()]);
    assert!(deck.read("game.sav").is_none());
    let out = Syncer::new(&drive, &index, device)
        .pull_before_launch(&area)
        .await
        .unwrap();
    assert_eq!(out.pulled.len(), 1);
    // No pull running: nothing to skip.
    assert!(!deck.service(&drive, "Deck").skip_pull(&key()));
}

#[tokio::test]
async fn play_without_waiting_while_a_drive_request_hangs_opens_at_once_and_writes_nothing() {
    // The pull's request hangs (a dead connection), in its plan or in the download itself:
    // «Gioca senza aspettare» ends the pull at once, the save the game opens from stays as it
    // was, and nothing of the pull writes it afterwards. The next pull brings the newer save.
    for (n, hangs) in ["find_tagged", "download"].into_iter().enumerate() {
        let drive = FakeDrive::new();
        let pc = Peer::new(&format!("hang-pc-{n}"));
        let deck = Peer::new(&format!("hang-deck-{n}"));
        let prefs = Prefs::default();
        pc.save("game.sav", b"v1");
        let s = pc.service(&drive, "PC");
        s.push_game(&prefs, &game()).await.unwrap();
        let d = Arc::new(deck.service(&drive, "Deck"));
        d.pull_game(&prefs, &game()).await.unwrap();
        assert_eq!(deck.read("game.sav").unwrap(), b"v1");
        pc.save("game.sav", b"v2");
        s.push_game(&prefs, &game()).await.unwrap();

        drive.hang_on(Some(hangs));
        let pulling = {
            let d = d.clone();
            tokio::spawn(async move { d.pull_game(&prefs, &game()).await })
        };
        while drive.hung() == 0 {
            tokio::time::sleep(std::time::Duration::from_millis(5)).await;
        }
        assert!(d.skip_pull(&key()), "{hangs}: a pull to skip");
        let out = tokio::time::timeout(std::time::Duration::from_secs(2), pulling)
            .await
            .expect("the pull ends at once")
            .unwrap()
            .unwrap();
        assert!(out.pulled.is_empty(), "{hangs}");
        // Not a failure: no error in the status.
        assert_eq!(d.status(ON).error, None, "{hangs}");
        // The game opens from v1: nothing writes over it, now or later.
        assert_eq!(deck.read("game.sav").unwrap(), b"v1", "{hangs}");
        tokio::time::sleep(std::time::Duration::from_millis(200)).await;
        assert_eq!(deck.read("game.sav").unwrap(), b"v1", "{hangs}");

        drive.hang_on(None);
        let out = d.pull_game(&prefs, &game()).await.unwrap();
        assert_eq!(out.pulled, vec!["gba/1a2b/game.sav".to_owned()], "{hangs}");
        assert_eq!(deck.read("game.sav").unwrap(), b"v2", "{hangs}");
    }
}

#[tokio::test]
async fn quick_saves_follow_the_setting() {
    let drive = FakeDrive::new();
    let pc = Peer::new("quick-pc");
    pc.save("game.sav", b"sav");
    pc.save("slot1.state", b"old");
    pc.save("slot1.png", b"old-png");
    pc.save("auto.state", b"auto");
    // The game's quick slot (#110) is not a quick save: it travels whatever `cloud.squick` says.
    pc.save("quick-slot.json", br#"{"$schema":1,"slot":3}"#);
    // The game's cheats (#287) travel with its saves, whatever `cloud.squick` says.
    pc.save("cheats.json", br#"{"$schema":1,"cheats":[]}"#);
    let s = pc.service(&drive, "PC");
    let none = Prefs {
        quick: QuickSync::None,
        ..Prefs::default()
    };
    s.push_game(&none, &game()).await.unwrap();
    assert!(drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "game.sav"])
        .is_some());
    assert!(drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "cheats.json"])
        .is_some());
    assert!(drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "quick-slot.json"])
        .is_some());
    assert!(drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "slot1.state"])
        .is_none());
    assert!(drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "auto.state"])
        .is_none());
    // `last`: the newest quick save only (auto.state written last, a second later).
    std::thread::sleep(std::time::Duration::from_millis(1100));
    pc.save("auto.state", b"auto-2");
    let last = Prefs {
        quick: QuickSync::Last,
        ..Prefs::default()
    };
    s.push_game(&last, &game()).await.unwrap();
    assert!(drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "auto.state"])
        .is_some());
    assert!(drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "slot1.state"])
        .is_none());
    assert!(drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "slot1.png"])
        .is_none());
    // Saves off: nothing moves, and the game is no longer waiting.
    let off = Prefs {
        saves: false,
        ..Prefs::default()
    };
    s.mark_pending(&key()).unwrap();
    s.push_game(&off, &game()).await.unwrap();
    assert!(s.status(ON).pending.is_empty());
}

/// The game file of `rec` as the app hands it to «Carica» on the desktop (opened by its path).
fn source(rec: &GameRecord) -> GameSource {
    GameSource::open(std::path::Path::new(&rec.path)).unwrap()
}

#[tokio::test]
async fn a_game_file_opened_by_the_app_goes_up_whole_without_a_path() {
    // Android: a library game is a `content://` document the sync cannot open by its "path";
    // the app opens it and hands the open file over. Its bytes reach Drive as they are.
    let drive = FakeDrive::new();
    let pc = Peer::new("rom-doc");
    let bytes: Vec<u8> = (0..300_000u32).map(|i| (i * 7 % 251) as u8).collect();
    pc.dir.write("picked/Kirby.gba", &bytes);
    let rec = GameRecord {
        path: "content://com.android.externalstorage.documents/document/primary%3AKirby.gba".into(),
        ..record(&pc.dir.path("roms/My Game.gba"))
    };
    let file = fs::File::open(pc.dir.path("picked/Kirby.gba")).unwrap();
    let src = GameSource::new(
        file,
        bytes.len() as u64,
        std::path::Path::new("Kirby.GBA"),
        "Kirby.gba".into(),
        rec.path.clone(),
    );
    let s = pc.service(&drive, "Phone");
    s.upload_game(&rec, src).await.unwrap();
    let up = drive
        .at(&["EmuDome", "games", "Game Boy Advance", "My Game.gba"])
        .unwrap();
    assert_eq!(up.size, Some(bytes.len() as u64));
    assert_eq!(up.md5, Some(crate::drive::md5_hex(&bytes)));
    assert!(s.status(ON).error.is_none());
}

#[tokio::test]
async fn a_game_file_that_cannot_be_read_is_the_games_own_error() {
    // The file went away between the open and the read (a provider giving the permission back):
    // `romUnreadable` with the document's name and URI, never the saves' `saveFileFailed`.
    let drive = FakeDrive::new();
    let pc = Peer::new("rom-gone");
    pc.dir.write("picked/Kirby.gba", b"abc");
    let rec = record(&pc.dir.path("roms/My Game.gba"));
    let uri = "content://com.android.externalstorage.documents/document/primary%3AKirby.gba";
    // A file opened for writing only: every read of it fails.
    let file = fs::OpenOptions::new()
        .write(true)
        .open(pc.dir.path("picked/Kirby.gba"))
        .unwrap();
    let src = GameSource::new(
        file,
        3,
        std::path::Path::new("Kirby.gba"),
        "Kirby.gba".into(),
        uri.into(),
    );
    let s = pc.service(&drive, "Phone");
    let failed = s.upload_game(&rec, src).await;
    assert!(
        matches!(&failed, Err(SyncError::GameUnreadable { file, place, .. })
            if file == "Kirby.gba" && place == uri),
        "{failed:?}"
    );
    assert!(matches!(
        s.status(ON).error,
        Some(emudome_core::ErrorCode::RomUnreadable { .. })
    ));
    // Nothing half-sent, and the run is over: the status no longer says «in corso».
    assert!(drive
        .at(&["EmuDome", "games", "Game Boy Advance", "My Game.gba"])
        .is_none());
    assert!(!s.status(ON).syncing);
    // A missing file opened by its path says so too.
    let missing = GameSource::open(&pc.dir.path("roms/nowhere.gba")).unwrap_err();
    assert!(matches!(
        missing,
        SyncError::GameUnreadable {
            cause: emudome_core::IoCause::NotFound,
            ..
        }
    ));
}

#[tokio::test]
async fn a_game_file_goes_up_comes_down_elsewhere_and_leaves_drive_only_when_asked() {
    let drive = FakeDrive::new();
    let pc = Peer::new("rom-pc");
    let deck = Peer::new("rom-deck");
    pc.dir.write("roms/My Game.gba", &[3u8; 4096]);
    pc.save("game.sav", b"sav");
    let rec = record(&pc.dir.path("roms/My Game.gba"));
    let s = pc.service(&drive, "PC");

    // Too big for the space left: refused before anything is sent.
    drive.set_limit(Some(1000));
    let full = s.upload_game(&rec, source(&rec)).await;
    assert!(matches!(
        full,
        Err(SyncError::QuotaFull { needed: 4096, .. })
    ));
    assert!(drive
        .at(&["EmuDome", "games", "Game Boy Advance", "My Game.gba"])
        .is_none());
    assert!(matches!(
        s.status(ON).error,
        Some(emudome_core::ErrorCode::CloudQuotaFull { .. })
    ));
    drive.set_limit(None);

    let rows = s.games(std::slice::from_ref(&rec)).await.unwrap();
    assert_eq!(rows[0].state, GameState::LocalOnly);
    s.upload_game(&rec, source(&rec)).await.unwrap();
    let up = drive
        .at(&["EmuDome", "games", "Game Boy Advance", "My Game.gba"])
        .unwrap();
    assert_eq!(up.app_properties["title"], "My Game");
    s.upload_game(&rec, source(&rec)).await.unwrap();
    assert_eq!(
        drive
            .tree()
            .iter()
            .filter(|(p, _)| p.ends_with("My Game.gba"))
            .count(),
        1,
        "the same key is not sent twice"
    );
    s.push_game(&Prefs::default(), &game()).await.unwrap();
    s.sync_all(&Prefs::default(), std::slice::from_ref(&rec), None)
        .await
        .unwrap();
    let rows = s.games(std::slice::from_ref(&rec)).await.unwrap();
    assert_eq!(rows[0].state, GameState::Both);
    assert!(rows[0].saves_on_drive);
    assert!(s.status(ON).emudome_bytes.unwrap() >= 4096);
    // Its file gone from this device («Togli dal telefono»): still in the library, and
    // «Solo su Drive», so «Scarica» brings it back.
    let gone = GameRecord {
        available: false,
        ..rec.clone()
    };
    let rows = s.games(std::slice::from_ref(&gone)).await.unwrap();
    assert_eq!(rows[0].state, GameState::DriveOnly);
    assert!(!rows[0].here);

    // Another device: only on Drive, with its size and the device that has it.
    let d = deck.service(&drive, "Deck");
    let rows = d.games(&[]).await.unwrap();
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].state, GameState::DriveOnly);
    assert_eq!(rows[0].size, 4096);
    assert_eq!(rows[0].title, "My Game");
    assert_eq!(rows[0].devices, vec!["PC".to_owned()]);
    // A file already there under that name is never written over.
    deck.dir.write("games/gba/My Game.gba", b"mine");
    let path = d.download_game(&key()).await.unwrap();
    assert_eq!(path, deck.dir.path("games/gba/My Game (2).gba"));
    assert_eq!(fs::read(&path).unwrap(), vec![3u8; 4096]);
    assert_eq!(
        fs::read(deck.dir.path("games/gba/My Game.gba")).unwrap(),
        b"mine"
    );
    let left: Vec<_> = fs::read_dir(deck.dir.path("games/gba"))
        .unwrap()
        .flatten()
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .collect();
    assert!(
        left.iter().all(|n| !n.ends_with(".emudome-tmp")),
        "{left:?}"
    );

    // «Rimuovi da Drive»: the game file to the trash; its saves and every local file stay.
    s.remove_game(&key()).await.unwrap();
    assert!(drive
        .at(&["EmuDome", "games", "Game Boy Advance", "My Game.gba"])
        .is_none());
    assert_eq!(drive.trashed().len(), 1);
    assert!(drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "game.sav"])
        .is_some());
    assert!(pc.dir.path("roms/My Game.gba").is_file());
    let rows = s.games(std::slice::from_ref(&rec)).await.unwrap();
    assert_eq!(rows[0].state, GameState::LocalOnly);
}

/// `n` library games with no file of their own (`gba:0001`…): only their rows matter.
fn records(n: u16) -> Vec<GameRecord> {
    (1..=n)
        .map(|i| {
            serde_json::from_value(serde_json::json!({
                "id": format!("gba:{i:04x}"), "console": "gba", "title": "GAME", "name": format!("Game {i}"),
                "path": format!("/roms/game-{i}.gba"), "folder": null, "size": 1024,
                "mtime": 1, "available": true, "listed": true, "playTimeSecs": 0, "lastPlayed": null,
                "addedAt": 1, "cover": "generated", "userCover": null, "coverRev": 0, "hasIcon": false,
                "favourite": false, "hidden": false, "code": null, "version": null
            }))
            .unwrap()
        })
        .collect()
}

#[tokio::test]
async fn a_list_of_the_games_reads_drive_once_and_one_list_per_device_whatever_the_games() {
    // The owner's rule (#190): one read of Drive per screen, never one per row.
    let drive = FakeDrive::new();
    let names = ["PC", "Deck", "Phone"];
    let peers: Vec<Peer> = names
        .iter()
        .map(|n| Peer::new(&format!("count-{n}")))
        .collect();
    for (peer, name) in peers.iter().zip(names) {
        peer.service(&drive, name)
            .sync_all(&Prefs::default(), &records(3), None)
            .await
            .unwrap();
    }
    let pc = &peers[0];
    pc.dir.write("roms/My Game.gba", &[3u8; 4096]);
    let rec = record(&pc.dir.path("roms/My Game.gba"));
    let s = pc.service(&drive, "PC");
    s.upload_game(&rec, source(&rec)).await.unwrap();

    let cost = |library: Vec<GameRecord>| {
        let s = &s;
        let drive = drive.clone();
        async move {
            let (lists, downloads, all) = (
                drive.calls_of("list_all"),
                drive.calls_of("download"),
                drive.calls(),
            );
            let rows = s.games(&library).await.unwrap();
            (
                rows.len(),
                drive.calls_of("list_all") - lists,
                drive.calls_of("download") - downloads,
                drive.calls() - all,
            )
        }
    };
    let (few_rows, few_lists, few_downloads, few_calls) = cost(records(2)).await;
    let (many_rows, many_lists, many_downloads, many_calls) = cost(records(60)).await;
    assert_eq!(
        (few_rows, many_rows),
        (3, 61),
        "the library's games and Drive's file"
    );
    assert_eq!((few_lists, many_lists), (1, 1), "one listing of Drive");
    assert_eq!(
        (few_downloads, many_downloads),
        (3, 3),
        "one library list per device, none per game"
    );
    assert_eq!(few_calls, many_calls, "the same requests for 2 games or 60");
    // «Dispositivi»: this device first, each with when its list was written, no further call.
    let before = drive.calls();
    let devices = s.devices();
    assert_eq!(drive.calls(), before);
    assert_eq!(devices.len(), 3);
    assert!(devices[0].this_device && devices[0].name == "PC");
    assert!(devices.iter().all(|d| d.updated.is_some()), "{devices:?}");
}

#[tokio::test]
async fn an_action_answers_its_row_without_reading_drive_again() {
    // #187: «Carica», «Scarica», «Rimuovi da Drive» and their X answered their row with a whole
    // new list of Drive (10–20 s on a phone), the row's button turning meanwhile.
    let drive = FakeDrive::new();
    let pc = Peer::new("row-pc");
    pc.dir.write("roms/My Game.gba", &[3u8; 4096]);
    let rec = record(&pc.dir.path("roms/My Game.gba"));
    let lib = std::slice::from_ref(&rec);
    let s = pc.service(&drive, "PC");
    let listed = s.games(lib).await.unwrap();
    assert_eq!(listed[0].state, GameState::LocalOnly);

    s.upload_game(&rec, source(&rec)).await.unwrap();
    let calls = drive.calls();
    let up = s.game_row(lib, &key(), RowChange::Uploaded).unwrap();
    assert_eq!(
        (up.state, up.here, up.on_drive),
        (GameState::Both, true, true)
    );
    // Stopped by its X: the row as it was.
    assert_eq!(
        s.game_row(lib, &key(), RowChange::Unchanged),
        Some(up.clone())
    );
    assert_eq!(drive.calls(), calls, "no call to Drive for the rows");
    assert_eq!(
        s.games(lib).await.unwrap(),
        vec![up],
        "what a new list says"
    );

    s.remove_game(&key()).await.unwrap();
    let calls = drive.calls();
    let off = s.game_row(lib, &key(), RowChange::Removed).unwrap();
    assert_eq!((off.state, off.on_drive), (GameState::LocalOnly, false));
    assert_eq!(drive.calls(), calls);

    // Another device: the game only on Drive comes down, then a game only on Drive goes off it
    // and leaves nothing to list.
    s.upload_game(&rec, source(&rec)).await.unwrap();
    let deck = Peer::new("row-deck");
    let d = deck.service(&drive, "Deck");
    assert_eq!(d.games(&[]).await.unwrap()[0].state, GameState::DriveOnly);
    d.download_game(&key()).await.unwrap();
    let calls = drive.calls();
    let down = d.game_row(&[], &key(), RowChange::Downloaded).unwrap();
    assert_eq!((down.state, down.here), (GameState::Both, true));
    assert_eq!(drive.calls(), calls);
    let other = Peer::new("row-other");
    let o = other.service(&drive, "Other");
    o.games(&[]).await.unwrap();
    o.remove_game(&key()).await.unwrap();
    assert_eq!(o.game_row(&[], &key(), RowChange::Removed), None);
    // A game never listed: its library row, here only.
    let fresh = Peer::new("row-fresh").service(&drive, "Fresh");
    let row = fresh.game_row(lib, &key(), RowChange::Unchanged).unwrap();
    assert_eq!(
        (row.state, row.title.as_str()),
        (GameState::LocalOnly, "My Game")
    );
    let unknown = Peer::new("row-unknown").service(&drive, "Unknown");
    assert_eq!(unknown.game_row(&[], &key(), RowChange::Unchanged), None);
}

#[tokio::test]
async fn the_status_counts_the_games_synced_and_a_sync_says_which_game_of_how_many() {
    let drive = FakeDrive::new();
    let pc = Peer::new("steps-pc");
    pc.save("game.sav", b"one");
    pc.dir.write("saves/gba/3c4d/game.sav", b"two");
    let library: Vec<GameRecord> = ["gba:1a2b", "gba:3c4d"]
        .iter()
        .map(|id| GameRecord {
            id: GameKey::parse(id).unwrap(),
            ..records(1).remove(0)
        })
        .collect();
    let s = pc.service(&drive, "PC");
    assert_eq!(s.status(ON).synced_games, 0);
    s.sync_all(&Prefs::default(), &library, None).await.unwrap();
    assert_eq!(
        s.status(ON).synced_games,
        2,
        "two games' saves in the index"
    );
    let steps: Vec<(Option<u32>, Option<u32>)> = pc
        .notices
        .lock()
        .iter()
        .filter_map(|n| match n {
            Notice::Progress(p) if p.phase == Phase::Syncing && p.game.is_some() => {
                Some((p.step, p.steps))
            }
            Notice::Progress(_)
            | Notice::Status
            | Notice::Conflict(_)
            | Notice::InUse(_)
            | Notice::Push(_)
            | Notice::OtherDevices(_) => None,
        })
        .collect();
    assert!(steps.contains(&(Some(1), Some(2))), "{steps:?}");
    assert!(steps.contains(&(Some(2), Some(2))), "{steps:?}");
    assert!(steps.iter().all(|(_, of)| *of == Some(2)), "{steps:?}");
    // Read again by a new run (the app started again): the index says the same.
    assert_eq!(pc.service(&drive, "PC").status(ON).synced_games, 2);
}

#[tokio::test]
async fn the_marker_is_claimed_told_and_taken_off_by_the_push() {
    let drive = FakeDrive::new();
    let pc = Peer::new("marker-pc");
    let deck = Peer::new("marker-deck");
    let prefs = Prefs::default();
    let s = pc.service(&drive, "PC");
    s.claim(&prefs, &key(), true).await.unwrap();
    let d = deck.service(&drive, "Deck");
    assert!(matches!(
        d.launch_check(&key()).await.unwrap(),
        InUse::Elsewhere { ref name, .. } if name == "PC"
    ));
    // Opened anyway (no G05 first): told on `cloud://in-use`.
    d.claim(&prefs, &key(), true).await.unwrap();
    assert!(deck
        .notices
        .lock()
        .iter()
        .any(|n| matches!(n, Notice::InUse(e) if e.id == key())));
    d.push_game(&prefs, &game()).await.unwrap();
    assert_eq!(s.launch_check(&key()).await.unwrap(), InUse::Free);
    // A heartbeat stopped before it starts claims nothing.
    let stop = AtomicBool::new(true);
    s.heartbeat(|| prefs, &key(), &stop).await;
    assert_eq!(d.launch_check(&key()).await.unwrap(), InUse::Free);
}

#[tokio::test]
async fn the_launch_check_is_one_drive_request_and_never_waits_for_a_running_sync() {
    // #188: the check before a game opens kept the press waiting behind a whole sync holding
    // the index (and resolved EmuDome's folder by a search each time). With the folder and this
    // device known, it answers at once in one request, while a run is busy on the game.
    let drive = FakeDrive::new();
    let pc = Peer::new("check-pc");
    let phone = Peer::new("check-phone");
    let prefs = Prefs::default();
    let s = pc.service(&drive, "PC");
    pc.save("game.sav", b"pc");
    s.push_game(&prefs, &game()).await.unwrap();
    // The phone synced once (its folder remembered), then the PC opened the game.
    let p = phone.service(&drive, "Phone");
    phone.save("slot1.state", b"phone");
    p.push_game(&prefs, &game()).await.unwrap();
    s.claim(&prefs, &key(), false).await.unwrap();

    let held = p.lock_area("gba:1a2b", "push", None).await.unwrap();
    let before = drive.calls();
    assert!(matches!(
        p.launch_check(&key()).await.unwrap(),
        InUse::Elsewhere { ref name, .. } if name == "PC"
    ));
    assert_eq!(drive.calls() - before, 1, "one request per launch check");
    drop(held);

    // This device's own marker (here), or none (free): still one request.
    let before = drive.calls();
    assert_eq!(s.launch_check(&key()).await.unwrap(), InUse::Here);
    assert_eq!(drive.calls() - before, 1);
    let other = GameKey::parse("gba:ffff").unwrap();
    let before = drive.calls();
    assert_eq!(p.launch_check(&other).await.unwrap(), InUse::Free);
    assert_eq!(drive.calls() - before, 1);
}

#[tokio::test]
async fn a_launch_check_that_cannot_answer_in_time_lets_the_game_open() {
    // A request that never answers is waited for only up to the check's limit: then the game
    // opens (the marker read at its start still tells, on `cloud://in-use`), and no failure is
    // kept for the status.
    let drive = FakeDrive::new();
    let pc = Peer::new("check-late");
    let s = pc.service(&drive, "PC");
    drive.hang_on(Some("find_tagged"));
    let answer = s
        .launch_check_within(&key(), std::time::Duration::from_millis(200))
        .await
        .unwrap();
    assert_eq!(answer, InUse::Free);
    assert_eq!(s.status(ON).error, None);
}

#[tokio::test]
async fn a_push_while_the_game_runs_keeps_it_pending_and_in_use_and_the_exit_push_finishes() {
    // Data survival for the background push (engineering rule 1): the phone goes to the
    // background with the game open, its flushed saves go up; the game stays pending and
    // marked in use here, and the push after its exit still sends what changed since.
    let drive = FakeDrive::new();
    let phone = Peer::new("running-phone");
    let pc = Peer::new("running-pc");
    let prefs = Prefs::default();
    let s = phone.service(&drive, "Phone");
    s.mark_pending(&key()).unwrap();
    s.claim(&prefs, &key(), true).await.unwrap();
    phone.save("game.sav", b"flushed");
    phone.save("auto.state", &[3u8; 64]);

    let out = s
        .push_running(&prefs, &game(), Moment::Background)
        .await
        .unwrap();
    assert_eq!(out.pushed.len(), 2);
    assert_eq!(s.status(ON).pending, vec![key()], "still pending");
    let p = pc.service(&drive, "PC");
    assert!(matches!(
        p.launch_check(&key()).await.unwrap(),
        InUse::Elsewhere { ref name, .. } if name == "Phone"
    ));
    let sav = drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "game.sav"])
        .unwrap();
    assert_eq!(drive.content(&sav.id).unwrap(), b"flushed");

    // Played on, then closed.
    phone.save("game.sav", b"at exit");
    let out = s.push_game(&prefs, &game()).await.unwrap();
    assert_eq!(out.pushed, vec!["gba/1a2b/game.sav".to_owned()]);
    assert!(s.status(ON).pending.is_empty());
    assert_eq!(p.launch_check(&key()).await.unwrap(), InUse::Free);
    p.pull_game(&prefs, &game()).await.unwrap();
    assert_eq!(pc.read("game.sav").unwrap(), b"at exit");
    assert_eq!(pc.read("auto.state").unwrap(), vec![3u8; 64]);
    assert_eq!(phone.read("game.sav").unwrap(), b"at exit");

    // The moment's setting off, waiting for Wi-Fi, or saves not synced: nothing moves.
    phone.save("game.sav", b"later");
    for (off, moment) in [
        (
            Prefs {
                background: false,
                ..prefs
            },
            Moment::Background,
        ),
        (
            Prefs {
                every: None,
                ..prefs
            },
            Moment::WhilePlaying,
        ),
        (
            Prefs {
                reach: Reach::Held,
                ..prefs
            },
            Moment::Background,
        ),
        (
            Prefs {
                saves: false,
                ..prefs
            },
            Moment::WhilePlaying,
        ),
    ] {
        assert!(s
            .push_running(&off, &game(), moment)
            .await
            .unwrap()
            .pushed
            .is_empty());
    }
    assert_eq!(drive.content(&sav.id).unwrap(), b"at exit");
    // The periodic push on: it goes up.
    s.push_running(&prefs, &game(), Moment::WhilePlaying)
        .await
        .unwrap();
    assert_eq!(drive.content(&sav.id).unwrap(), b"later");
}

#[tokio::test]
async fn a_push_while_the_game_runs_cut_off_at_any_call_loses_nothing() {
    for cut in 0..12 {
        let drive = FakeDrive::new();
        let phone = Peer::new(&format!("running-cut-{cut}"));
        let prefs = Prefs::default();
        let s = phone.service(&drive, "Phone");
        s.mark_pending(&key()).unwrap();
        phone.save("game.sav", b"flushed");
        phone.save("auto.state", &[5u8; 64]);
        drive.offline_after(Some(cut));
        let first = s.push_running(&prefs, &game(), Moment::Background).await;
        drive.offline_after(None);
        assert!(first.is_ok() || matches!(first, Err(SyncError::Offline(_))));
        assert_eq!(phone.read("game.sav").unwrap(), b"flushed");
        assert_eq!(phone.read("auto.state").unwrap(), vec![5u8; 64]);
        for (path, f) in drive.tree() {
            if !f.folder {
                let content = drive.content(&f.id).unwrap();
                assert!(
                    content == b"flushed" || content == vec![5u8; 64],
                    "{path}: half a file on Drive"
                );
            }
        }
        assert_eq!(s.status(ON).pending, vec![key()], "cut {cut}: pending");
        // The game closes; its push after exit sends everything.
        s.push_game(&prefs, &game()).await.unwrap();
        assert!(s.status(ON).pending.is_empty());
        let sav = drive
            .at(&["EmuDome", "Game Boy Advance", "My Game", "game.sav"])
            .unwrap();
        assert_eq!(drive.content(&sav.id).unwrap(), b"flushed");
        let state = drive
            .at(&["EmuDome", "Game Boy Advance", "My Game", "auto.state"])
            .unwrap();
        assert_eq!(drive.content(&state.id).unwrap(), vec![5u8; 64]);
    }
}

#[tokio::test]
async fn a_state_file_made_unreadable_after_it_was_read_is_never_written_over() {
    // Trello #178: read when the service starts, then made unreadable (a permission taken away,
    // a lock held elsewhere; here a folder in its place, which fails on every OS).
    let drive = FakeDrive::new();
    let pc = Peer::new("state-unreadable-later");
    let s = pc.service(&drive, "PC");
    s.mark_pending(&key()).unwrap();
    fs::remove_file(pc.dir.path("sync/state.json")).unwrap();
    fs::create_dir_all(pc.dir.path("sync/state.json/inside")).unwrap();
    assert!(matches!(
        s.mark_pending(&key()),
        Err(SyncError::IndexReadFailed(..))
    ));
    assert!(pc.dir.path("sync/state.json/inside").is_dir(), "untouched");
}

#[tokio::test]
async fn an_unreadable_state_file_is_never_written_over() {
    let drive = FakeDrive::new();
    let pc = Peer::new("state-unreadable");
    // A folder where the file should be: there, but not readable as a file.
    fs::create_dir_all(pc.dir.path("sync/state.json")).unwrap();
    let s = pc.service(&drive, "PC");
    assert!(matches!(
        s.mark_pending(&key()),
        Err(SyncError::IndexReadFailed(..))
    ));
    assert!(pc.dir.path("sync/state.json").is_dir());
    // Not valid JSON: set aside, started empty.
    let other = Peer::new("state-invalid");
    other.dir.write("sync/state.json", b"{ nope");
    let s = other.service(&drive, "PC");
    s.mark_pending(&key()).unwrap();
    assert!(other.dir.path("sync/state.json.unreadable").is_file());
    assert_eq!(s.status(ON).pending, vec![key()]);
    assert!(s.status(Flags::default()).account.is_none());
}

#[tokio::test]
async fn after_a_sign_in_the_folder_is_asked_chosen_renamed_and_shown() {
    let drive = FakeDrive::new();
    // The PC made the folder and published its list there.
    let pc = Peer::new("folder-pc");
    let s = pc.service(&drive, "PC");
    assert!(s.ask_folder().await, "nothing remembered yet");
    assert!(s.status(ON).choose_folder);
    let made = s.create_folder("  Giochi  ").await.unwrap();
    assert_eq!(made.name, "Giochi");
    assert!(made.url.ends_with(&made.id));
    assert!(!s.status(ON).choose_folder, "answered");
    s.sync_all(&Prefs::default(), &[], None).await.unwrap();
    assert_eq!(s.status(ON).folder, Some(made.clone()));
    assert!(drive.at(&["Giochi", "library"]).is_some());
    assert!(!s.ask_folder().await, "remembered");

    // The phone signs in: the PC's folder is offered, with the PC in it.
    let phone = Peer::new("folder-phone");
    let p = phone.service(&drive, "Phone");
    assert!(p.ask_folder().await);
    let found = p.folders().await.unwrap();
    assert_eq!(found.default_name, "EmuDome");
    let folders = found.folders;
    assert_eq!(folders.len(), 1);
    assert_eq!(folders[0].id, made.id);
    assert_eq!(folders[0].devices, vec!["PC".to_owned()]);
    assert!(!folders[0].current);
    let chosen = p.choose_folder(&made.id).await.unwrap();
    assert_eq!(chosen.id, made.id);
    assert!(p.folders().await.unwrap().folders[0].current);

    // Renamed from the phone: the PC shows Drive's name at its next run.
    p.rename_folder("Salvataggi").await.unwrap();
    assert_eq!(p.status(ON).folder.unwrap().name, "Salvataggi");
    s.sync_all(&Prefs::default(), &[], None).await.unwrap();
    assert_eq!(s.status(ON).folder.unwrap().name, "Salvataggi");
    assert!(p.rename_folder("   ").await.is_err(), "never an empty name");
    // Signed out: nothing of the account is shown.
    assert_eq!(s.status(Flags::default()).folder, None);
}

#[tokio::test]
async fn skipping_the_question_uses_the_folder_found_and_never_makes_a_second() {
    let drive = FakeDrive::new();
    let pc = Peer::new("folder-skip-pc");
    pc.save("game.sav", b"sav");
    let s = pc.service(&drive, "PC");
    s.mark_pending(&key()).unwrap();
    s.push_game(&Prefs::default(), &game()).await.unwrap();
    let phone = Peer::new("folder-skip-phone");
    let p = phone.service(&drive, "Phone");
    assert!(p.ask_folder().await);
    p.skip_folder().await;
    assert!(!p.status(ON).choose_folder);
    p.sync_all(&Prefs::default(), &[], None).await.unwrap();
    assert_eq!(phone.read("game.sav").unwrap(), b"sav");
    assert_eq!(
        p.status(ON).folder.map(|f| f.id),
        s.status(ON).folder.map(|f| f.id)
    );
    let roots: Vec<String> = drive
        .tree()
        .into_iter()
        .filter(|(_, f)| f.app_properties.contains_key(crate::root::TAG))
        .map(|(path, _)| path)
        .collect();
    assert_eq!(roots, vec!["EmuDome"]);
}

#[tokio::test]
async fn the_folder_shows_even_when_the_run_could_not_copy_it() {
    // A run copies the index's folder for the status only when nothing else holds the index;
    // another call holding it then (the account, the library list) left the folder unshown on
    // a phone that adopted the old `EmuDome` folder. The status reads it again.
    let drive = FakeDrive::new();
    let pc = Peer::new("folder-copy-pc");
    pc.save("game.sav", b"sav");
    let s = pc.service(&drive, "PC");
    s.mark_pending(&key()).unwrap();
    s.push_game(&Prefs::default(), &game()).await.unwrap();
    let shown = s.status(ON).folder.expect("the folder after a push");
    s.live.lock().folder = None;
    assert_eq!(s.status(ON).folder, Some(shown));
}

#[tokio::test]
async fn a_listing_before_the_folder_question_never_answers_it() {
    // Seen on a phone: right after the sign-in, the Cloud screen's game list found a test folder
    // and remembered it before the question was asked, so the question never showed and the sync
    // used that folder.
    let drive = FakeDrive::new();
    let pc = Peer::new("question-pc");
    pc.save("game.sav", b"pc");
    let s = pc.service(&drive, "PC");
    s.mark_pending(&key()).unwrap();
    s.push_game(&Prefs::default(), &game()).await.unwrap();
    let pc_sav = drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "game.sav"])
        .unwrap();

    let phone = Peer::new("question-phone");
    phone.save("game.sav", b"phone");
    let p = phone.service(&drive, "Phone");
    let rows = p.games(&[]).await.unwrap();
    assert!(rows.is_empty());
    assert_eq!(p.folders().await.unwrap().folders.len(), 1);
    assert_eq!(p.launch_check(&key()).await.unwrap(), InUse::Free);
    assert_eq!(p.status(ON).folder, None, "nothing remembered by a listing");
    assert_eq!(SyncIndex::open(&phone.dir.path("sync")).root(), None);
    assert!(p.ask_folder().await, "the question is asked");

    // While it is open, nothing moves either way, and the game stays pending.
    let prefs = Prefs::default();
    p.mark_pending(&key()).unwrap();
    assert!(p
        .push_game(&prefs, &game())
        .await
        .unwrap()
        .pushed
        .is_empty());
    assert!(p
        .push_running(&prefs, &game(), Moment::Background)
        .await
        .unwrap()
        .pushed
        .is_empty());
    assert!(p
        .pull_game(&prefs, &game())
        .await
        .unwrap()
        .pulled
        .is_empty());
    p.claim(&prefs, &key(), true).await.unwrap();
    p.sync_all(&prefs, &[], None).await.unwrap();
    assert_eq!(p.status(ON).pending, vec![key()]);
    assert_eq!(phone.read("game.sav").unwrap(), b"phone");
    assert_eq!(drive.content(&pc_sav.id).unwrap(), b"pc");
    assert_eq!(s.launch_check(&key()).await.unwrap(), InUse::Free);
    assert_eq!(p.status(ON).folder, None);

    // Answered with a folder of its own: the phone's save goes there, the PC's stays as it was.
    let made = p.create_folder("Telefono").await.unwrap();
    assert_eq!(p.push_pending(&prefs, &[game()], None).await.unwrap(), 1);
    assert!(p.status(ON).pending.is_empty());
    let phone_sav = drive
        .at(&["Telefono", "Game Boy Advance", "My Game", "game.sav"])
        .unwrap();
    assert_eq!(drive.content(&phone_sav.id).unwrap(), b"phone");
    assert_eq!(drive.content(&pc_sav.id).unwrap(), b"pc");
    assert_eq!(p.status(ON).folder.map(|f| f.id), Some(made.id));
}

#[tokio::test]
async fn a_question_left_open_is_asked_again_at_the_next_start() {
    let drive = FakeDrive::new();
    let phone = Peer::new("question-again");
    let p = phone.service(&drive, "Phone");
    assert!(p.ask_folder().await);
    drop(p);
    // The app closed with the question open, and starts again with the sign-in kept.
    let p = phone.service(&drive, "Phone");
    assert!(p.ask_folder_at_start().await);
    assert!(p.status(ON).choose_folder);
    p.skip_folder().await;
    assert!(!p.status(ON).choose_folder);
    assert!(
        p.status(ON).folder.is_some(),
        "skipping remembers the folder EmuDome uses"
    );
    let p = phone.service(&drive, "Phone");
    assert!(!p.ask_folder_at_start().await, "answered");

    // A device that synced before folders were remembered is not asked: it adopts its folder.
    let old = Peer::new("question-old");
    let index = SyncIndex::open(&old.dir.path("sync"));
    index
        .set(
            "gba/1a2b/game.sav",
            crate::index::Entry {
                id: "x".into(),
                md5: "aa".into(),
                modified: 1,
                size: 1,
            },
        )
        .unwrap();
    drop(index);
    assert!(!old.service(&drive, "Old").ask_folder_at_start().await);
}

// ---- The X: a transfer the user stops ----

/// Every file under `dir` (relative path → bytes), for «nothing changed here».
fn files_under(dir: &std::path::Path) -> std::collections::BTreeMap<String, Vec<u8>> {
    let mut out = std::collections::BTreeMap::new();
    let mut todo = vec![dir.to_path_buf()];
    while let Some(d) = todo.pop() {
        for e in fs::read_dir(&d).into_iter().flatten().flatten() {
            let p = e.path();
            if p.is_dir() {
                todo.push(p);
            } else {
                let rel = p.strip_prefix(dir).unwrap().to_string_lossy().into_owned();
                out.insert(rel, fs::read(&p).unwrap());
            }
        }
    }
    out
}

#[tokio::test]
async fn a_stopped_upload_leaves_no_game_file_on_drive_and_the_index_as_it_was() {
    // Stopped as it starts (waiting for its turn) and as its file is read: either way no file
    // on Drive, no failure in the status, the index untouched; «Carica» again goes through.
    for at in [1, 2] {
        let drive = FakeDrive::new();
        let pc = Peer::new(&format!("stop-upload-{at}"));
        pc.dir.write("roms/My Game.gba", &[3u8; 4096]);
        let rec = record(&pc.dir.path("roms/My Game.gba"));
        pc.save("game.sav", b"pc");
        let s = pc.stopping(&drive, Phase::Uploading, at);
        s.push_game(&Prefs::default(), &game()).await.unwrap();
        let index = files_under(&pc.dir.path("sync"));
        let on_drive = drive.tree().len();

        let stopped = s.upload_game(&rec, source(&rec)).await;
        assert_eq!(stopped, Err(SyncError::Cancelled), "stopped at notice {at}");
        assert!(drive
            .at(&["EmuDome", "games", "Game Boy Advance", "My Game.gba"])
            .is_none());
        assert!(
            drive
                .tree()
                .iter()
                .all(|(p, f)| f.folder || !p.contains("games")),
            "no game file on Drive"
        );
        assert!(drive.tree().len() <= on_drive + 2, "at most its folders");
        assert_eq!(files_under(&pc.dir.path("sync")), index, "index unchanged");
        assert_eq!(s.status(ON).error, None, "a stop is no failure");
        assert!(!s.status(ON).syncing);
        assert!(!s.cancel(Some(&key())), "nothing left to stop");

        s.upload_game(&rec, source(&rec)).await.unwrap();
        let up = drive
            .at(&["EmuDome", "games", "Game Boy Advance", "My Game.gba"])
            .unwrap();
        assert_eq!(drive.content(&up.id).unwrap(), vec![3u8; 4096]);
        // The progress named the game and went to the end.
        let last = pc
            .notices
            .lock()
            .iter()
            .filter_map(|n| match n {
                Notice::Progress(p) if p.phase == Phase::Uploading => Some(p.clone()),
                Notice::Progress(_)
                | Notice::Status
                | Notice::Conflict(_)
                | Notice::InUse(_)
                | Notice::Push(_)
                | Notice::OtherDevices(_) => None,
            })
            .next_back()
            .unwrap();
        assert_eq!(last.title.as_deref(), Some("My Game"));
        assert_eq!((last.done, last.total), (4096, 4096));
    }
}

#[tokio::test]
async fn a_stopped_download_leaves_no_file_here_and_nothing_for_the_library() {
    let drive = FakeDrive::new();
    let pc = Peer::new("stop-download-pc");
    pc.dir.write("roms/My Game.gba", &[3u8; 4096]);
    let rec = record(&pc.dir.path("roms/My Game.gba"));
    pc.service(&drive, "PC")
        .upload_game(&rec, source(&rec))
        .await
        .unwrap();

    // Stopped as the stream ends: the temporary file goes, nothing is renamed into place.
    let deck = Peer::new("stop-download-deck");
    let d = deck.stopping(&drive, Phase::Downloading, 2);
    let stopped = d.download_game(&key()).await;
    assert_eq!(stopped, Err(SyncError::Cancelled));
    assert!(
        files_under(&deck.dir.path("games")).is_empty(),
        "{:?}",
        files_under(&deck.dir.path("games")).keys()
    );
    assert_eq!(d.status(ON).error, None);
    assert!(!d.status(ON).syncing);
    // Stopped before it starts: the same.
    let other = Peer::new("stop-download-early");
    let e = other.stopping(&drive, Phase::Downloading, 1);
    assert_eq!(e.download_game(&key()).await, Err(SyncError::Cancelled));
    assert!(files_under(&other.dir.path("games")).is_empty());
    // Asked again, it comes down whole.
    let path = d.download_game(&key()).await.unwrap();
    assert_eq!(fs::read(path).unwrap(), vec![3u8; 4096]);
}

#[test]
fn a_download_needs_its_size_and_the_margin_and_the_edge_fits() {
    assert_eq!(missing_room(0, 0), Some(DOWNLOAD_MARGIN));
    assert_eq!(
        missing_room(1000, DOWNLOAD_MARGIN + 999),
        Some(DOWNLOAD_MARGIN + 1000)
    );
    assert_eq!(missing_room(1000, DOWNLOAD_MARGIN + 1000), None);
    assert_eq!(missing_room(1000, u64::MAX), None);
    // A size at the top of the range does not wrap around into a small need.
    assert_eq!(missing_room(u64::MAX, u64::MAX - 1), Some(u64::MAX));
}

#[tokio::test]
async fn a_download_with_no_room_is_refused_before_any_request_and_leaves_nothing() {
    let drive = FakeDrive::new();
    let pc = Peer::new("no-room-pc");
    pc.dir.write("roms/My Game.gba", &[3u8; 4096]);
    let rec = record(&pc.dir.path("roms/My Game.gba"));
    pc.service(&drive, "PC")
        .upload_game(&rec, source(&rec))
        .await
        .unwrap();

    let deck = Peer::new("no-room-deck");
    let room = |free: Option<u64>| -> FreeSpace { Arc::new(move |_| free) };
    let downloads = drive.calls_of("download");
    let d = deck
        .service(&drive, "Deck")
        .with_free_space(room(Some(DOWNLOAD_MARGIN + 4095)));
    let refused = d.download_game(&key()).await;
    assert_eq!(
        refused,
        Err(SyncError::NoRoom {
            needed: DOWNLOAD_MARGIN + 4096,
            free: DOWNLOAD_MARGIN + 4095
        })
    );
    assert_eq!(drive.calls_of("download"), downloads, "no file requested");
    assert!(
        files_under(&deck.dir.path("games")).is_empty(),
        "{:?}",
        files_under(&deck.dir.path("games")).keys()
    );
    assert!(!d.status(ON).syncing);
    assert_eq!(
        d.status(ON).error,
        Some(emudome_core::ErrorCode::CloudDownloadNoRoom {
            needed: DOWNLOAD_MARGIN + 4096,
            free: DOWNLOAD_MARGIN + 4095
        })
    );

    // Exactly enough: it comes down whole.
    let enough = deck
        .service(&drive, "Deck")
        .with_free_space(room(Some(DOWNLOAD_MARGIN + 4096)));
    let path = enough.download_game(&key()).await.unwrap();
    assert_eq!(fs::read(path).unwrap(), vec![3u8; 4096]);

    // A disk the system cannot read never stops a download.
    let unknown = Peer::new("no-room-unknown");
    let u = unknown
        .service(&drive, "Unknown")
        .with_free_space(room(None));
    let path = u.download_game(&key()).await.unwrap();
    assert_eq!(fs::read(path).unwrap(), vec![3u8; 4096]);
}

#[tokio::test]
async fn a_stopped_sync_moves_nothing_more_keeps_the_game_pending_and_the_index() {
    let drive = FakeDrive::new();
    let pc = Peer::new("stop-sync");
    pc.dir.write("roms/My Game.gba", &[3u8; 64]);
    let library = [record(&pc.dir.path("roms/My Game.gba"))];
    pc.save("game.sav", b"first");
    // Stopped as it reaches the game (notice 1 is the sync's start, 2 the game's).
    let s = pc.stopping(&drive, Phase::Syncing, 2);
    let stopped = s.sync_all(&Prefs::default(), &library, None).await;
    assert_eq!(stopped, Err(SyncError::Cancelled));
    assert!(drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "game.sav"])
        .is_none());
    assert_eq!(s.status(ON).last_sync, None, "not a sync that went through");
    assert_eq!(s.status(ON).error, None);
    assert!(!s.cancel(None));

    // Through, then a change stopped before its file: Drive and the index stay as they were,
    // and the game stays pending.
    s.sync_all(&Prefs::default(), &library, None).await.unwrap();
    let sav = drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "game.sav"])
        .unwrap();
    let last = s.status(ON).last_sync;
    assert!(last.is_some());
    let again = pc.stopping(&drive, Phase::Syncing, 2);
    pc.save("game.sav", b"second");
    again.mark_pending(&key()).unwrap();
    let index = files_under(&pc.dir.path("sync"));
    assert_eq!(
        again.sync_all(&Prefs::default(), &library, None).await,
        Err(SyncError::Cancelled)
    );
    assert_eq!(drive.content(&sav.id).unwrap(), b"first");
    assert_eq!(pc.read("game.sav").unwrap(), b"second");
    assert_eq!(again.status(ON).pending, vec![key()]);
    let after = files_under(&pc.dir.path("sync"));
    assert_eq!(
        after.get("index.json"),
        index.get("index.json"),
        "index unchanged"
    );
    assert_eq!(again.status(ON).last_sync, last);
    // «Sincronizza ora» again: it goes through.
    again
        .sync_all(&Prefs::default(), &library, None)
        .await
        .unwrap();
    assert_eq!(drive.content(&sav.id).unwrap(), b"second");
    assert!(again.status(ON).pending.is_empty());
}

#[tokio::test]
async fn the_games_on_drive_answer_while_a_game_is_busy_and_never_wait_forever() {
    // The list read while «Sincronizza ora» or a push runs (the cause of a list loading for
    // minutes): it answers without waiting for the run.
    let drive = FakeDrive::new();
    let pc = Peer::new("list-while-sync");
    pc.dir.write("roms/My Game.gba", &[3u8; 64]);
    let rec = record(&pc.dir.path("roms/My Game.gba"));
    pc.save("game.sav", b"pc");
    let s = pc.service(&drive, "PC");
    s.push_game(&Prefs::default(), &game()).await.unwrap();
    let held = s.lock_area("gba:1a2b", "push", None).await.unwrap();
    let rows = s
        .games_within(
            std::slice::from_ref(&rec),
            std::time::Duration::from_secs(5),
        )
        .await
        .unwrap();
    assert_eq!(rows.len(), 1);
    assert!(rows[0].saves_on_drive);
    drop(held);

    // A request that never answers is waited for only up to the limit: then the list fails
    // with its own code, and the status keeps it for «Riprova».
    let fresh = pc.service(&drive, "PC");
    drive.hang_on(Some("find_tagged"));
    let late = fresh
        .games_within(&[], std::time::Duration::from_millis(200))
        .await;
    assert!(matches!(late, Err(SyncError::TimedOut(_))), "{late:?}");
    drive.hang_on(None);
    assert_eq!(
        fresh.status(ON).error,
        Some(emudome_core::ErrorCode::CloudTimedOut)
    );
    assert!(fresh.games(&[]).await.is_ok());
}

// ---- After the close (#195) ----

/// The `cloud://push` states told for `game` so far.
fn push_states(peer: &Peer) -> Vec<PushState> {
    peer.notices
        .lock()
        .iter()
        .filter_map(|n| match n {
            Notice::Push(p) if p.id == key() && p.title == "My Game" => Some(p.state.clone()),
            Notice::Push(_)
            | Notice::Status
            | Notice::Progress(_)
            | Notice::Conflict(_)
            | Notice::InUse(_)
            | Notice::OtherDevices(_) => None,
        })
        .collect()
}

#[tokio::test]
async fn a_push_after_exit_is_told_and_another_device_waits_then_finds_it_free() {
    let drive = FakeDrive::new();
    let pc = Peer::new("after-pc");
    let phone = Peer::new("after-phone");
    let prefs = Prefs::default();
    let s = pc.service(&drive, "PC");
    s.claim(&prefs, &key(), true).await.unwrap();
    pc.save("game.sav", b"played");
    s.mark_pending(&key()).unwrap();
    s.push_after_exit(&prefs, &game()).await.unwrap();
    assert_eq!(push_states(&pc), vec![PushState::Started, PushState::Done]);
    assert!(s.status(ON).pending.is_empty());
    let p = phone.service(&drive, "Phone");
    assert_eq!(p.launch_check(&key()).await.unwrap(), InUse::Free);
    // A pending push at start is not the bar's: nothing told.
    pc.save("game.sav", b"again");
    s.mark_pending(&key()).unwrap();
    s.push_game(&prefs, &game()).await.unwrap();
    assert_eq!(push_states(&pc).len(), 2);
}

#[tokio::test]
async fn a_push_after_exit_that_fails_is_told_marks_not_uploaded_and_riprova_clears_it() {
    let drive = FakeDrive::new();
    let pc = Peer::new("fail-pc");
    let phone = Peer::new("fail-phone");
    let prefs = Prefs::default();
    let s = pc.service(&drive, "PC");
    s.claim(&prefs, &key(), true).await.unwrap();
    pc.save("game.sav", b"played");
    s.mark_pending(&key()).unwrap();
    drive.set_limit(Some(1));
    assert!(s.push_after_exit(&prefs, &game()).await.is_err());
    let states = push_states(&pc);
    assert!(
        matches!(
            states.as_slice(),
            [
                PushState::Started,
                PushState::Failed {
                    error: emudome_core::ErrorCode::CloudQuotaFull { .. }
                }
            ]
        ),
        "{states:?}"
    );
    assert_eq!(s.status(ON).pending, vec![key()], "still pending");
    let p = phone.service(&drive, "Phone");
    assert!(matches!(
        p.launch_check(&key()).await.unwrap(),
        InUse::NotUploaded { ref name, .. } if name == "PC"
    ));
    // «Riprova» once there is room: told, pushed, the marker gone.
    drive.set_limit(None);
    s.push_again(&prefs, &game()).await.unwrap();
    assert_eq!(push_states(&pc).last(), Some(&PushState::Done));
    assert!(s.status(ON).pending.is_empty());
    assert_eq!(p.launch_check(&key()).await.unwrap(), InUse::Free);
    assert_eq!(pc.read("game.sav").unwrap(), b"played");
}

#[tokio::test]
async fn a_save_that_did_not_go_after_exit_keeps_the_game_pending() {
    let drive = FakeDrive::new();
    let pc = Peer::new("changed-pc");
    let phone = Peer::new("changed-phone");
    let prefs = Prefs::default();
    let s = pc.service(&drive, "PC");
    pc.save("game.sav", b"first");
    s.push_game(&prefs, &game()).await.unwrap();
    let sav = drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "game.sav"])
        .unwrap();
    s.claim(&prefs, &key(), true).await.unwrap();
    pc.save("game.sav", b"played");
    s.mark_pending(&key()).unwrap();
    // Another device's push lands between the plan and the upload.
    drive.change_before_get(&sav.id, b"elsewhere");
    let e = s.push_after_exit(&prefs, &game()).await.unwrap_err();
    assert_eq!(e, SyncError::ChangedWhileSending);
    assert_eq!(drive.content(&sav.id).unwrap(), b"elsewhere");
    assert_eq!(s.status(ON).pending, vec![key()], "still pending");
    assert!(matches!(
        push_states(&pc).last(),
        Some(PushState::Failed {
            error: emudome_core::ErrorCode::CloudSendIncomplete
        })
    ));
    let p = phone.service(&drive, "Phone");
    assert!(matches!(
        p.launch_check(&key()).await.unwrap(),
        InUse::NotUploaded { ref name, .. } if name == "PC"
    ));
}

#[tokio::test]
async fn a_push_left_for_later_by_the_settings_marks_not_uploaded_until_a_sync() {
    let drive = FakeDrive::new();
    let pc = Peer::new("later-pc");
    let phone = Peer::new("later-phone");
    pc.dir.write("roms/My Game.gba", &[3u8; 64]);
    let library = [record(&pc.dir.path("roms/My Game.gba"))];
    let s = pc.service(&drive, "PC");
    // Pushed once before (its folder on Drive), then played with the push after exit off.
    pc.save("game.sav", b"first");
    s.push_game(&Prefs::default(), &game()).await.unwrap();
    let off = Prefs {
        push: false,
        ..Prefs::default()
    };
    s.claim(&off, &key(), true).await.unwrap();
    pc.save("game.sav", b"played");
    s.mark_pending(&key()).unwrap();
    s.push_after_exit(&off, &game()).await.unwrap();
    assert!(push_states(&pc).is_empty(), "no bar: nothing ran");
    let p = phone.service(&drive, "Phone");
    assert!(matches!(
        p.launch_check(&key()).await.unwrap(),
        InUse::NotUploaded { ref name, .. } if name == "PC"
    ));
    // Waiting for Wi-Fi: the same.
    let mobile = Prefs {
        reach: Reach::Held,
        ..Prefs::default()
    };
    s.push_after_exit(&mobile, &game()).await.unwrap();
    assert!(matches!(
        p.launch_check(&key()).await.unwrap(),
        InUse::NotUploaded { .. }
    ));
    // «Sincronizza ora» sends it: the marker goes with the pending entry.
    s.sync_all(&off, &library, None).await.unwrap();
    assert!(s.status(ON).pending.is_empty());
    assert_eq!(p.launch_check(&key()).await.unwrap(), InUse::Free);
}

#[tokio::test]
async fn a_sync_that_sends_a_game_takes_off_this_devices_marker_even_when_not_pending() {
    // #407: this device's «not uploaded» marker outlived later syncs that sent the game,
    // because «Sincronizza ora» took it off only for a game still on the pending list.
    let drive = FakeDrive::new();
    let pc = Peer::new("notpending-pc");
    let phone = Peer::new("notpending-phone");
    pc.dir.write("roms/My Game.gba", &[3u8; 64]);
    let library = [record(&pc.dir.path("roms/My Game.gba"))];
    let s = pc.service(&drive, "PC");
    pc.save("game.sav", b"first");
    s.push_game(&Prefs::default(), &game()).await.unwrap();
    let off = Prefs {
        push: false,
        ..Prefs::default()
    };
    s.claim(&off, &key(), true).await.unwrap();
    pc.save("game.sav", b"played");
    s.mark_pending(&key()).unwrap();
    s.push_after_exit(&off, &game()).await.unwrap();
    // The pending entry gone while the marker stays (the saves' sync turned off for a while).
    let no_saves = Prefs {
        saves: false,
        ..Prefs::default()
    };
    s.push_game(&no_saves, &game()).await.unwrap();
    assert!(s.status(ON).pending.is_empty());
    let p = phone.service(&drive, "Phone");
    assert!(matches!(
        p.launch_check(&key()).await.unwrap(),
        InUse::NotUploaded { ref name, .. } if name == "PC"
    ));
    // «Sincronizza ora» sends the saves: the marker saying they did not go up goes too.
    s.sync_all(&Prefs::default(), &library, None).await.unwrap();
    assert_eq!(p.launch_check(&key()).await.unwrap(), InUse::Free);
    // A sync of a game whose folder holds no marker of this device asks Drive nothing more.
    let gets = drive.calls_of("get");
    s.sync_all(&Prefs::default(), &library, None).await.unwrap();
    assert_eq!(
        drive.calls_of("get"),
        gets,
        "no marker read for the release"
    );
}

#[tokio::test]
async fn a_sync_says_how_many_files_went_each_way_and_nothing_when_it_moved_none() {
    let drive = FakeDrive::new();
    let pc = Peer::new("moved-pc");
    let deck = Peer::new("moved-deck");
    let library = [record(&pc.dir.path("roms/My Game.gba"))];
    pc.save("game.sav", b"played");
    let moved = pc
        .service(&drive, "PC")
        .sync_all(&Prefs::default(), &library, None)
        .await
        .unwrap();
    assert!(moved.uploaded >= 1, "the save went up: {moved:?}");
    assert_eq!(moved.downloaded, 0);
    let again = pc
        .service(&drive, "PC")
        .sync_all(&Prefs::default(), &library, None)
        .await
        .unwrap();
    assert!(again.is_empty(), "nothing changed: {again:?}");
    let deck_library = [record(&deck.dir.path("roms/My Game.gba"))];
    let pulled = deck
        .service(&drive, "Deck")
        .sync_all(&Prefs::default(), &deck_library, None)
        .await
        .unwrap();
    assert!(pulled.downloaded >= 1, "the save came down: {pulled:?}");
}

// ---- What «Attività» is told ----

/// A service that also keeps what it tells «Attività».
fn logged(peer: &Peer, drive: &FakeDrive) -> (CloudService<FakeDrive>, Arc<Mutex<Vec<Activity>>>) {
    let seen: Arc<Mutex<Vec<Activity>>> = Arc::default();
    let keep = seen.clone();
    let service = peer
        .service(drive, "PC")
        .with_activity(Arc::new(move |a| keep.lock().push(a)));
    (service, seen)
}

/// What moved or failed since the last look, without the «worked» of each run that went through.
fn lines(seen: &Mutex<Vec<Activity>>) -> Vec<Activity> {
    std::mem::take(&mut *seen.lock())
        .into_iter()
        .filter(|a| *a != Activity::Worked)
        .collect()
}

fn moved_saves(uploaded: u32, downloaded: u32) -> Activity {
    Activity::Saves {
        game: key(),
        title: "My Game".into(),
        uploaded,
        downloaded,
    }
}

#[tokio::test]
async fn a_push_after_exit_and_a_pull_tell_activity_what_moved() {
    let drive = FakeDrive::new();
    let pc = Peer::new("activity-pc");
    let deck = Peer::new("activity-deck");
    let prefs = Prefs::default();
    pc.save("game.sav", b"played");
    let (s, seen) = logged(&pc, &drive);
    s.push_after_exit(&prefs, &game()).await.unwrap();
    assert_eq!(lines(&seen), vec![moved_saves(1, 0)]);
    // Nothing changed: no line.
    s.push_after_exit(&prefs, &game()).await.unwrap();
    assert_eq!(lines(&seen), vec![]);
    let (s, seen) = logged(&deck, &drive);
    s.pull_game(&prefs, &game()).await.unwrap();
    assert_eq!(lines(&seen), vec![moved_saves(0, 1)]);
}

/// The settings file's keys and values, without its layout's number.
fn settings_of(path: &std::path::Path) -> serde_json::Value {
    let mut file: serde_json::Value = serde_json::from_slice(&fs::read(path).unwrap()).unwrap();
    file.as_object_mut().unwrap().remove("$schema");
    file
}

fn kept_locally(peer: &Peer) -> Vec<serde_json::Value> {
    fs::read_dir(peer.dir.path("settings/conflicts"))
        .map(|folders| {
            folders
                .flatten()
                .map(|d| settings_of(&d.path().join("global.json")))
                .collect()
        })
        .unwrap_or_default()
}

#[tokio::test]
async fn a_new_devices_first_settings_do_not_replace_the_ones_on_drive() {
    let drive = FakeDrive::new();
    let pc = Peer::new("settings-first-pc");
    let phone = Peer::new("settings-first-phone");
    let prefs = Prefs::default();
    let (a, b) = (pc.service(&drive, "PC"), phone.service(&drive, "Phone"));
    let global = "settings/global.json";
    pc.dir
        .write(global, br#"{"general.lang":"en","video.filter":"sharp"}"#);
    a.sync_all(&prefs, &[], None).await.unwrap();

    // The first run's choice of language writes a newer file before the sign-in.
    phone.dir.write(global, br#"{"general.lang":"it"}"#);
    b.sync_all(&prefs, &[], None).await.unwrap();

    let drives = serde_json::json!({"general.lang": "en", "video.filter": "sharp"});
    assert_eq!(settings_of(&phone.dir.path(global)), drives);
    assert_eq!(
        kept_locally(&phone),
        [serde_json::json!({"general.lang": "it"})]
    );
    a.sync_all(&prefs, &[], None).await.unwrap();
    assert_eq!(settings_of(&pc.dir.path(global)), drives);
}

#[tokio::test]
async fn settings_changed_on_two_devices_are_merged_key_by_key() {
    let drive = FakeDrive::new();
    let pc = Peer::new("settings-merge-pc");
    let deck = Peer::new("settings-merge-deck");
    let prefs = Prefs::default();
    let (a, b) = (pc.service(&drive, "PC"), deck.service(&drive, "Deck"));
    let global = "settings/global.json";
    pc.dir.write(global, br#"{"one":1,"two":1}"#);
    a.sync_all(&prefs, &[], None).await.unwrap();
    b.sync_all(&prefs, &[], None).await.unwrap();

    // A key each.
    pc.dir.write(global, br#"{"one":22,"two":1}"#);
    a.sync_all(&prefs, &[], None).await.unwrap();
    deck.dir.write(global, br#"{"one":1,"two":333}"#);
    b.sync_all(&prefs, &[], None).await.unwrap();
    let both = serde_json::json!({"one": 22, "two": 333});
    assert_eq!(settings_of(&deck.dir.path(global)), both);
    a.sync_all(&prefs, &[], None).await.unwrap();
    assert_eq!(settings_of(&pc.dir.path(global)), both);

    // The same key: Drive's value, the other kept here.
    pc.dir.write(global, br#"{"one":4444,"two":333}"#);
    a.sync_all(&prefs, &[], None).await.unwrap();
    deck.dir.write(global, br#"{"one":55555,"two":333}"#);
    b.sync_all(&prefs, &[], None).await.unwrap();
    let drives = serde_json::json!({"one": 4444, "two": 333});
    assert_eq!(settings_of(&deck.dir.path(global)), drives);
    assert!(kept_locally(&deck).contains(&serde_json::json!({"one": 55555, "two": 333})));
}

#[tokio::test]
async fn settings_conflict_copies_keep_only_the_newest_few_of_each_file() {
    let drive = FakeDrive::new();
    let pc = Peer::new("settings-trim-pc");
    let deck = Peer::new("settings-trim-deck");
    let prefs = Prefs::default();
    let (a, b) = (pc.service(&drive, "PC"), deck.service(&drive, "Deck"));
    let global = "settings/global.json";
    pc.dir.write(global, br#"{"one":0}"#);
    a.sync_all(&prefs, &[], None).await.unwrap();
    b.sync_all(&prefs, &[], None).await.unwrap();
    // Older copies, as earlier merges left them: of this file and of another one.
    for stamp in 1..=7 {
        deck.dir.write(
            &format!("settings/conflicts/{stamp}-Deck/global.json"),
            format!(r#"{{"one":{stamp}}}"#).as_bytes(),
        );
    }
    deck.dir
        .write("settings/conflicts/1-Deck/console/gba.json", b"{}");

    pc.dir.write(global, br#"{"one":100}"#);
    a.sync_all(&prefs, &[], None).await.unwrap();
    deck.dir.write(global, br#"{"one":200}"#);
    b.sync_all(&prefs, &[], None).await.unwrap();

    let kept = |p: &str| deck.dir.path(&format!("settings/conflicts/{p}")).exists();
    // The one just made and the four newest before it.
    for stamp in 4..=7 {
        assert!(kept(&format!("{stamp}-Deck/global.json")), "{stamp}");
    }
    for stamp in 2..=3 {
        assert!(!kept(&format!("{stamp}-Deck")), "{stamp}: file and folder");
    }
    assert!(!kept("1-Deck/global.json"));
    assert!(kept("1-Deck/console/gba.json"), "another file's copy stays");
    let copies = fs::read_dir(deck.dir.path("settings/conflicts"))
        .unwrap()
        .flatten()
        .filter(|d| d.path().join("global.json").is_file())
        .count();
    assert_eq!(copies, 5);
}

#[tokio::test]
async fn a_sync_tells_activity_the_settings_and_each_game_even_one_only_on_drive() {
    let drive = FakeDrive::new();
    let pc = Peer::new("activity-sync-pc");
    let deck = Peer::new("activity-sync-deck");
    let prefs = Prefs::default();
    pc.save("game.sav", b"played");
    pc.dir.write("settings/global.json", b"{}");
    let library = [record(&pc.dir.path("roms/My Game.gba"))];
    let (s, seen) = logged(&pc, &drive);
    s.sync_all(&prefs, &library, None).await.unwrap();
    let settings = |uploaded, downloaded| Activity::Settings {
        uploaded,
        downloaded,
    };
    assert_eq!(lines(&seen), vec![settings(1, 0), moved_saves(1, 0)]);
    // Not in this device's library: named by its folder on Drive, not by its key.
    let (s, seen) = logged(&deck, &drive);
    s.sync_all(&prefs, &[], None).await.unwrap();
    assert_eq!(lines(&seen), vec![settings(0, 1), moved_saves(0, 1)]);
}

#[tokio::test]
async fn a_sync_that_cannot_reach_drive_tells_activity_and_the_exit_push_does_not() {
    let drive = FakeDrive::new();
    let pc = Peer::new("activity-offline");
    let prefs = Prefs::default();
    pc.save("game.sav", b"played");
    let library = [record(&pc.dir.path("roms/My Game.gba"))];
    let (s, seen) = logged(&pc, &drive);
    drive.offline_after(Some(0));
    assert!(s.sync_all(&prefs, &library, None).await.is_err());
    let unreachable = Activity::Failed(SyncProblem::Unreachable);
    assert_eq!(lines(&seen), vec![unreachable]);
    // A push after exit that fails has its own notice.
    assert!(s.push_after_exit(&prefs, &game()).await.is_err());
    assert_eq!(lines(&seen), vec![]);
    drive.offline_after(None);
    retry(&s, None, prefs, later()).await.unwrap();
    assert!(seen.lock().contains(&Activity::Worked));
}

#[tokio::test]
async fn gioca_senza_aspettare_skips_the_next_pull_only() {
    let drive = FakeDrive::new();
    let pc = Peer::new("skipnext-pc");
    let deck = Peer::new("skipnext-deck");
    let prefs = Prefs::default();
    pc.save("game.sav", b"pc");
    pc.service(&drive, "PC")
        .push_game(&prefs, &game())
        .await
        .unwrap();
    let d = deck.service(&drive, "Deck");
    d.skip_next_pull(&key());
    assert!(d
        .pull_game(&prefs, &game())
        .await
        .unwrap()
        .pulled
        .is_empty());
    assert_eq!(deck.read("game.sav"), None);
    // The next launch pulls as usual.
    assert_eq!(d.pull_game(&prefs, &game()).await.unwrap().pulled.len(), 1);
    assert_eq!(deck.read("game.sav").unwrap(), b"pc");
}

#[tokio::test]
async fn the_other_devices_play_time_is_told_without_this_devices_own_list() {
    let drive = FakeDrive::new();
    let prefs = Prefs::default();
    // The phone's earlier install played the game and published its list.
    let old = Peer::new("elsewhere-old");
    old.save("game.sav", b"sav");
    let rom = old.dir.path("roms/game.gba");
    old.dir.write("roms/game.gba", b"rom");
    let mut played = record(&rom);
    played.play_time_secs = 7_200;
    played.last_played = Some(5_000);
    old.service(&drive, "Galaxy A71")
        .sync_all(&prefs, std::slice::from_ref(&played), None)
        .await
        .unwrap();
    // The new install (another device id) publishes its own list too, then reads the others.
    let new = Peer::new("elsewhere-new");
    let s = new.service(&drive, "Galaxy A71");
    let mut fresh = record(&rom);
    fresh.play_time_secs = 30;
    s.sync_all(&prefs, std::slice::from_ref(&fresh), None)
        .await
        .unwrap();
    new.notices.lock().clear();
    s.read_other_devices().await.unwrap();
    let told: Vec<_> = new
        .notices
        .lock()
        .iter()
        .filter_map(|n| match n {
            Notice::OtherDevices(o) => Some(o.clone()),
            Notice::Status
            | Notice::Progress(_)
            | Notice::Conflict(_)
            | Notice::InUse(_)
            | Notice::Push(_) => None,
        })
        .collect();
    assert_eq!(told.len(), 1);
    let others = &told[0];
    assert_eq!(
        others.present.len(),
        1,
        "only the earlier install: {others:?}"
    );
    assert_eq!(others.read.len(), 1);
    let device = &others.read[0];
    assert_eq!(device.device, "Galaxy A71");
    assert_eq!(device.games.len(), 1);
    assert_eq!(device.games[0].id, key());
    assert_eq!(device.games[0].play_time_secs, 7_200);
    assert_eq!(device.games[0].last_played, Some(5_000));
}

// ---- The index and the games' locks (#249): a push of one game never holds up another ----

fn other_key() -> GameKey {
    GameKey::parse("gba:3c4d").unwrap()
}

fn other_game() -> GameRef {
    GameRef {
        key: other_key(),
        title: "Other Game".into(),
        play_time: None,
    }
}

fn index_on_disk(peer: &Peer) -> serde_json::Value {
    serde_json::from_slice(&fs::read(peer.dir.path("sync/index.json")).unwrap()).unwrap()
}

#[tokio::test]
async fn a_push_of_one_game_hanging_in_the_network_does_not_delay_the_pull_of_another() {
    let drive = FakeDrive::new();
    let pc = Peer::new("lock-other-pc");
    let deck = Peer::new("lock-other-deck");
    let prefs = Prefs::default();
    // Game A is on Drive from the PC; the deck has not seen it yet.
    pc.save("game.sav", b"a-1");
    pc.service(&drive, "PC")
        .push_game(&prefs, &game())
        .await
        .unwrap();
    // The deck pushes game B, and the request carrying its save never answers.
    deck.dir.write("saves/gba/3c4d/game.sav", b"b-1");
    let d = Arc::new(deck.service(&drive, "Deck"));
    drive.hang_on(Some("create"));
    let pushing = {
        let d = d.clone();
        tokio::spawn(async move { d.push_game(&Prefs::default(), &other_game()).await })
    };
    while drive.hung() == 0 {
        assert!(!pushing.is_finished(), "B's push ended before its create");
        tokio::time::sleep(std::time::Duration::from_millis(5)).await;
    }
    // The pull of A goes through meanwhile: it is not kept waiting for B's push, which never
    // ends (a pull held up by it would never end either).
    let out = tokio::time::timeout(PATIENCE, d.pull_game(&prefs, &game()))
        .await
        .expect("the pull of another game is not held up by the push")
        .unwrap();
    assert_eq!(out.pulled, vec!["gba/1a2b/game.sav".to_owned()]);
    assert_eq!(deck.read("game.sav").unwrap(), b"a-1");
    // Its entry is in the index on disk while B's push still hangs.
    assert_eq!(
        index_on_disk(&deck)["files"]["gba/1a2b/game.sav"]["md5"],
        serde_json::json!(crate::drive::md5_hex(b"a-1"))
    );
    assert!(!pushing.is_finished(), "B's push is still on the wire");
    pushing.abort();
}

#[tokio::test]
async fn the_pull_of_a_game_waits_for_its_own_push_and_play_without_waiting_ends_the_wait() {
    let drive = FakeDrive::new();
    let deck = Peer::new("lock-same-deck");
    let prefs = Prefs::default();
    deck.save("game.sav", b"v1");
    let d = Arc::new(deck.service(&drive, "Deck"));
    drive.hang_on(Some("create"));
    let pushing = {
        let d = d.clone();
        tokio::spawn(async move { d.push_game(&Prefs::default(), &game()).await })
    };
    while drive.hung() == 0 {
        tokio::time::sleep(std::time::Duration::from_millis(5)).await;
    }
    let calls = drive.calls();
    let pulling = {
        let d = d.clone();
        tokio::spawn(async move { d.pull_game(&prefs, &game()).await })
    };
    // The pull holds back for the push of the same game: not done, and no call of its own.
    tokio::time::sleep(std::time::Duration::from_millis(300)).await;
    assert!(!pulling.is_finished(), "it waits for the push");
    assert_eq!(drive.calls(), calls, "and has touched nothing of Drive");
    // «Gioca senza aspettare» ends the wait at once, with no error.
    assert!(d.skip_pull(&key()));
    let out = tokio::time::timeout(std::time::Duration::from_secs(2), pulling)
        .await
        .expect("the wait ends at once")
        .unwrap()
        .unwrap();
    assert!(out.pulled.is_empty());
    assert_eq!(d.status(ON).error, None);
    assert_eq!(deck.read("game.sav").unwrap(), b"v1", "nothing written");
    pushing.abort();
}

#[tokio::test]
async fn the_pull_of_a_game_goes_on_once_its_push_is_done() {
    let drive = FakeDrive::new();
    let deck = Peer::new("lock-after-deck");
    let prefs = Prefs::default();
    deck.save("game.sav", b"v1");
    drive.set_upload_delay(Some(std::time::Duration::from_millis(400)));
    let d = Arc::new(deck.service(&drive, "Deck"));
    let pushing = {
        let d = d.clone();
        tokio::spawn(async move { d.push_game(&Prefs::default(), &game()).await })
    };
    while drive.peak_uploads() == 0 {
        tokio::time::sleep(std::time::Duration::from_millis(5)).await;
    }
    // The pull asked while the file goes up: it runs after the push and finds it in sync.
    let out = d.pull_game(&prefs, &game()).await.unwrap();
    assert!(
        pushing.is_finished(),
        "the push was over before the pull ran"
    );
    assert_eq!(pushing.await.unwrap().unwrap().pushed.len(), 1);
    assert!(out.pulled.is_empty() && out.conflicts.is_empty());
}

#[tokio::test]
async fn two_games_pushed_at_once_both_leave_their_entries_in_the_index_file() {
    let drive = FakeDrive::new();
    let deck = Peer::new("lock-interleave");
    deck.save("game.sav", b"a-1");
    deck.dir.write("saves/gba/3c4d/game.sav", b"b-1");
    deck.dir.write("saves/gba/3c4d/slot1.state", b"b-state");
    drive.set_upload_delay(Some(std::time::Duration::from_millis(150)));
    let d = Arc::new(deck.service(&drive, "Deck"));
    let (a, b) = {
        let (da, db) = (d.clone(), d.clone());
        (
            tokio::spawn(async move { da.push_game(&Prefs::default(), &game()).await }),
            tokio::spawn(async move { db.push_game(&Prefs::default(), &other_game()).await }),
        )
    };
    a.await.unwrap().unwrap();
    b.await.unwrap().unwrap();
    assert!(drive.peak_uploads() >= 2, "the two pushes overlapped");
    // Read the file back: nothing of either game was put back as an older copy.
    let disk = index_on_disk(&deck);
    let files = disk["files"].as_object().unwrap();
    for path in [
        "gba/1a2b/game.sav",
        "gba/3c4d/game.sav",
        "gba/3c4d/slot1.state",
    ] {
        assert!(
            files.contains_key(path),
            "{path} is in the index: {files:?}"
        );
    }
    // And a service started again on the same folder sees the same base: nothing to move.
    let again = deck.service(&drive, "Deck");
    assert!(again
        .push_game(&Prefs::default(), &game())
        .await
        .unwrap()
        .pushed
        .is_empty());
    assert!(again
        .push_game(&Prefs::default(), &other_game())
        .await
        .unwrap()
        .pushed
        .is_empty());
}

#[tokio::test]
async fn an_unreadable_index_is_still_never_written_over_by_a_push() {
    let drive = FakeDrive::new();
    let deck = Peer::new("lock-unreadable");
    deck.save("game.sav", b"a-1");
    // A folder where the index file should be: there, but not readable as a file.
    fs::create_dir_all(deck.dir.path("sync/index.json/inside")).unwrap();
    let d = deck.service(&drive, "Deck");
    let err = d.push_game(&Prefs::default(), &game()).await.unwrap_err();
    assert!(matches!(err, SyncError::IndexReadFailed(..)), "{err:?}");
    assert!(
        deck.dir.path("sync/index.json/inside").is_dir(),
        "untouched"
    );
}

// ---- A core's device caches are not saves (Azahar's shaders, #259) ----

const KEY_3DS: &str = "3ds:0004000000aaaa00";
const CACHE_3DS: &str = "Azahar/shaders/vulkan/a.vkch";

fn record_3ds(path: &std::path::Path) -> GameRecord {
    let mut rec = serde_json::to_value(record(path)).unwrap();
    rec["id"] = KEY_3DS.into();
    rec["console"] = "3ds".into();
    serde_json::from_value(rec).unwrap()
}

/// What a build before #258 left on Drive for the 3DS game: only its shader cache.
async fn old_build_left_cache_only(drive: &FakeDrive) {
    let old = Peer::new("cache-old");
    old.dir
        .write(&format!("saves/3ds/0004000000aaaa00/{CACHE_3DS}"), b"gpu");
    let index = SyncIndex::open(&old.dir.path("sync"));
    let mut area = Area::game(
        &old.dir.path("saves"),
        &GameKey::parse(KEY_3DS).unwrap(),
        crate::drive::Properties::new(),
    )
    .with_title(Some("Fun 3DS"));
    area.core = None;
    let device = Device {
        id: "id-old".into(),
        name: "old".into(),
    };
    Syncer::new(drive, &index, device)
        .push_after_exit(&area, 5_000)
        .await
        .unwrap();
    assert!(drive
        .at(&[
            "EmuDome",
            "Nintendo 3DS",
            "Fun 3DS",
            "Azahar",
            "shaders",
            "vulkan",
            "a.vkch"
        ])
        .is_some());
}

#[tokio::test]
async fn a_game_with_only_cache_files_on_drive_has_no_saves_there() {
    let drive = FakeDrive::new();
    old_build_left_cache_only(&drive).await;
    // A GBA game whose only files are in a folder of the same name: for mGBA they are saves.
    let deck = Peer::new("cache-gba");
    deck.save("Azahar/shaders/x.bin", b"a save of a GBA game");
    deck.service(&drive, "Deck")
        .push_game(&Prefs::default(), &game())
        .await
        .unwrap();

    let phone = Peer::new("cache-phone");
    phone.dir.write("roms/Fun 3DS.3ds", &[1u8; 64]);
    let rec = record_3ds(&phone.dir.path("roms/Fun 3DS.3ds"));
    let s = phone.service(&drive, "Phone");
    let rows = s.games(std::slice::from_ref(&rec)).await.unwrap();
    assert!(!rows[0].saves_on_drive, "only a cache is no save");

    let root = drive.at(&["EmuDome"]).unwrap().id;
    let tree = super::DriveTree::read(&drive, Some(&root)).await.unwrap();
    let k3ds = GameKey::parse(KEY_3DS).unwrap();
    assert!(!tree.has_saves(&k3ds));
    assert_eq!(tree.save_folders(), vec![key()]);
    assert!(tree.has_saves(&key()));

    // The sync at start has nothing to plan for it, so it does not even look.
    s.sync_all(&Prefs::default(), std::slice::from_ref(&rec), None)
        .await
        .unwrap();
    assert_eq!(drive.calls_of("trash"), 0);

    // Once the game is played here, its first sync puts the old cache in the trash and the
    // game has its saves on Drive (the game's own).
    phone.dir.write(
        "saves/3ds/0004000000aaaa00/Azahar/nand/data/a.dat",
        b"nand save",
    );
    let three = GameRef {
        key: k3ds.clone(),
        title: "Fun 3DS".into(),
        play_time: None,
    };
    s.sync_game(&Prefs::default(), &three).await.unwrap();
    assert!(drive
        .at(&["EmuDome", "Nintendo 3DS", "Fun 3DS", "Azahar", "shaders"])
        .is_none());
    assert_eq!(drive.trashed().len(), 1);
    assert!(drive
        .at(&[
            "EmuDome",
            "Nintendo 3DS",
            "Fun 3DS",
            "Azahar",
            "nand",
            "data",
            "a.dat"
        ])
        .is_some());
    let rows = s.games(std::slice::from_ref(&rec)).await.unwrap();
    assert!(rows[0].saves_on_drive);
}

// ---- A push that went through is an update of the status (#267) ----

#[tokio::test]
async fn a_push_that_went_through_moves_the_last_update_and_tells_the_status() {
    let drive = FakeDrive::new();
    let pc = Peer::new("last-update");
    let prefs = Prefs::default();
    let s = pc.service(&drive, "PC");
    assert_eq!(s.status(ON).last_sync, None);

    // After exit.
    pc.save("game.sav", b"first");
    s.mark_pending(&key()).unwrap();
    pc.notices.lock().clear();
    s.push_after_exit(&prefs, &game()).await.unwrap();
    let first = s.status(ON).last_sync;
    assert!(first.is_some(), "a push after exit is an update");
    assert!(
        matches!(pc.notices.lock().last(), Some(Notice::Status)),
        "the status is told once the time is kept"
    );

    // One that moves nothing changes nothing.
    s.push_game(&prefs, &game()).await.unwrap();
    assert_eq!(s.status(ON).last_sync, first);

    // One that fails changes nothing, and neither does its «Riprova» before it goes through.
    pc.save("game.sav", b"second");
    drive.set_limit(Some(1));
    assert!(s.push_again(&prefs, &game()).await.is_err());
    assert_eq!(s.status(ON).last_sync, first);
    drive.set_limit(None);

    // «Riprova» that goes through, and a push of the game while it runs.
    tokio::time::sleep(std::time::Duration::from_millis(5)).await;
    s.push_again(&prefs, &game()).await.unwrap();
    let second = s.status(ON).last_sync;
    assert!(second > first, "{second:?} after {first:?}");
    pc.save("game.sav", b"third");
    tokio::time::sleep(std::time::Duration::from_millis(5)).await;
    s.push_running(&prefs, &game(), Moment::Background)
        .await
        .unwrap();
    assert!(s.status(ON).last_sync > second);
}

// ---- Uploads that go on after a restart (#332) ----

/// A game file big enough to go up as a resumable upload (over the multipart limit).
fn big_rom(pc: &Peer) -> (GameRecord, Vec<u8>) {
    let bytes: Vec<u8> = (0..6 * 1024 * 1024u32).map(|i| (i % 251) as u8).collect();
    pc.dir.write("roms/My Game.gba", &bytes);
    (record(&pc.dir.path("roms/My Game.gba")), bytes)
}

/// How many upload sessions `sync/state.json` keeps.
fn kept_uploads(pc: &Peer) -> usize {
    let state: serde_json::Value =
        serde_json::from_slice(&fs::read(pc.dir.path("sync/state.json")).unwrap()).unwrap();
    state
        .get("uploads")
        .and_then(serde_json::Value::as_object)
        .map_or(0, serde_json::Map::len)
}

const MIB: u64 = 1024 * 1024;

#[tokio::test]
async fn an_upload_cut_off_goes_on_from_what_drive_holds_after_a_restart() {
    let drive = FakeDrive::new();
    let pc = Peer::new("resume-restart");
    let (rec, bytes) = big_rom(&pc);
    drive.interrupt_next_upload_at(2 * MIB);

    let s = pc.service(&drive, "PC");
    let cut = s.upload_game(&rec, source(&rec)).await;
    assert!(matches!(cut, Err(SyncError::Offline(_))), "{cut:?}");
    let path = ["EmuDome", "games", "Game Boy Advance", "My Game.gba"];
    assert!(drive.at(&path).is_none(), "no half file on Drive");
    assert_eq!(kept_uploads(&pc), 1, "the session is in state.json");
    drop(s);

    // The app started again on the same folders: the same Drive session goes on.
    let s = pc.service(&drive, "PC");
    s.upload_game(&rec, source(&rec)).await.unwrap();
    assert_eq!(drive.upload_starts(), vec![0, 2 * MIB]);
    let up = drive.at(&path).unwrap();
    assert_eq!(drive.content(&up.id).unwrap(), bytes);
    assert_eq!(kept_uploads(&pc), 0, "nothing kept once it is done");
}

#[tokio::test]
async fn a_game_file_changed_since_the_cut_begins_again() {
    let drive = FakeDrive::new();
    let pc = Peer::new("resume-changed");
    let (rec, mut bytes) = big_rom(&pc);
    drive.interrupt_next_upload_at(2 * MIB);
    let s = pc.service(&drive, "PC");
    assert!(s.upload_game(&rec, source(&rec)).await.is_err());
    assert_eq!(kept_uploads(&pc), 1);
    drop(s);

    // Same size, one byte different.
    bytes[3 * MIB as usize] ^= 0xff;
    pc.dir.write("roms/My Game.gba", &bytes);
    let s = pc.service(&drive, "PC");
    s.upload_game(&rec, source(&rec)).await.unwrap();
    assert_eq!(
        drive.upload_starts(),
        vec![0, 0],
        "a new session from byte 0"
    );
    let up = drive
        .at(&["EmuDome", "games", "Game Boy Advance", "My Game.gba"])
        .unwrap();
    assert_eq!(drive.content(&up.id).unwrap(), bytes);
    assert_eq!(kept_uploads(&pc), 0);
}

#[tokio::test]
async fn a_stopped_upload_keeps_no_session() {
    let drive = FakeDrive::new();
    let pc = Peer::new("resume-stopped");
    let (rec, bytes) = big_rom(&pc);
    let s = pc.stopping(&drive, Phase::Uploading, 2);
    let stopped = s.upload_game(&rec, source(&rec)).await;
    assert_eq!(stopped, Err(SyncError::Cancelled));
    assert_eq!(kept_uploads(&pc), 0, "the X gives the session up");

    s.upload_game(&rec, source(&rec)).await.unwrap();
    assert_eq!(drive.upload_starts(), vec![0, 0]);
    let up = drive
        .at(&["EmuDome", "games", "Game Boy Advance", "My Game.gba"])
        .unwrap();
    assert_eq!(drive.content(&up.id).unwrap(), bytes);
}

fn keeper_in(pc: &Peer) -> StateKeeper {
    StateKeeper(Arc::new(Mutex::new(StateFile::open(&pc.dir.path("sync")))))
}

#[test]
fn kept_sessions_are_replaced_per_target_survive_a_restart_and_expire() {
    let pc = Peer::new("keeper");
    let young = PendingUpload {
        session: "https://upload.example/session-young".into(),
        size: 10,
        md5: "aa".into(),
        metadata: "bb".into(),
        opened: now_ms(),
    };
    let old = PendingUpload {
        session: "https://upload.example/session-old".into(),
        opened: 1,
        ..young.clone()
    };
    let k = keeper_in(&pc);
    k.keep("create:p/a", &old);
    assert_eq!(k.recall("create:p/a"), None, "a week-old session is no use");
    k.keep("create:p/b", &young);
    let text = fs::read_to_string(pc.dir.path("sync/state.json")).unwrap();
    assert!(!text.contains("session-old"), "the expired one is dropped");
    drop(k);

    let k = keeper_in(&pc);
    assert_eq!(k.recall("create:p/b"), Some(young.clone()));
    let newer = PendingUpload {
        session: "https://upload.example/session-newer".into(),
        ..young
    };
    k.keep("create:p/b", &newer);
    assert_eq!(keeper_in(&pc).recall("create:p/b"), Some(newer));
    assert_eq!(kept_uploads(&pc), 1, "one per target");

    k.forget("create:p/b");
    assert_eq!(keeper_in(&pc).recall("create:p/b"), None);
    assert_eq!(kept_uploads(&pc), 0);
    // Forgetting what is not there writes nothing and fails nothing.
    k.forget("create:p/never");
}

#[test]
fn a_state_file_that_cannot_be_read_is_not_written_over_for_a_session() {
    let pc = Peer::new("keeper-unreadable");
    fs::create_dir_all(pc.dir.path("sync/state.json/inside")).unwrap();
    let k = keeper_in(&pc);
    let pending = PendingUpload {
        session: "https://upload.example/session".into(),
        size: 10,
        md5: "aa".into(),
        metadata: "bb".into(),
        opened: now_ms(),
    };
    // The upload goes on without a record: no panic, nothing written.
    k.keep("create:p/a", &pending);
    assert_eq!(k.recall("create:p/a"), None);
    assert!(pc.dir.path("sync/state.json/inside").is_dir());
}

// ---- The retry ----

/// One look of the retry at `at`, the library holding the game.
async fn retry(
    s: &CloudService<FakeDrive>,
    open: Option<GameKey>,
    prefs: Prefs,
    at: std::time::Instant,
) -> Option<Moved> {
    let prefs_of = move |_: Option<ConsoleId>| prefs;
    let library = || vec![record(std::path::Path::new("my.gba"))];
    let open_of = move || open.clone();
    let hold = || -> Box<dyn Any + Send> { Box::new(()) };
    s.retry_waiting(
        &RetryContext {
            prefs: &prefs_of,
            library: &library,
            open: &open_of,
            hold: &hold,
        },
        at,
    )
    .await
}

/// Which game a test says is opening or open.
type Playing = Arc<Mutex<Option<GameKey>>>;

fn service_told(peer: &Peer, drive: &FakeDrive, playing: &Playing) -> CloudService<FakeDrive> {
    let playing = playing.clone();
    peer.service(drive, "PC")
        .with_in_play(Arc::new(move |game: &GameKey| {
            playing.lock().as_ref() == Some(game)
        }))
}

/// A moment past every backoff the schedule can ask for.
fn later() -> std::time::Instant {
    std::time::Instant::now() + MAX_DELAY * 2
}

fn on_drive(drive: &FakeDrive, name: &str) -> Option<Vec<u8>> {
    let file = drive.at(&["EmuDome", "Game Boy Advance", "My Game", name])?;
    drive.content(&file.id)
}

#[tokio::test]
async fn a_failed_push_waits_through_a_restart_and_goes_up_when_the_connection_is_back() {
    let drive = FakeDrive::new();
    let pc = Peer::new("retry-offline");
    let prefs = Prefs::default();
    pc.save("game.sav", b"progress");
    pc.save("slot1.state", b"state");
    drive.offline_after(Some(0));
    let s = pc.service(&drive, "PC");
    assert!(s.push_after_exit(&prefs, &game()).await.is_err());
    assert_eq!(s.status(ON).pending, vec![key()]);

    // The app started again: still waiting, still not reachable.
    let s = pc.service(&drive, "PC");
    assert!(s.waiting());
    assert_eq!(s.status(ON).pending, vec![key()]);
    let now = std::time::Instant::now();
    assert!(retry(&s, None, prefs, now).await.is_none());
    let calls = drive.calls();
    assert!(retry(&s, None, prefs, now).await.is_none());
    assert_eq!(drive.calls(), calls, "not before its backoff: no busy loop");

    drive.offline_after(None);
    assert!(retry(&s, None, prefs, later()).await.is_some());
    assert!(s.status(ON).pending.is_empty());
    assert_eq!(s.status(ON).error, None);
    assert_eq!(on_drive(&drive, "game.sav").unwrap(), b"progress");
    assert_eq!(on_drive(&drive, "slot1.state").unwrap(), b"state");
}

#[tokio::test]
async fn a_push_told_failed_is_told_done_by_the_retry() {
    let drive = FakeDrive::new();
    let pc = Peer::new("retry-told");
    let prefs = Prefs::default();
    pc.save("game.sav", b"progress");
    drive.offline_after(Some(0));
    let s = pc.service(&drive, "PC");
    assert!(s.push_after_exit(&prefs, &game()).await.is_err());
    drive.offline_after(None);
    retry(&s, None, prefs, later()).await.unwrap();
    assert_eq!(push_states(&pc).last(), Some(&PushState::Done));
}

#[tokio::test]
async fn a_push_refused_for_room_waits_until_drive_has_it() {
    let drive = FakeDrive::new();
    let pc = Peer::new("retry-room");
    let prefs = Prefs::default();
    pc.save("game.sav", b"progress");
    drive.set_limit(Some(2));
    let s = pc.service(&drive, "PC");
    assert!(s.push_after_exit(&prefs, &game()).await.is_err());
    let uploads = drive.calls_of("create");

    let now = std::time::Instant::now();
    assert!(retry(&s, None, prefs, now + ROOM_CHECK * 2).await.is_none());
    assert_eq!(drive.calls_of("create"), uploads, "not uploaded blindly");
    assert_eq!(s.status(ON).pending, vec![key()]);

    drive.set_limit(None);
    assert!(retry(&s, None, prefs, now + ROOM_CHECK * 4).await.is_some());
    assert!(s.status(ON).pending.is_empty());
    assert_eq!(on_drive(&drive, "game.sav").unwrap(), b"progress");
}

#[tokio::test]
async fn the_retry_never_puts_an_old_save_over_a_newer_one() {
    let drive = FakeDrive::new();
    let pc = Peer::new("retry-stale-pc");
    let deck = Peer::new("retry-stale-deck");
    let prefs = Prefs::default();
    pc.save("game.sav", b"base");
    let s = pc.service(&drive, "PC");
    s.push_game(&prefs, &game()).await.unwrap();
    let d = deck.service(&drive, "Deck");
    d.pull_game(&prefs, &game()).await.unwrap();

    pc.save("game.sav", b"pc-old");
    drive.offline_after(Some(0));
    assert!(s.push_after_exit(&prefs, &game()).await.is_err());
    drive.offline_after(None);
    deck.save("game.sav", b"deck-new");
    d.push_game(&prefs, &game()).await.unwrap();

    retry(&s, None, prefs, later()).await;
    assert_eq!(on_drive(&drive, "game.sav").unwrap(), b"deck-new");
    assert_eq!(pc.read("game.sav").unwrap(), b"pc-old", "both kept");
    assert_eq!(s.status(ON).conflicts, vec![key()]);
}

#[tokio::test]
async fn the_retry_leaves_the_open_game_and_the_saves_kept_back_by_the_settings() {
    let drive = FakeDrive::new();
    let pc = Peer::new("retry-left");
    let prefs = Prefs::default();
    pc.save("game.sav", b"progress");
    drive.offline_after(Some(0));
    let s = pc.service(&drive, "PC");
    assert!(s.push_after_exit(&prefs, &game()).await.is_err());
    drive.offline_after(None);
    // Reached once: the failure is not the reason the next looks stay still.
    s.refresh_account().await.unwrap();
    let calls = drive.calls();

    let off = Prefs {
        push: false,
        ..Prefs::default()
    };
    assert!(retry(&s, Some(key()), prefs, later()).await.is_none());
    assert!(retry(&s, None, off, later() + MAX_DELAY).await.is_none());
    assert_eq!(drive.calls(), calls);
    assert_eq!(s.status(ON).pending, vec![key()]);
}

#[tokio::test]
async fn a_sync_that_could_not_reach_drive_is_run_again() {
    let drive = FakeDrive::new();
    let pc = Peer::new("retry-sync");
    let prefs = Prefs::default();
    pc.save("game.sav", b"progress");
    drive.offline_after(Some(0));
    let s = pc.service(&drive, "PC");
    assert!(s.sync_all(&prefs, &[], None).await.is_err());

    let s = pc.service(&drive, "PC");
    assert!(s.waiting(), "owed, kept across a restart");
    drive.offline_after(None);
    retry(&s, None, prefs, later()).await.unwrap();
    assert!(!s.waiting());
}

#[tokio::test]
async fn a_sync_leaves_a_game_that_opened_and_syncs_it_after_it_closes() {
    let drive = FakeDrive::new();
    let pc = Peer::new("open-during-pc");
    let deck = Peer::new("open-during-deck");
    let prefs = Prefs::default();
    let library = [record(std::path::Path::new("my.gba"))];
    pc.save("game.sav", b"base");
    let playing = Playing::default();
    let s = service_told(&pc, &drive, &playing);
    s.push_game(&prefs, &game()).await.unwrap();
    let d = deck.service(&drive, "Deck");
    d.pull_game(&prefs, &game()).await.unwrap();
    deck.save("game.sav", b"deck-new");
    d.push_game(&prefs, &game()).await.unwrap();

    // It opened after the sync took its list of games: the open game passed in is none.
    *playing.lock() = Some(key());
    s.sync_all(&prefs, &library, None).await.unwrap();
    assert_eq!(pc.read("game.sav").unwrap(), b"base", "not touched");
    assert!(s.waiting(), "the sync is still owed");
    // Not while it is open.
    assert!(retry(&s, Some(key()), prefs, later()).await.is_none());
    assert_eq!(pc.read("game.sav").unwrap(), b"base");

    *playing.lock() = None;
    retry(&s, None, prefs, later() + MAX_DELAY).await.unwrap();
    assert_eq!(pc.read("game.sav").unwrap(), b"deck-new");
    assert!(!s.waiting());
}

#[tokio::test]
async fn a_game_opening_while_its_saves_move_stops_the_run_before_it_goes_on() {
    let drive = FakeDrive::new();
    let pc = Peer::new("open-mid-run");
    let prefs = Prefs::default();
    let library = [record(std::path::Path::new("my.gba"))];
    pc.save("game.sav", b"base");
    let playing = Playing::default();
    let s = service_told(&pc, &drive, &playing);
    s.sync_all(&prefs, &library, None).await.unwrap();
    pc.save("game.sav", b"changed");

    drive.hang_on(Some("update"));
    let run = s.sync_all(&prefs, &library, None);
    let open = async {
        while drive.hung() == 0 {
            tokio::time::sleep(std::time::Duration::from_millis(5)).await;
        }
        drive.hang_on(None);
        *playing.lock() = Some(key());
        s.leave_game(&key()).await;
    };
    let (done, ()) = tokio::time::timeout(PATIENCE, async { tokio::join!(run, open) })
        .await
        .expect("the run stops and the open goes on");
    done.unwrap();
    assert_eq!(on_drive(&drive, "game.sav").unwrap(), b"base");
    assert!(s.waiting(), "left for after the game");
}

#[tokio::test]
async fn a_pending_push_leaves_a_game_that_is_opening_as_it_is() {
    let drive = FakeDrive::new();
    let pc = Peer::new("pending-opening");
    let prefs = Prefs::default();
    pc.save("game.sav", b"progress");
    let playing = Playing::default();
    let s = service_told(&pc, &drive, &playing);
    drive.offline_after(Some(0));
    assert!(s.push_after_exit(&prefs, &game()).await.is_err());
    drive.offline_after(None);

    // Opening: not yet the open game the retry is told of.
    *playing.lock() = Some(key());
    retry(&s, None, prefs, later()).await;
    s.push_pending(&prefs, &[game()], None).await.unwrap();
    assert_eq!(s.status(ON).pending, vec![key()]);
    assert!(on_drive(&drive, "game.sav").is_none());

    *playing.lock() = None;
    retry(&s, None, prefs, later() + MAX_DELAY).await.unwrap();
    assert!(s.status(ON).pending.is_empty());
    assert_eq!(on_drive(&drive, "game.sav").unwrap(), b"progress");
}

#[tokio::test]
async fn a_retried_push_holds_the_app_while_it_goes_up() {
    let drive = FakeDrive::new();
    let pc = Peer::new("retry-held");
    pc.save("game.sav", b"progress");
    drive.offline_after(Some(0));
    let s = pc.service(&drive, "PC");
    let prefs = Prefs::default();
    assert!(s.push_after_exit(&prefs, &game()).await.is_err());
    drive.offline_after(None);

    let held = Arc::new(AtomicUsize::new(0));
    let prefs_of = move |_: Option<ConsoleId>| prefs;
    let library = Vec::<GameRecord>::new;
    let open = || None;
    let counted = held.clone();
    let hold = move || -> Box<dyn Any + Send> {
        counted.fetch_add(1, Ordering::SeqCst);
        Box::new(())
    };
    let context = RetryContext {
        prefs: &prefs_of,
        library: &library,
        open: &open,
        hold: &hold,
    };
    s.retry_waiting(&context, later()).await.unwrap();
    assert_eq!(held.load(Ordering::SeqCst), 1);
}

#[tokio::test]
async fn a_game_that_cannot_go_holds_back_neither_the_others_nor_the_owed_sync() {
    let drive = FakeDrive::new();
    let pc = Peer::new("stuck");
    let prefs = Prefs::default();
    let library = [record(std::path::Path::new("my.gba"))];
    let other = GameRef {
        key: GameKey::parse("gba:3c4d").unwrap(),
        title: "Other Game".into(),
        play_time: None,
    };
    pc.save("game.sav", b"base");
    let s = pc.service(&drive, "PC");
    s.sync_all(&prefs, &library, None).await.unwrap();
    pc.save("game.sav", b"b-new");
    pc.dir.write("saves/gba/3c4d/game.sav", b"other");
    drive.offline_after(Some(0));
    assert!(s.sync_all(&prefs, &library, None).await.is_err());
    assert!(s.push_after_exit(&prefs, &other).await.is_err());
    assert!(s.push_after_exit(&prefs, &game()).await.is_err());
    drive.offline_after(None);

    // Every new file is refused: the game never uploaded fails, the other one only updates.
    drive.fail_on(Some("create"));
    retry(&s, None, prefs, later()).await.unwrap();
    assert_eq!(on_drive(&drive, "game.sav").unwrap(), b"b-new");
    assert_eq!(s.status(ON).pending, vec![other.key.clone()]);
    assert!(s.state.lock().data.owed.is_none(), "the sync was run");

    // The cause gone: it goes at its next try.
    drive.fail_on(None);
    retry(&s, None, prefs, later() + MAX_DELAY * 100)
        .await
        .unwrap();
    assert!(s.status(ON).pending.is_empty());
}

/// «Cartella dei salvataggi»: a move holds every run off the saves, and the runs after it work in
/// the new folder; the index names each file under its game's folder, so nothing goes up again.
#[tokio::test]
async fn the_saves_moved_to_another_folder_sync_from_there() {
    let drive = FakeDrive::new();
    let pc = Peer::new("moved-pc");
    let prefs = Prefs::default();
    pc.save("game.sav", b"before");
    let here = Arc::new(Mutex::new(Some(pc.dir.path("saves"))));
    let root = here.clone();
    let s = pc
        .service(&drive, "PC")
        .with_saves_root(Arc::new(move || root.lock().clone()));
    s.mark_pending(&key()).unwrap();
    s.push_game(&prefs, &game()).await.unwrap();

    // The move: one at a time, never beside a run.
    let held = s.hold_runs().expect("no run under way");
    assert!(s.hold_runs().is_none(), "one move at a time");
    let moved = pc.dir.path("elsewhere");
    fs::create_dir_all(moved.join("gba")).unwrap();
    fs::rename(pc.dir.path("saves/gba/1a2b"), moved.join("gba/1a2b")).unwrap();
    *here.lock() = Some(moved.clone());
    drop(held);

    // Equal on both sides: nothing goes up again.
    s.mark_pending(&key()).unwrap();
    assert!(s
        .push_game(&prefs, &game())
        .await
        .unwrap()
        .pushed
        .is_empty());
    // A change in the new folder goes up from there.
    fs::write(moved.join("gba/1a2b/game.sav"), b"after").unwrap();
    s.mark_pending(&key()).unwrap();
    assert_eq!(
        s.push_game(&prefs, &game()).await.unwrap().pushed,
        vec!["gba/1a2b/game.sav".to_owned()]
    );
    let sav = drive
        .at(&["EmuDome", "Game Boy Advance", "My Game", "game.sav"])
        .unwrap();
    assert_eq!(drive.content(&sav.id).unwrap(), b"after");
}

/// A sync of every game builds each game's area once it holds it: saves that moved between two
/// games are read from their new folder, never from the one the sync started with.
#[tokio::test]
async fn a_sync_of_every_game_reads_each_game_where_the_saves_are_by_then() {
    let drive = FakeDrive::new();
    let pc = Peer::new("moved-mid-sync");
    let first = pc.dir.path("saves");
    let moved = pc.dir.path("elsewhere");
    pc.dir.write("saves/gba/0001/game.sav", b"one");
    pc.dir.write("saves/gba/0002/game.sav", b"stale two");
    pc.dir.write("elsewhere/gba/0001/game.sav", b"one");
    pc.dir.write("elsewhere/gba/0002/game.sav", b"moved two");
    let here = Arc::new(Mutex::new(Some(first)));
    let root = here.clone();
    let switch = here.clone();
    let to = moved.clone();
    let second = GameKey::parse("gba:0002").unwrap();
    let s = CloudService::new(
        drive.clone(),
        pc.paths(),
        "PC".to_owned(),
        Arc::new(move |n| {
            // The second game's step is told before its area is held: the move lands there.
            if let Notice::Progress(p) = &n {
                if p.phase == Phase::Syncing && p.game.as_ref() == Some(&second) {
                    *switch.lock() = Some(to.clone());
                }
            }
        }),
    )
    .with_saves_root(Arc::new(move || root.lock().clone()));

    s.sync_all(&Prefs::default(), &records(2), None)
        .await
        .unwrap();

    let sent: Vec<Vec<u8>> = drive
        .tree()
        .iter()
        .filter(|(path, _)| path.ends_with("game.sav"))
        .filter_map(|(_, f)| drive.content(&f.id))
        .collect();
    assert!(sent.contains(&b"moved two".to_vec()), "{sent:?}");
    assert!(!sent.contains(&b"stale two".to_vec()), "{sent:?}");
    assert_eq!(*here.lock(), Some(moved));
}

/// While the saves cannot be used (their folder unplugged, a move under way) no run touches
/// them: nothing goes up, nothing comes down, and what waits to go up stays pending.
#[tokio::test]
async fn saves_that_cannot_be_used_are_left_alone_and_stay_pending() {
    let drive = FakeDrive::new();
    let pc = Peer::new("saves-away");
    let prefs = Prefs::default();
    pc.save("game.sav", b"kept");
    let here: Arc<Mutex<Option<std::path::PathBuf>>> = Arc::new(Mutex::new(None));
    let root = here.clone();
    let s = pc
        .service(&drive, "PC")
        .with_saves_root(Arc::new(move || root.lock().clone()));
    s.mark_pending(&key()).unwrap();

    assert!(matches!(
        s.push_game(&prefs, &game()).await,
        Err(SyncError::Local(..))
    ));
    // «Sincronizza ora» says the saves were not reached, never that it synced.
    let library = [record(&pc.dir.path("game.gba"))];
    assert!(matches!(
        s.sync_all(&prefs, &library, None).await,
        Err(SyncError::Local(..))
    ));

    assert_eq!(s.status(ON).pending, vec![key()], "still pending");
    assert!(drive
        .tree()
        .iter()
        .all(|(path, _)| !path.ends_with("game.sav")));
    assert_eq!(pc.read("game.sav"), Some(b"kept".to_vec()));

    // Back: the push goes.
    *here.lock() = Some(pc.dir.path("saves"));
    s.push_game(&prefs, &game()).await.unwrap();
    assert!(s.status(ON).pending.is_empty());
}

/// Another folder of saves taken as it is (`saves_relocate`, not a move): its files are other
/// bytes than the ones synced, so the base is forgotten and an older save there is a conflict
/// the user answers, never pushed over Drive's newer one.
#[tokio::test]
async fn older_saves_taken_from_another_folder_are_a_conflict_never_a_push() {
    let drive = FakeDrive::new();
    let pc = Peer::new("relocated-pc");
    let prefs = Prefs::default();
    pc.save("game.sav", b"old");
    let here = Arc::new(Mutex::new(Some(pc.dir.path("saves"))));
    let root = here.clone();
    let s = pc
        .service(&drive, "PC")
        .with_saves_root(Arc::new(move || root.lock().clone()));
    s.mark_pending(&key()).unwrap();
    s.push_game(&prefs, &game()).await.unwrap();
    // The disk with these saves goes away; meanwhile the game is played on and pushed.
    let disk = pc.dir.path("disk");
    pc.dir.write("disk/gba/1a2b/game.sav", b"old");
    pc.save("game.sav", b"newer");
    s.mark_pending(&key()).unwrap();
    s.push_game(&prefs, &game()).await.unwrap();
    assert_eq!(on_drive(&drive, "game.sav").unwrap(), b"newer");

    // The disk is chosen again as it is.
    let held = s.hold_runs().expect("no run under way");
    assert!(s.forget_game_bases().unwrap() >= 1);
    *here.lock() = Some(disk.clone());
    drop(held);
    let library = [record(&pc.dir.path("game.gba"))];
    s.sync_all(&prefs, &library, None).await.unwrap();

    assert_eq!(
        on_drive(&drive, "game.sav").unwrap(),
        b"newer",
        "Drive unchanged"
    );
    assert_eq!(fs::read(disk.join("gba/1a2b/game.sav")).unwrap(), b"old");
    assert_eq!(s.status(ON).conflicts, vec![key()]);
}
