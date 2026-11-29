//! The folders under EmuDome's folder on Drive, named for the user (Trello #186):
//!
//! ```text
//! EmuDome/
//!   Game Boy Advance/          a console's saves     console=gba, root=<EmuDome's id>
//!     Pokémon Emerald/         a game's saves        gameKey=gba:<hex>, root=<EmuDome's id>
//!       game.sav, slot1.state, …
//!   games/
//!     Game Boy Advance/        the game files        gamesConsole=gba, root=<EmuDome's id>
//!       Pokémon Emerald.gba                          game=gba:<hex>, title=…
//!   settings/  library/        by name, as before
//! ```
//!
//! A game's folder carries only its title (`Title (2)`, `Title (3)`… for another game of the
//! same console with the same title); its key (`<console>:<hex>`, rule 2) is never in a name or a
//! description, only in the `appProperties`, which only EmuDome sees. Every folder above is
//! **found by its `appProperties`**, never by its name, in one query
//! (`appProperties has { key='gameKey' and value='gba:<hex>' }`, [`find_game`]): the user may
//! rename one or move it anywhere inside EmuDome's folder and nothing breaks. `root` names the
//! EmuDome folder it belongs to, so the folders of another EmuDome folder (a test folder, an older
//! one) are never taken for this one's. A folder keeps the name it was made with: a title changed
//! later in the library does not rename it.
//!
//! The sync index keeps logical paths (`gba/<hex>/game.sav`), whatever the folders are called on
//! Drive: renaming a folder changes no entry, nothing is uploaded again or seen as deleted.
//!
//! Older versions named the folders by their ids (`gba/<hex>/`, `games/gba/<hex>.gba`). The first
//! time a device uses an EmuDome folder without [`LAYOUT_KEY`] = [`LAYOUT`], [`migrate`] adopts
//! what is there: each folder is tagged first (so it is found by its tag from then on, even if
//! the run stops halfway), then renamed in place (same Drive id: no file moved, copied or
//! uploaded again), and the EmuDome folder is marked last. Titles come from the library, then
//! from the library lists of the devices on Drive, then from the game files' `title`; a folder
//! whose title is not known yet keeps its old name until a run that knows it ([`name_game`]).

use std::collections::{BTreeMap, BTreeSet, HashMap};

use emudome_core::settings::ConsoleId;
use emudome_core::GameKey;

use crate::drive::{DriveApi, Properties, RemoteFile};
use crate::SyncError;

/// `appProperties` key of a game's folder: its key (`gba:<hex>`).
pub const GAME_KEY: &str = "gameKey";
/// `appProperties` key of a console's saves folder: the console's id (`gba`).
pub const CONSOLE_KEY: &str = "console";
/// `appProperties` key of a console's game files folder (under `games/`): the console's id.
pub const GAMES_CONSOLE_KEY: &str = "gamesConsole";
/// `appProperties` key of the folders above: the id of the EmuDome folder they belong to.
pub const ROOT_KEY: &str = "root";
/// `appProperties` key of a game's folder named [`UNTITLED`] by EmuDome for want of a title:
/// renamed by [`name_game`] once one is known (a folder the user named «Game» is left alone).
pub const UNTITLED_KEY: &str = "untitled";
/// `appProperties` key of EmuDome's folder: the layout of what is under it.
pub const LAYOUT_KEY: &str = "layout";
/// The layout this module writes.
pub const LAYOUT: &str = "2";
/// A game's folder or file whose title is not known.
pub const UNTITLED: &str = "Game";
/// A title is cut to this many characters in a name.
const TITLE_MAX: usize = 120;
/// The game files' folder under EmuDome's (`crate::sync::GAMES_FOLDER`).
const GAMES_FOLDER: &str = crate::sync::GAMES_FOLDER;
/// The library lists' folder under EmuDome's (`crate::sync::LIBRARY_FOLDER`).
const LIBRARY_FOLDER: &str = crate::sync::LIBRARY_FOLDER;

/// A console's folder name on Drive.
pub fn console_name(console: ConsoleId) -> &'static str {
    match console {
        ConsoleId::Gb => "Game Boy",
        ConsoleId::Gbc => "Game Boy Color",
        ConsoleId::Gba => "Game Boy Advance",
        ConsoleId::Nds => "Nintendo DS",
        ConsoleId::N3ds => "Nintendo 3DS",
    }
}

/// `title` as a name on Drive: control characters dropped, trimmed, at most [`TITLE_MAX`]
/// characters. `None` when nothing is left, or when it is a game key (what the app shows for a
/// game it has no title for: the key never goes into a name).
pub fn clean_title(title: &str) -> Option<String> {
    let kept: String = title
        .chars()
        .filter(|c| !c.is_control())
        .take(TITLE_MAX)
        .collect();
    let kept = kept.trim();
    (!kept.is_empty() && GameKey::parse(kept).is_err()).then(|| kept.to_owned())
}

