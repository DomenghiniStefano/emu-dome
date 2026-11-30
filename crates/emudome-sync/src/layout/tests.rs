//! The readable layout on the in-memory Drive: the older layout adopted in place with every file
//! and the index kept, folders found by their tags wherever the user moved them, titles that
//! collide, two devices on one folder, and what a run costs in requests (rule 1, Trello #186).

use std::collections::{BTreeMap, BTreeSet};

use emudome_core::GameKey;

use super::{clean_title, console_name, unique_name, GAME_KEY, LAYOUT, LAYOUT_KEY, UNTITLED_KEY};
use crate::drive::fake::FakeDrive;
use crate::drive::{md5_hex, Content, DriveApi, Properties, RemoteFile, ROOT};
use crate::index::{Entry, RootFolder, SyncIndex};
use crate::root::{TAG, TAG_VALUE};
use crate::sync::{Area, Device, Direction, Syncer};
use crate::test_http::TestDir;

fn key(text: &str) -> GameKey {
    GameKey::parse(text).unwrap()
}

/// One device: its data folder and its sync index.
struct Peer {
    dir: TestDir,
    index: SyncIndex,
    device: Device,
}

impl Peer {
    fn new(name: &str) -> Self {
        let dir = TestDir::new(&format!("layout-{name}"));
        let index = SyncIndex::open(&dir.path("sync"));
        Self {
            dir,
            index,
            device: Device {
                id: format!("id-{name}"),
                name: name.to_owned(),
            },
        }
    }

    fn area(&self, game: &GameKey, title: Option<&str>) -> Area {
        Area::game(&self.dir.path("saves"), game, Properties::new()).with_title(title)
    }

    fn save(&self, game: &GameKey, rel: &str, bytes: &[u8]) {
        self.dir.write(
            &format!("saves/{}/{}/{rel}", game.console().id(), game.hex()),
            bytes,
        );
    }

    fn syncer<'a>(&'a mut self, drive: &'a FakeDrive) -> Syncer<'a, FakeDrive> {
        Syncer::new(drive, &mut self.index, self.device.clone())
    }
}

/// Every file and folder as `(path, id)`, paths from «My Drive».
fn paths(drive: &FakeDrive) -> Vec<(String, String)> {
    drive.tree().into_iter().map(|(p, f)| (p, f.id)).collect()
}

fn folders_of(drive: &FakeDrive, game: &GameKey) -> Vec<String> {
    drive
        .tree()
        .into_iter()
        .filter(|(_, f)| f.app_properties.get(GAME_KEY).map(String::as_str) == Some(game.as_str()))
        .map(|(p, _)| p)
        .collect()
}

async fn folder(drive: &FakeDrive, parent: &str, name: &str) -> RemoteFile {
    drive
        .create_folder(parent, name, &Properties::new())
        .await
        .unwrap()
}

async fn file(
    drive: &FakeDrive,
    parent: &str,
    name: &str,
    props: Properties,
    bytes: &[u8],
) -> RemoteFile {
    drive
        .create(parent, name, &props, Content::Bytes(bytes.to_vec()))
        .await
        .unwrap()
}

#[test]
fn names_are_for_people_and_never_a_key() {
    assert_eq!(
        console_name(emudome_core::settings::ConsoleId::Gba),
        "Game Boy Advance"
    );
    assert_eq!(
        console_name(emudome_core::settings::ConsoleId::N3ds),
        "Nintendo 3DS"
    );
    assert_eq!(
        clean_title("  Pokémon Emerald \n").as_deref(),
        Some("Pokémon Emerald")
    );
    assert_eq!(
        clean_title("gba:1a2b"),
        None,
        "a key shown for want of a title"
    );
    assert_eq!(clean_title("  \t"), None);
    assert_eq!(clean_title(&"x".repeat(300)).map(|t| t.len()), Some(120));
    let taken: BTreeSet<String> = ["Tetris".into(), "Tetris (2)".into(), "Zelda.gba".into()].into();
    assert_eq!(unique_name("Tetris", "", &taken), "Tetris (3)");
    assert_eq!(unique_name("Mario", "", &taken), "Mario");
    assert_eq!(unique_name("Zelda", "gba", &taken), "Zelda (2).gba");
}

/// What an older version left: a tagged `EmuDome` with `gba/<hex>/` folders, a game file named by
/// its key, the PC's library list, and the phone's index of what it synced.
struct Legacy {
    root: String,
    sav: String,
    state: String,
    untitled_sav: String,
    named_sav: String,
    rom: String,
    user_folder: String,
}

