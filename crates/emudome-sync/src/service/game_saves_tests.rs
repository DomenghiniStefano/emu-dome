//! The game details' Cloud row (#190): its state from this device's own files, the last push
//! kept in `sync/state.json` (older files read as they are), and «Sincronizza ora» for one game.

use std::fs;
use std::sync::Arc;

use emudome_core::GameKey;

use super::{game_saves_row, CloudService, Flags, GameRef, Paths, Prefs, SavesState, SavesSummary};
use crate::drive::fake::FakeDrive;
use crate::sync::Conflict;
use crate::test_http::TestDir;

const ON: Flags = Flags {
    configured: true,
    supported: true,
    signed_in: true,
    opens_links: true,
};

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

fn paths(dir: &TestDir) -> Paths {
    Paths {
        saves_root: dir.path("saves"),
        settings: dir.path("settings"),
        sync: dir.path("sync"),
        games: dir.path("games"),
    }
}

fn service(dir: &TestDir, drive: &FakeDrive, name: &str) -> CloudService<FakeDrive> {
    CloudService::new(drive.clone(), paths(dir), name.to_owned(), Arc::new(|_| ()))
}

fn conflict(device: Option<&str>) -> Conflict {
    Conflict {
        path: "gba/1a2b/game.sav".into(),
        local_size: 1,
        local_modified: 1,
        remote_size: 2,
        remote_modified: 2,
        remote_device: device.map(str::to_owned),
        remote_play_time: None,
    }
}

#[test]
fn the_row_follows_the_build_the_setting_the_account_then_the_game() {
    let off = Flags {
        configured: false,
        ..ON
    };
    let unsupported = Flags {
        supported: false,
        ..ON
    };
    let out = Flags {
        signed_in: false,
        ..ON
    };
    let state = |flags, saves_on, pending, c: Option<&[Conflict]>, pushed| {
        game_saves_row(flags, saves_on, pending, c, pushed).state
    };
    assert_eq!(state(off, true, true, None, Some(5)), SavesState::Hidden);
    assert_eq!(
        state(unsupported, true, false, None, None),
        SavesState::Hidden
    );
    assert_eq!(state(ON, false, true, None, Some(5)), SavesState::Hidden);
    assert_eq!(state(out, true, true, None, Some(5)), SavesState::SignedOut);
    let two = [conflict(None), conflict(Some("Deck"))];
    let row = game_saves_row(ON, true, true, Some(&two), Some(5));
    assert_eq!(row.state, SavesState::Conflict);
    assert_eq!(row.device.as_deref(), Some("Deck"));
    let pending = game_saves_row(ON, true, true, None, Some(5));
    assert_eq!((pending.state, pending.at), (SavesState::Pending, Some(5)));
    assert_eq!(state(ON, true, true, None, None), SavesState::Pending);
    let synced = game_saves_row(ON, true, false, None, Some(7));
    assert_eq!((synced.state, synced.at), (SavesState::Synced, Some(7)));
    assert_eq!(state(ON, true, false, None, None), SavesState::Never);
}

#[tokio::test]
async fn a_push_that_went_through_is_remembered_across_a_restart() {
    let drive = FakeDrive::new();
    let dir = TestDir::new("game-saves-push");
    dir.write("saves/gba/1a2b/game.sav", b"one");
    let s = service(&dir, &drive, "PC");
    assert_eq!(s.game_saves(ON, true, &key()).state, SavesState::Never);
    s.mark_pending(&key()).unwrap();
    assert_eq!(s.game_saves(ON, true, &key()).state, SavesState::Pending);
    s.push_game(&Prefs::default(), &game()).await.unwrap();
    let row = s.game_saves(ON, true, &key());
    assert_eq!(row.state, SavesState::Synced);
    let at = row.at.unwrap();

    // The app started again on the same folders: still sent, at the same time.
    let s = service(&dir, &drive, "PC");
    let row = s.game_saves(ON, true, &key());
    assert_eq!((row.state, row.at), (SavesState::Synced, Some(at)));
    // Changed again: pending, and the last push still said.
    s.mark_pending(&key()).unwrap();
    let row = s.game_saves(ON, true, &key());
    assert_eq!((row.state, row.at), (SavesState::Pending, Some(at)));
}

#[tokio::test]
async fn a_state_file_from_before_reads_as_it_is_and_keeps_its_other_keys() {
    let drive = FakeDrive::new();
    let dir = TestDir::new("game-saves-old-state");
    let before = serde_json::json!({
        "$schema": 1,
        "pending": ["gba:1a2b"],
        "lastSync": 42,
        "conflicts": {},
        "fromANewerVersion": { "kept": true }
    });
    dir.write(
        "sync/state.json",
        &serde_json::to_vec_pretty(&before).unwrap(),
    );
    dir.write("saves/gba/1a2b/game.sav", b"one");
    let s = service(&dir, &drive, "PC");
    let row = s.game_saves(ON, true, &key());
    assert_eq!((row.state, row.at), (SavesState::Pending, None));
    assert_eq!(s.status(ON).last_sync, Some(42));

    s.push_game(&Prefs::default(), &game()).await.unwrap();
    let written: serde_json::Value =
        serde_json::from_slice(&fs::read(dir.path("sync/state.json")).unwrap()).unwrap();
    assert_eq!(
        written["fromANewerVersion"],
        serde_json::json!({ "kept": true })
    );
    // The push went through: it is an update, the time moves on from the file's.
    assert!(
        written["lastSync"].as_u64().is_some_and(|t| t > 42),
        "{written}"
    );
    assert!(written["pushed"]["gba:1a2b"].is_u64(), "{written}");
    assert_eq!(written["pending"], serde_json::json!([]));
}