/// `<base>.<ext>` (`<base>` without an extension), else `<base> (2)`, `<base> (3)`…: the first
/// name not in `taken`.
pub fn unique_name(base: &str, ext: &str, taken: &BTreeSet<String>) -> String {
    let name = |n: u32| {
        let stem = if n == 1 {
            base.to_owned()
        } else {
            format!("{base} ({n})")
        };
        if ext.is_empty() {
            stem
        } else {
            format!("{stem}.{ext}")
        }
    };
    (1..)
        .map(name)
        .find(|n| !taken.contains(n))
        .unwrap_or_else(|| base.to_owned())
}

/// Whether what is under EmuDome's folder `root` is already in this layout.
pub fn is_current(root: &RemoteFile) -> bool {
    root.app_properties.get(LAYOUT_KEY).map(String::as_str) == Some(LAYOUT)
}

/// The `appProperties` of a new EmuDome folder (besides its tag): nothing under it to adopt.
pub fn root_props() -> Properties {
    let mut props = Properties::new();
    props.insert(LAYOUT_KEY.into(), LAYOUT.into());
    props
}

fn tags(key: &str, value: &str, root: &str) -> Properties {
    let mut props = Properties::new();
    props.insert(key.into(), value.into());
    props.insert(ROOT_KEY.into(), root.into());
    props
}

fn set_of(props: &Properties) -> BTreeMap<String, Option<String>> {
    props
        .iter()
        .map(|(k, v)| (k.clone(), Some(v.clone())))
        .collect()
}

/// Whether `folder` belongs to the EmuDome folder `root`.
fn belongs(folder: &RemoteFile, root: &str) -> bool {
    folder.app_properties.get(ROOT_KEY).map(String::as_str) == Some(root)
}

/// The oldest folder of `root` tagged `key` = `value` (two devices may have made one at once:
/// the oldest is the one everybody uses).
async fn find_tagged_in(
    drive: &impl DriveApi,
    root: &str,
    key: &str,
    value: &str,
) -> Result<Option<RemoteFile>, SyncError> {
    Ok(drive
        .find_tagged(key, value)
        .await?
        .into_iter()
        .find(|f| belongs(f, root)))
}

/// The folder of `game`'s saves in `root`, wherever it is inside it: one query.
pub async fn find_game(
    drive: &impl DriveApi,
    root: &str,
    game: &GameKey,
) -> Result<Option<RemoteFile>, SyncError> {
    find_tagged_in(drive, root, GAME_KEY, game.as_str()).await
}

/// The folder of `console`'s saves in `root`, made in `root` when missing.
async fn ensure_console(
    drive: &impl DriveApi,
    root: &str,
    console: ConsoleId,
) -> Result<String, SyncError> {
    if let Some(found) = find_tagged_in(drive, root, CONSOLE_KEY, console.id()).await? {
        return Ok(found.id);
    }
    let props = tags(CONSOLE_KEY, console.id(), root);
    Ok(drive
        .create_folder(root, console_name(console), &props)
        .await?
        .id)
}

/// The names of the children of `parent`, but `except`.
async fn names_in(
    drive: &impl DriveApi,
    parent: &str,
    except: &str,
) -> Result<BTreeSet<String>, SyncError> {
    Ok(drive
        .list(parent)
        .await?
        .into_iter()
        .filter(|f| f.id != except)
        .map(|f| f.name)
        .collect())
}

/// The tags of `game`'s folder in `root`; marked [`UNTITLED_KEY`] when it has no title.
fn game_tags(game: &GameKey, root: &str, titled: bool) -> Properties {
    let mut props = tags(GAME_KEY, game.as_str(), root);
    if !titled {
        props.insert(UNTITLED_KEY.into(), "1".into());
    }
    props
}

/// A new folder for `game`'s saves in its console's folder, named by `title` (else
/// [`UNTITLED`]), with a number when another child has that name.
pub async fn create_game(
    drive: &impl DriveApi,
    root: &str,
    game: &GameKey,
    title: Option<&str>,
) -> Result<RemoteFile, SyncError> {
    let parent = ensure_console(drive, root, game.console()).await?;
    let taken = names_in(drive, &parent, "").await?;
    let name = unique_name(title.unwrap_or(UNTITLED), "", &taken);
    log::info!("cloud: Drive folder «{name}» made for {game}");
    drive
        .create_folder(&parent, &name, &game_tags(game, root, title.is_some()))
        .await
}