async fn legacy(drive: &FakeDrive, phone: &mut Peer) -> Legacy {
    let mut tag = Properties::new();
    tag.insert(TAG.into(), TAG_VALUE.into());
    let root = drive.create_folder(ROOT, "EmuDome", &tag).await.unwrap();
    let gba = folder(drive, &root.id, "gba").await;
    let game = folder(drive, &gba.id, "1a2b").await;
    let mut props = Properties::new();
    props.insert("game".into(), "gba:1a2b".into());
    let sav = file(drive, &game.id, "game.sav", props.clone(), b"sav-1").await;
    let state = file(drive, &game.id, "slot1.state", props, b"state-1").await;
    // A game no list names: tagged, named «Game» until a title is known.
    let other = folder(drive, &gba.id, "3c4d").await;
    let untitled_sav = file(drive, &other.id, "game.sav", Properties::new(), b"other").await;
    // A game only this device's library names.
    let third = folder(drive, &gba.id, "5e6f").await;
    let named_sav = file(drive, &third.id, "game.sav", Properties::new(), b"third").await;
    // A folder of the user's own: never taken for a game's.
    let user_folder = folder(drive, &gba.id, "Preferiti").await;
    let games = folder(drive, &root.id, "games").await;
    let games_gba = folder(drive, &games.id, "gba").await;
    let mut rom_props = Properties::new();
    rom_props.insert("game".into(), "gba:1a2b".into());
    rom_props.insert("title".into(), "My Game".into());
    let rom = file(drive, &games_gba.id, "1a2b.gba", rom_props, &[3u8; 64]).await;
    let library = folder(drive, &root.id, "library").await;
    let list = br#"{"$schema":1,"deviceId":"id-pc","deviceName":"PC","updated":1,
        "games":[{"id":"gba:1a2b","title":"My Game","playTimeSecs":60,"lastPlayed":null}]}"#;
    file(drive, &library.id, "id-pc.json", Properties::new(), list).await;

    phone
        .index
        .set_root(
            RootFolder {
                id: root.id.clone(),
                name: root.name.clone(),
            },
            true,
        )
        .unwrap();
    for (rel, f, bytes) in [
        ("gba/1a2b/game.sav", &sav, &b"sav-1"[..]),
        ("gba/1a2b/slot1.state", &state, &b"state-1"[..]),
        ("gba/3c4d/game.sav", &untitled_sav, &b"other"[..]),
        ("gba/5e6f/game.sav", &named_sav, &b"third"[..]),
    ] {
        phone
            .index
            .set(
                rel,
                Entry {
                    id: f.id.clone(),
                    md5: md5_hex(bytes),
                    modified: f.modified,
                    size: bytes.len() as u64,
                },
            )
            .unwrap();
    }
    phone.save(&key("gba:1a2b"), "game.sav", b"sav-1");
    phone.save(&key("gba:1a2b"), "slot1.state", b"state-1");
    phone.save(&key("gba:3c4d"), "game.sav", b"other");
    phone.save(&key("gba:5e6f"), "game.sav", b"third");
    Legacy {
        root: root.id,
        sav: sav.id,
        state: state.id,
        untitled_sav: untitled_sav.id,
        named_sav: named_sav.id,
        rom: rom.id,
        user_folder: user_folder.id,
    }
}

fn index_entries(index: &SyncIndex) -> Vec<(String, Entry)> {
    index
        .under("")
        .map(|(p, e)| (p.to_owned(), e.clone()))
        .collect()
}