#[tokio::test]
async fn sync_game_moves_only_that_game_both_ways() {
    let drive = FakeDrive::new();
    let pc = TestDir::new("game-saves-sync-pc");
    let deck = TestDir::new("game-saves-sync-deck");
    let prefs = Prefs::default();
    pc.write("saves/gba/1a2b/game.sav", b"pc");
    pc.write("saves/gba/0c0d/game.sav", b"other");
    let s = service(&pc, &drive, "PC");
    s.mark_pending(&key()).unwrap();
    let out = s.sync_game(&prefs, &game()).await.unwrap();
    assert_eq!(out.pushed, vec!["gba/1a2b/game.sav".to_owned()]);
    assert_eq!(s.game_saves(ON, true, &key()).state, SavesState::Synced);
    assert!(s.status(ON).pending.is_empty());
    let contents: Vec<Vec<u8>> = drive
        .tree()
        .into_iter()
        .filter(|(_, f)| !f.folder)
        .filter_map(|(_, f)| drive.content(&f.id))
        .collect();
    assert!(
        !contents.iter().any(|c| c == b"other"),
        "the other game stays here"
    );
    assert!(contents.iter().any(|c| c == b"pc"));

    // Another device: the same command brings the game's saves down, nothing lost here.
    let d = service(&deck, &drive, "Deck");
    let out = d.sync_game(&prefs, &game()).await.unwrap();
    assert_eq!(out.pulled, vec!["gba/1a2b/game.sav".to_owned()]);
    assert_eq!(
        fs::read(deck.path("saves/gba/1a2b/game.sav")).unwrap(),
        b"pc"
    );
    assert_eq!(d.game_saves(ON, true, &key()).state, SavesState::Synced);
}

#[tokio::test]
async fn saves_that_only_came_down_count_as_sent_from_the_index() {
    let drive = FakeDrive::new();
    let pc = TestDir::new("game-saves-index-pc");
    let deck = TestDir::new("game-saves-index-deck");
    let prefs = Prefs::default();
    pc.write("saves/gba/1a2b/game.sav", b"pc");
    service(&pc, &drive, "PC")
        .push_game(&prefs, &game())
        .await
        .unwrap();
    let d = service(&deck, &drive, "Deck");
    assert_eq!(d.game_saves(ON, true, &key()).state, SavesState::Never);
    d.pull_game(&prefs, &game()).await.unwrap();
    let row = d.game_saves(ON, true, &key());
    assert_eq!(row.state, SavesState::Synced);
    assert!(row.at.is_some());
}

#[tokio::test]
async fn the_summary_counts_what_waits_from_the_local_files_alone() {
    let drive = FakeDrive::new();
    let dir = TestDir::new("game-saves-summary");
    // Nothing known yet: all zero, never synced.
    let s = service(&dir, &drive, "PC");
    assert_eq!(s.saves_summary(), SavesSummary::default());

    // A push that went through: one game synced, nothing waiting.
    dir.write("saves/gba/1a2b/game.sav", b"one");
    s.push_game(&Prefs::default(), &game()).await.unwrap();
    let sent = s.saves_summary();
    assert_eq!((sent.synced_games, sent.pending, sent.conflicts), (1, 0, 0));
    assert!(sent.last_sync.is_some());

    // Two games changed, one of them with two versions.
    let other = GameKey::parse("gba:0c0d").unwrap();
    s.mark_pending(&key()).unwrap();
    s.mark_pending(&other).unwrap();
    let conflicted = GameRef {
        key: other,
        title: "Other".into(),
        play_time: None,
    };
    s.record_conflicts(&conflicted, vec![conflict(Some("Deck"))])
        .unwrap();
    let waiting = s.saves_summary();
    assert_eq!(
        (waiting.synced_games, waiting.pending, waiting.conflicts),
        (1, 2, 1)
    );
    assert_eq!(waiting.last_sync, sent.last_sync);
    // It agrees with the status the section already has.
    let status = s.status(ON);
    assert_eq!(status.pending.len(), 2);
    assert_eq!(status.conflicts.len(), 1);
}

#[test]
fn reading_the_summary_writes_nothing_and_needs_no_network() {
    let drive = FakeDrive::new();
    let dir = TestDir::new("game-saves-summary-readonly");
    let before = serde_json::json!({
        "$schema": 1,
        "pending": ["gba:1a2b"],
        "lastSync": 42,
        "conflicts": {}
    });
    let bytes = serde_json::to_vec_pretty(&before).unwrap();
    dir.write("sync/state.json", &bytes);
    let s = service(&dir, &drive, "PC");
    let summary = s.saves_summary();
    assert_eq!(
        summary,
        SavesSummary {
            last_sync: Some(42),
            synced_games: 0,
            pending: 1,
            conflicts: 0,
        }
    );
    assert_eq!(fs::read(dir.path("sync/state.json")).unwrap(), bytes);
    assert!(drive.tree().is_empty(), "no call reached Drive");
}

#[tokio::test]
async fn sync_game_with_saves_off_moves_nothing() {
    let drive = FakeDrive::new();
    let dir = TestDir::new("game-saves-off");
    dir.write("saves/gba/1a2b/game.sav", b"pc");
    let s = service(&dir, &drive, "PC");
    let prefs = Prefs {
        saves: false,
        ..Prefs::default()
    };
    s.sync_game(&prefs, &game()).await.unwrap();
    assert!(drive.tree().is_empty());
}