/// Whether `folder` still waits for its title: named [`UNTITLED`] by EmuDome, or still by
/// `game`'s hex (an older version's name, adopted before its title was known).
fn wants_title(folder: &RemoteFile, game: &GameKey) -> bool {
    folder.app_properties.contains_key(UNTITLED_KEY) || folder.name == game.hex()
}

/// Gives `folder` the name `title` if it still waits for one ([`wants_title`]). Any other name
/// is a title already, or the user's: left alone (a title changed later renames nothing).
pub async fn name_game(
    drive: &impl DriveApi,
    folder: &RemoteFile,
    game: &GameKey,
    title: &str,
) -> Result<(), SyncError> {
    if !wants_title(folder, game) {
        return Ok(());
    }
    let Some(parent) = folder.parents.first() else {
        return Ok(());
    };
    let taken = names_in(drive, parent, &folder.id).await?;
    drive
        .rename(&folder.id, &unique_name(title, "", &taken))
        .await?;
    if folder.app_properties.contains_key(UNTITLED_KEY) {
        let mut clear = BTreeMap::new();
        clear.insert(UNTITLED_KEY.to_owned(), None);
        drive.set_properties(&folder.id, &clear).await?;
    }
    Ok(())
}

/// The folder of `console`'s game files in `root` (`games/<console name>/`), made when missing.
pub async fn ensure_games_console(
    drive: &impl DriveApi,
    root: &str,
    console: ConsoleId,
) -> Result<String, SyncError> {
    if let Some(found) = find_tagged_in(drive, root, GAMES_CONSOLE_KEY, console.id()).await? {
        return Ok(found.id);
    }
    let games = match drive.find(root, GAMES_FOLDER).await?.filter(|f| f.folder) {
        Some(f) => f.id,
        None => {
            drive
                .create_folder(root, GAMES_FOLDER, &Properties::new())
                .await?
                .id
        }
    };
    let props = tags(GAMES_CONSOLE_KEY, console.id(), root);
    Ok(drive
        .create_folder(&games, console_name(console), &props)
        .await?
        .id)
}

/// A game file's key: its `game` property, else (older versions) its name `<hex>.<ext>` in the
/// folder of `console`.
pub fn game_file_key(file: &RemoteFile, console: Option<ConsoleId>) -> Option<GameKey> {
    if let Some(key) = file
        .app_properties
        .get("game")
        .and_then(|k| GameKey::parse(k).ok())
    {
        return Some(key);
    }
    let hex = file.name.split('.').next().unwrap_or(&file.name);
    GameKey::parse(&format!("{}:{hex}", console?.id())).ok()
}

/// The console a folder directly under EmuDome's (or under `games/`) stands for: its tag
/// `key`, else (older versions) a name that is a console's id.
fn console_of(folder: &RemoteFile, key: &str) -> Option<ConsoleId> {
    match folder.app_properties.get(key) {
        Some(id) => ConsoleId::from_id(id),
        None => ConsoleId::from_id(&folder.name),
    }
}