#[tokio::test]
async fn the_older_layout_is_renamed_in_place_and_nothing_moves_again() {
    let drive = FakeDrive::new();
    let mut phone = Peer::new("adopt-phone");
    let old = legacy(&drive, &mut phone).await;
    let ids_before: BTreeSet<String> = paths(&drive).into_iter().map(|(_, id)| id).collect();
    let index_before = index_entries(&phone.index);
    let mut titles = BTreeMap::new();
    titles.insert(key("gba:5e6f"), "Third Game".to_owned());

    for game in ["gba:1a2b", "gba:3c4d", "gba:5e6f"] {
        let area = phone.area(&key(game), None);
        let out = phone
            .syncer(&drive)
            .with_titles(&titles)
            .run(&area, Direction::Both)
            .await
            .unwrap();
        assert!(
            out.pulled.is_empty() && out.pushed.is_empty(),
            "{game}: {out:?}"
        );
        assert!(
            out.conflicts.is_empty() && out.waiting.is_empty(),
            "{game}: {out:?}"
        );
    }

    let ids_after: BTreeSet<String> = paths(&drive).into_iter().map(|(_, id)| id).collect();
    assert_eq!(
        ids_after, ids_before,
        "nothing made, nothing gone: renamed in place"
    );
    assert_eq!(
        index_entries(&phone.index),
        index_before,
        "the index is untouched"
    );
    let at = |id: &str| {
        paths(&drive)
            .into_iter()
            .find(|(_, i)| i == id)
            .map(|(p, _)| p)
            .unwrap()
    };
    assert_eq!(at(&old.sav), "EmuDome/Game Boy Advance/My Game/game.sav");
    assert_eq!(
        at(&old.state),
        "EmuDome/Game Boy Advance/My Game/slot1.state"
    );
    assert_eq!(
        at(&old.untitled_sav),
        "EmuDome/Game Boy Advance/Game/game.sav"
    );
    assert_eq!(
        at(&old.named_sav),
        "EmuDome/Game Boy Advance/Third Game/game.sav"
    );
    assert_eq!(at(&old.rom), "EmuDome/games/Game Boy Advance/My Game.gba");
    assert_eq!(at(&old.user_folder), "EmuDome/Game Boy Advance/Preferiti");
    assert_eq!(drive.content(&old.sav).unwrap(), b"sav-1");
    for (path, _) in paths(&drive) {
        assert!(
            !path.contains("1a2b") && !path.contains("3c4d") && !path.contains("5e6f"),
            "{path}: a key in a name"
        );
    }
    let root = drive.get(&old.root).await.unwrap();
    assert_eq!(
        root.app_properties.get(LAYOUT_KEY).map(String::as_str),
        Some(LAYOUT)
    );

    // The untitled one gets its title at the first run that knows it; a title changed later
    // renames nothing.
    let area = phone.area(&key("gba:3c4d"), Some("Other Game"));
    phone
        .syncer(&drive)
        .push_after_exit(&area, 5_000)
        .await
        .unwrap();
    assert_eq!(
        at(&old.untitled_sav),
        "EmuDome/Game Boy Advance/Other Game/game.sav"
    );
    let renamed = drive
        .get(&drive.get(&old.untitled_sav).await.unwrap().parents[0])
        .await
        .unwrap();
    assert!(!renamed.app_properties.contains_key(UNTITLED_KEY));
    let area = phone.area(&key("gba:3c4d"), Some("Another Title"));
    phone
        .syncer(&drive)
        .push_after_exit(&area, 5_000)
        .await
        .unwrap();
    assert_eq!(
        at(&old.untitled_sav),
        "EmuDome/Game Boy Advance/Other Game/game.sav"
    );

    // A device that never synced finds the same files, under the same logical paths.
    let mut pc = Peer::new("adopt-pc");
    let area = pc.area(&key("gba:1a2b"), Some("My Game"));
    let out = pc.syncer(&drive).run(&area, Direction::Pull).await.unwrap();
    assert_eq!(
        out.pulled,
        vec!["gba/1a2b/game.sav", "gba/1a2b/slot1.state"]
    );
    assert_eq!(folders_of(&drive, &key("gba:1a2b")).len(), 1);
}

#[tokio::test]
async fn an_adoption_cut_off_at_any_call_loses_nothing_and_makes_nothing_twice() {
    for cut in 0..40 {
        let drive = FakeDrive::new();
        let mut phone = Peer::new(&format!("adopt-cut-{cut}"));
        let old = legacy(&drive, &mut phone).await;
        let files_before: BTreeMap<String, Vec<u8>> = drive
            .tree()
            .into_iter()
            .filter(|(_, f)| !f.folder)
            .map(|(_, f)| (f.id.clone(), drive.content(&f.id).unwrap()))
            .collect();
        let area = phone.area(&key("gba:1a2b"), Some("My Game"));
        drive.offline_after(Some(cut));
        let first = phone.syncer(&drive).run(&area, Direction::Both).await;
        drive.offline_after(None);
        let out = phone
            .syncer(&drive)
            .run(&area, Direction::Both)
            .await
            .unwrap();
        assert!(
            out.pushed.is_empty() && out.pulled.is_empty(),
            "cut {cut}: {out:?}"
        );
        assert!(out.conflicts.is_empty(), "cut {cut}: {out:?}");
        let files_after: BTreeMap<String, Vec<u8>> = drive
            .tree()
            .into_iter()
            .filter(|(_, f)| !f.folder)
            .map(|(_, f)| (f.id.clone(), drive.content(&f.id).unwrap()))
            .collect();
        assert_eq!(files_after, files_before, "cut {cut}: every file as it was");
        for game in ["gba:1a2b", "gba:3c4d", "gba:5e6f"] {
            assert_eq!(folders_of(&drive, &key(game)).len(), 1, "cut {cut}: {game}");
        }
        let root = drive.get(&old.root).await.unwrap();
        assert_eq!(
            root.app_properties.get(LAYOUT_KEY).map(String::as_str),
            Some(LAYOUT),
            "cut {cut}"
        );
        if first.is_ok() {
            assert!(cut > 10, "the adoption takes more calls than {cut}");
            return;
        }
    }
    panic!("the run never went through uncut");
}

