//! EmuDome's folder on the in-memory Drive: found wherever the user put it, the older versions'
//! folder adopted where it is, a choice that sticks, and nothing lost on the way (rule 1).

use std::fs;

use emudome_core::GameKey;

use super::{
    candidates, choose, clean_name, create, folder_url, rename, resolve, Want, TAG, TAG_VALUE,
};
use crate::drive::fake::FakeDrive;
use crate::drive::{md5_hex, Content, DriveApi, Properties, ROOT};
use crate::index::{Entry, SyncIndex};
use crate::sync::{Area, Device, Direction, Syncer};
use crate::test_http::TestDir;
use crate::SyncError;

fn key() -> GameKey {
    GameKey::parse("gba:1a2b").unwrap()
}

fn device(name: &str) -> Device {
    Device {
        id: format!("id-{name}"),
        name: name.to_owned(),
    }
}

fn tagged(drive: &FakeDrive) -> Vec<String> {
    drive
        .tree()
        .into_iter()
        .filter(|(_, f)| f.app_properties.get(TAG).map(String::as_str) == Some(TAG_VALUE))
        .map(|(p, _)| p)
        .collect()
}

/// What an older version left on Drive: `EmuDome/gba/1a2b/game.sav`, no tag anywhere.
async fn legacy_tree(drive: &FakeDrive, sav: &[u8]) -> (String, String) {
    let root = drive
        .create_folder(ROOT, "EmuDome", &Properties::new())
        .await
        .unwrap();
    let gba = drive
        .create_folder(&root.id, "gba", &Properties::new())
        .await
        .unwrap();
    let game = drive
        .create_folder(&gba.id, "1a2b", &Properties::new())
        .await
        .unwrap();
    let file = drive
        .create(
            &game.id,
            "game.sav",
            &Properties::new(),
            Content::Bytes(sav.to_vec()),
        )
        .await
        .unwrap();
    (root.id, file.id)
}

#[test]
fn names_are_trimmed_and_never_empty() {
    assert_eq!(clean_name("  Giochi  ").as_deref(), Some("Giochi"));
    assert_eq!(clean_name(" \t "), None);
    assert_eq!(clean_name(&"x".repeat(300)).map(|n| n.len()), Some(255));
    assert_eq!(
        folder_url("abc"),
        "https://drive.google.com/drive/folders/abc"
    );
}

#[tokio::test]
async fn the_older_versions_folder_is_adopted_where_it_is_with_its_files_and_base() {
    let drive = FakeDrive::new();
    let (root_id, sav_id) = legacy_tree(&drive, b"sav-1").await;
    // The desktop synced before the tag: its index has the save's base.
    let dir = TestDir::new("root-legacy");
    dir.write("saves/gba/1a2b/game.sav", b"sav-2");
    let mut index = SyncIndex::open(&dir.path("sync"));
    index
        .set(
            "gba/1a2b/game.sav",
            Entry {
                id: sav_id.clone(),
                md5: md5_hex(b"sav-1"),
                modified: 1,
                size: 5,
            },
        )
        .unwrap();
    let before: Vec<String> = drive.tree().into_iter().map(|(p, _)| p).collect();

    let found = resolve(&drive, &mut index, Want::Write)
        .await
        .unwrap()
        .unwrap();
    assert_eq!(found.id, root_id, "the same folder, never a new one");
    assert_eq!(tagged(&drive), vec!["EmuDome"]);
    let after: Vec<String> = drive.tree().into_iter().map(|(p, _)| p).collect();
    assert_eq!(after, before, "nothing moved, copied or made");
    assert_eq!(index.root().unwrap().id, root_id);
    assert!(index.get("gba/1a2b/game.sav").is_some(), "base kept");

    // The base still works: the local change is a push, not a conflict.
    let area = Area::game(&dir.path("saves"), &key(), Properties::new());
    let out = Syncer::new(&drive, &mut index, device("pc"))
        .run(&area, Direction::Both)
        .await
        .unwrap();
    assert_eq!(out.pushed, vec!["gba/1a2b/game.sav"]);
    assert!(out.conflicts.is_empty());
    assert_eq!(drive.content(&sav_id).unwrap(), b"sav-2", "same file id");
    assert_eq!(tagged(&drive), vec!["EmuDome"]);
}

#[tokio::test]
async fn a_lookup_makes_nothing_and_a_write_makes_the_tagged_folder() {
    let drive = FakeDrive::new();
    let dir = TestDir::new("root-none");
    let mut index = SyncIndex::open(&dir.path("sync"));
    assert_eq!(resolve(&drive, &mut index, Want::Look).await.unwrap(), None);
    assert!(drive.tree().is_empty());
    assert_eq!(index.root(), None);
    let made = resolve(&drive, &mut index, Want::Write)
        .await
        .unwrap()
        .unwrap();
    assert_eq!(made.name, "EmuDome");
    assert_eq!(made.parents, vec![ROOT.to_owned()]);
    assert_eq!(tagged(&drive), vec!["EmuDome"]);
    assert_eq!(index.root().unwrap().id, made.id);
}