/// What older versions left under EmuDome's folder `root`, adopted in place (see the module):
/// every folder tagged, then renamed; files never moved, copied or uploaded. `known`: the titles
/// the caller knows (the library's). Stops at the first failure: what was tagged stays tagged and
/// the next run goes on (nothing is ever made twice: a tagged folder is found by its tag).
pub async fn migrate(
    drive: &impl DriveApi,
    root: &RemoteFile,
    known: &BTreeMap<GameKey, String>,
) -> Result<(), SyncError> {
    log::info!("cloud: Drive folder {}: adopting the older layout", root.id);
    let all = drive.list_all().await?;
    let mut kids: HashMap<&str, Vec<&RemoteFile>> = HashMap::new();
    for f in &all {
        for p in &f.parents {
            kids.entry(p.as_str()).or_default().push(f);
        }
    }
    let children = |id: &str| kids.get(id).cloned().unwrap_or_default();
    let named = |id: &str, name: &str| {
        children(id)
            .into_iter()
            .find(|f| f.folder && f.name == name)
    };

    // The titles: the library's, then each device's list, then the game files'.
    let mut titles: BTreeMap<GameKey, String> = known
        .iter()
        .filter_map(|(k, t)| clean_title(t).map(|t| (k.clone(), t)))
        .collect();
    if let Some(lists) = named(&root.id, LIBRARY_FOLDER) {
        for file in children(&lists.id) {
            if file.folder || !file.name.ends_with(".json") {
                continue;
            }
            match drive.download(&file.id).await {
                Ok(bytes) => {
                    for (key, title) in list_titles(&bytes) {
                        titles.entry(key).or_insert(title);
                    }
                }
                Err(e) => log::info!("cloud: library list {} not read: {e}", file.name),
            }
        }
    }

    // The game files: `games/<id>/<hex>.<ext>` → `games/<console name>/<title>.<ext>`.
    if let Some(games) = named(&root.id, GAMES_FOLDER) {
        for folder in children(&games.id).into_iter().filter(|f| f.folder) {
            let Some(console) = console_of(folder, GAMES_CONSOLE_KEY) else {
                continue;
            };
            if !folder.app_properties.contains_key(GAMES_CONSOLE_KEY) {
                let props = tags(GAMES_CONSOLE_KEY, console.id(), &root.id);
                drive.set_properties(&folder.id, &set_of(&props)).await?;
            }
            if folder.name == console.id() {
                drive.rename(&folder.id, console_name(console)).await?;
            }
            let files: Vec<&RemoteFile> = children(&folder.id)
                .into_iter()
                .filter(|f| !f.folder)
                .collect();
            let mut taken: BTreeSet<String> = files.iter().map(|f| f.name.clone()).collect();
            for file in files {
                let Some(key) = game_file_key(file, Some(console)) else {
                    continue;
                };
                let own = file
                    .app_properties
                    .get("title")
                    .and_then(|t| clean_title(t));
                if let Some(t) = &own {
                    titles.entry(key.clone()).or_insert_with(|| t.clone());
                }
                let (stem, ext) = file.name.split_once('.').unwrap_or((&file.name, ""));
                if stem != key.hex() {
                    continue;
                }
                let title = titles
                    .get(&key)
                    .cloned()
                    .unwrap_or_else(|| UNTITLED.to_owned());
                taken.remove(&file.name);
                let name = unique_name(&title, ext, &taken);
                drive.rename(&file.id, &name).await?;
                taken.insert(name);
            }
        }
    }

    // The saves: `<id>/<hex>/` → `<console name>/<title>/`.
    for folder in children(&root.id).into_iter().filter(|f| f.folder) {
        let Some(console) = console_of(folder, CONSOLE_KEY) else {
            continue;
        };
        if !folder.app_properties.contains_key(CONSOLE_KEY) {
            let props = tags(CONSOLE_KEY, console.id(), &root.id);
            drive.set_properties(&folder.id, &set_of(&props)).await?;
        }
        if folder.name == console.id() {
            drive.rename(&folder.id, console_name(console)).await?;
        }
        let games: Vec<&RemoteFile> = children(&folder.id)
            .into_iter()
            .filter(|f| f.folder)
            .collect();
        let mut taken: BTreeSet<String> = games.iter().map(|f| f.name.clone()).collect();
        for game in games {
            let tagged = game.app_properties.get(GAME_KEY);
            let parsed = match tagged {
                Some(k) => GameKey::parse(k),
                None => GameKey::parse(&format!("{}:{}", console.id(), game.name)),
            };
            // Not a key: a folder of the user's own.
            let Ok(key) = parsed else {
                continue;
            };
            let title = titles.get(&key);
            if tagged.is_none() {
                // Tagged first: found by its tag from now on, whatever happens next.
                let props = game_tags(&key, &root.id, title.is_some());
                drive.set_properties(&game.id, &set_of(&props)).await?;
            }
            // Renamed only while it has its old name (a run cut off after the tag goes on).
            if game.name != key.hex() {
                continue;
            }
            if tagged.is_some()
                && title.is_none()
                && !game.app_properties.contains_key(UNTITLED_KEY)
            {
                let mut mark = BTreeMap::new();
                mark.insert(UNTITLED_KEY.to_owned(), Some("1".to_owned()));
                drive.set_properties(&game.id, &mark).await?;
            }
            taken.remove(&game.name);
            let name = unique_name(title.map_or(UNTITLED, String::as_str), "", &taken);
            drive.rename(&game.id, &name).await?;
            taken.insert(name);
        }
    }

    let mut done = BTreeMap::new();
    done.insert(LAYOUT_KEY.to_owned(), Some(LAYOUT.to_owned()));
    drive.set_properties(&root.id, &done).await?;
    log::info!("cloud: Drive folder {}: layout {LAYOUT}", root.id);
    Ok(())
}

/// The titles of a device's library list (`crate::sync::library_snapshot`); nothing from a list
/// not understood.
fn list_titles(bytes: &[u8]) -> Vec<(GameKey, String)> {
    #[derive(serde::Deserialize)]
    struct List {
        #[serde(default)]
        games: Vec<crate::sync::LibraryGame>,
    }
    match serde_json::from_slice::<List>(bytes) {
        Ok(list) => list
            .games
            .into_iter()
            .filter_map(|g| clean_title(&g.title).map(|t| (g.id, t)))
            .collect(),
        Err(e) => {
            log::info!("cloud: a library list was not understood: {e}");
            Vec::new()
        }
    }
}

#[cfg(test)]
mod tests;