#[tokio::test]
async fn a_folder_the_user_renamed_and_moved_is_still_the_games() {
    let drive = FakeDrive::new();
    let mut pc = Peer::new("moved-pc");
    let game = key("gba:1a2b");
    pc.save(&game, "game.sav", b"sav-1");
    let area = pc.area(&game, Some("My Game"));
    pc.syncer(&drive)
        .push_after_exit(&area, 5_000)
        .await
        .unwrap();
    let root = pc.index.root().unwrap().id.clone();
    let made = drive
        .at(&["EmuDome", "Game Boy Advance", "My Game"])
        .unwrap();
    let mine = folder(&drive, &root, "Preferiti").await;
    drive.move_to(&made.id, &mine.id);
    drive.rename_as_user(&made.id, "Il mio gioco");

    pc.save(&game, "game.sav", b"sav-2");
    let out = pc
        .syncer(&drive)
        .push_after_exit(&area, 5_000)
        .await
        .unwrap();
    assert_eq!(out.pushed, vec!["gba/1a2b/game.sav"]);
    let sav = drive
        .at(&["EmuDome", "Preferiti", "Il mio gioco", "game.sav"])
        .unwrap();
    assert_eq!(drive.content(&sav.id).unwrap(), b"sav-2");
    assert_eq!(
        folders_of(&drive, &game),
        vec!["EmuDome/Preferiti/Il mio gioco"]
    );

    let mut phone = Peer::new("moved-phone");
    let area = phone.area(&game, None);
    let out = phone
        .syncer(&drive)
        .run(&area, Direction::Pull)
        .await
        .unwrap();
    assert_eq!(out.pulled, vec!["gba/1a2b/game.sav"]);
}

#[tokio::test]
async fn two_games_with_one_title_get_a_number_and_two_devices_share_one_folder() {
    let drive = FakeDrive::new();
    let mut pc = Peer::new("same-title-pc");
    for (game, bytes) in [("gba:1a2b", b"a"), ("gba:3c4d", b"b"), ("gb:5e6f", b"c")] {
        pc.save(&key(game), "game.sav", bytes);
        let area = pc.area(&key(game), Some("Tetris"));
        pc.syncer(&drive)
            .push_after_exit(&area, 5_000)
            .await
            .unwrap();
    }
    assert!(drive
        .at(&["EmuDome", "Game Boy Advance", "Tetris", "game.sav"])
        .is_some());
    assert!(drive
        .at(&["EmuDome", "Game Boy Advance", "Tetris (2)", "game.sav"])
        .is_some());
    assert!(
        drive
            .at(&["EmuDome", "Game Boy", "Tetris", "game.sav"])
            .is_some(),
        "another console: its own folder, no number"
    );

    // The phone plays the first one too: the same folder, never a second one.
    let mut phone = Peer::new("same-title-phone");
    phone.save(&key("gba:1a2b"), "slot1.state", b"phone");
    let area = phone.area(&key("gba:1a2b"), Some("Tetris"));
    phone
        .syncer(&drive)
        .run(&area, Direction::Both)
        .await
        .unwrap();
    assert_eq!(
        folders_of(&drive, &key("gba:1a2b")),
        vec!["EmuDome/Game Boy Advance/Tetris"]
    );
    assert!(drive
        .at(&["EmuDome", "Game Boy Advance", "Tetris", "slot1.state"])
        .is_some());
    let consoles = drive
        .tree()
        .into_iter()
        .filter(|(p, _)| p == "EmuDome/Game Boy Advance")
        .count();
    assert_eq!(consoles, 1, "one console folder");
}

#[tokio::test]
async fn a_run_costs_a_few_requests() {
    let drive = FakeDrive::new();
    let mut pc = Peer::new("requests-pc");
    let game = key("gba:1a2b");
    pc.save(&game, "game.sav", b"sav");
    let area = pc.area(&game, Some("My Game"));
    pc.syncer(&drive)
        .push_after_exit(&area, 5_000)
        .await
        .unwrap();

    // Nothing changed: EmuDome's folder, the game's folder (one query), its listing, the marker.
    let before = drive.calls();
    pc.syncer(&drive)
        .push_after_exit(&area, 5_000)
        .await
        .unwrap();
    assert_eq!(drive.calls() - before, 4, "push with nothing to send");
    let before = drive.calls();
    pc.syncer(&drive).pull_before_launch(&area).await.unwrap();
    assert_eq!(drive.calls() - before, 3, "pull with nothing to bring");
}