#[tokio::test]
async fn moved_and_renamed_on_drive_it_is_still_found_and_its_name_refreshed() {
    let drive = FakeDrive::new();
    let dir = TestDir::new("root-moved");
    dir.write("saves/gba/1a2b/game.sav", b"sav-1");
    let mut index = SyncIndex::open(&dir.path("sync"));
    let area = Area::game(&dir.path("saves"), &key(), Properties::new());
    Syncer::new(&drive, &mut index, device("pc"))
        .push_after_exit(&area, 5_000)
        .await
        .unwrap();
    let root = index.root().unwrap().clone();
    // The user makes a folder of their own and moves EmuDome's into it, renamed.
    let mine = drive
        .create_folder(ROOT, "Backup", &Properties::new())
        .await
        .unwrap();
    drive.move_to(&root.id, &mine.id);
    drive.rename_as_user(&root.id, "Salvataggi");

    let found = resolve(&drive, &mut index, Want::Write)
        .await
        .unwrap()
        .unwrap();
    assert_eq!(found.id, root.id);
    assert_eq!(index.root().unwrap().name, "Salvataggi");
    // Another device finds it too, by its tag.
    let other = TestDir::new("root-moved-other");
    let mut other_index = SyncIndex::open(&other.path("sync"));
    let area = Area::game(&other.path("saves"), &key(), Properties::new());
    let out = Syncer::new(&drive, &mut other_index, device("phone"))
        .run(&area, Direction::Pull)
        .await
        .unwrap();
    assert_eq!(out.pulled, vec!["gba/1a2b/game.sav"]);
    assert_eq!(
        fs::read(other.path("saves/gba/1a2b/game.sav")).unwrap(),
        b"sav-1"
    );
    assert_eq!(
        tagged(&drive),
        vec!["Backup/Salvataggi"],
        "no second folder"
    );
}

#[tokio::test]
async fn of_two_folders_the_oldest_is_used_until_the_user_chooses_the_other() {
    let drive = FakeDrive::new();
    let mut props = Properties::new();
    props.insert(TAG.into(), TAG_VALUE.into());
    let old = drive.create_folder(ROOT, "EmuDome", &props).await.unwrap();
    let new = drive.create_folder(ROOT, "Giochi", &props).await.unwrap();
    let dir = TestDir::new("root-two");
    let mut index = SyncIndex::open(&dir.path("sync"));
    let found = resolve(&drive, &mut index, Want::Write)
        .await
        .unwrap()
        .unwrap();
    assert_eq!(found.id, old.id);
    index
        .set(
            "gba/1a2b/game.sav",
            Entry {
                id: "x".into(),
                md5: "aa".into(),
                modified: 1,
                size: 1,
            },
        )
        .unwrap();

    let chosen = choose(&drive, &mut index, &new.id).await.unwrap();
    assert_eq!(chosen.id, new.id);
    assert_eq!(index.root().unwrap().id, new.id);
    assert!(
        !index.has_entries(),
        "another folder: the base is forgotten"
    );
    let again = resolve(&drive, &mut index, Want::Write)
        .await
        .unwrap()
        .unwrap();
    assert_eq!(again.id, new.id, "the choice sticks");
    let all: Vec<String> = candidates(&drive)
        .await
        .unwrap()
        .all()
        .into_iter()
        .map(|f| f.name)
        .collect();
    assert_eq!(all, vec!["EmuDome", "Giochi"]);
    assert!(matches!(
        choose(&drive, &mut index, "nope").await,
        Err(SyncError::NotFound(_))
    ));
    assert_eq!(
        index.root().unwrap().id,
        new.id,
        "a refused choice changes nothing"
    );
}

#[tokio::test]
async fn the_untagged_folder_is_offered_and_tagged_once_chosen() {
    let drive = FakeDrive::new();
    let (root_id, _) = legacy_tree(&drive, b"sav").await;
    let found = candidates(&drive).await.unwrap().all();
    assert_eq!(found.len(), 1);
    assert_eq!(found[0].id, root_id);
    let dir = TestDir::new("root-choose-legacy");
    let mut index = SyncIndex::open(&dir.path("sync"));
    choose(&drive, &mut index, &root_id).await.unwrap();
    assert_eq!(tagged(&drive), vec!["EmuDome"]);
}

#[tokio::test]
async fn a_folder_trashed_on_drive_is_made_again_with_the_users_name_and_no_base() {
    let drive = FakeDrive::new();
    let dir = TestDir::new("root-trashed");
    let mut index = SyncIndex::open(&dir.path("sync"));
    let made = create(&drive, &mut index, "  Giochi  ").await.unwrap();
    assert_eq!(made.name, "Giochi");
    index
        .set(
            "gba/1a2b/game.sav",
            Entry {
                id: "x".into(),
                md5: "aa".into(),
                modified: 1,
                size: 1,
            },
        )
        .unwrap();
    drive.trash_as_user(&made.id);
    assert_eq!(resolve(&drive, &mut index, Want::Look).await.unwrap(), None);
    let again = resolve(&drive, &mut index, Want::Write)
        .await
        .unwrap()
        .unwrap();
    assert_ne!(again.id, made.id);
    assert_eq!(again.name, "Giochi");
    assert!(!index.has_entries());
}

#[tokio::test]
async fn an_empty_name_is_refused_and_a_rename_reaches_drive() {
    let drive = FakeDrive::new();
    let dir = TestDir::new("root-rename");
    let mut index = SyncIndex::open(&dir.path("sync"));
    assert!(create(&drive, &mut index, "   ").await.is_err());
    assert!(drive.tree().is_empty(), "nothing made");
    assert!(matches!(
        rename(&drive, &mut index, "Nuovo").await,
        Err(SyncError::NotFound(_))
    ));
    let made = create(&drive, &mut index, "EmuDome").await.unwrap();
    assert!(rename(&drive, &mut index, " ").await.is_err());
    let renamed = rename(&drive, &mut index, " Nuovo ").await.unwrap();
    assert_eq!(renamed.id, made.id);
    assert_eq!(drive.get(&made.id).await.unwrap().name, "Nuovo");
    assert_eq!(index.root().unwrap().name, "Nuovo");
}
