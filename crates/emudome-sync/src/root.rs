//! EmuDome's own folder on Drive (docs/decisions.md, «EmuDome's folder on Drive»): the folder
//! everything else goes under (the consoles' and games' folders of [`crate::layout`], `settings/`,
//! `library/`, `games/`).
//!
//! EmuDome proposes its name («EmuDome») and the user may choose another, or pick a folder of
//! EmuDome already on Drive (another device's, maybe moved into a sub-folder). The folder carries
//! the `appProperties` key [`TAG`] = [`TAG_VALUE`], so it is found by it anywhere in Drive: the
//! user may rename or move it on the Drive website or app and nothing breaks. With the
//! `drive.file` scope only folders EmuDome made are seen: «pick a folder» means one of those.
//! The sub-folders are found by their own `appProperties` ([`crate::layout`]), `settings/` and
//! `library/` by their fixed names.
//!
//! The sync index keeps the folder's id and name ([`crate::index::RootFolder`]): the id finds it
//! again, the name is shown and used to make it again (Drive is the truth: the name is refreshed
//! from Drive whenever the folder is found).
//!
//! Which folder ([`resolve`]):
//! 1. the one the index remembers, while Drive still has it with the tag (not trashed);
//! 2. on a device that synced before the tag existed (an index with entries, no folder
//!    remembered): the folder that code used, the oldest `EmuDome` in «My Drive»: tagged where
//!    it is and adopted with this device's base;
//! 3. a folder with the tag (several: the oldest; the user picks another with [`choose`]);
//! 4. the `EmuDome` folder in «My Drive» that an older version made, without the tag: tagged
//!    where it is and adopted, never moved nor copied;
//! 5. none: made in «My Drive» with the name kept in the index, else «EmuDome», and the tag
//!    (only when the caller writes: a lookup alone makes nothing).
//!
//! Only a write ([`Want::Write`]), [`choose`], [`create`] and the upgrade of step 2 remember a
//! folder the index does not have yet: a lookup ([`Want::Look`]) answers 3 or 4 read only, so a
//! listing shown right after a sign-in never answers the folder question for the user.
//!
//! Whenever the folder becomes another one than the base was made in, the index forgets its
//! entries in the same write ([`SyncIndex::set_root`]): with no base, two sides that differ are a
//! conflict the user is asked about, never an overwrite (engineering rule 1).

use std::collections::BTreeMap;

use crate::drive::{DriveApi, Properties, RemoteFile, ROOT};
use crate::index::{RootFolder, SyncIndex};
use crate::SyncError;

/// The `appProperties` key that marks EmuDome's folder.
pub const TAG: &str = "emudomeRoot";
/// Its value.
pub const TAG_VALUE: &str = "1";
/// The name EmuDome proposes, and the folder older versions made in «My Drive».
pub const DEFAULT_NAME: &str = "EmuDome";
/// A folder name is cut to this many characters.
pub const NAME_MAX: usize = 255;

/// The name the user typed, trimmed and cut to [`NAME_MAX`] characters; `None` when empty.
pub fn clean_name(name: &str) -> Option<String> {
    let trimmed = name.trim();
    (!trimmed.is_empty()).then(|| trimmed.chars().take(NAME_MAX).collect())
}

/// The folder `id` on the Drive website (opened by «Apri in Google Drive»).
pub fn folder_url(id: &str) -> String {
    format!("https://drive.google.com/drive/folders/{id}")
}

fn is_tagged(folder: &RemoteFile) -> bool {
    folder.app_properties.get(TAG).map(String::as_str) == Some(TAG_VALUE)
}

/// The `appProperties` of a folder EmuDome makes: the tag, and the layout of what goes under it
/// (a new folder has nothing older to adopt, `crate::layout`).
fn tag() -> Properties {
    let mut props = crate::layout::root_props();
    props.insert(TAG.into(), TAG_VALUE.into());
    props
}

/// The folders that can be EmuDome's: the tagged ones (oldest first), and the oldest `EmuDome`
/// in «My Drive» (which may be one of them).
pub struct Found {
    pub tagged: Vec<RemoteFile>,
    pub legacy: Option<RemoteFile>,
}

impl Found {
    /// Every candidate once: the tagged ones, then the untagged `EmuDome` of an older version.
    pub fn all(self) -> Vec<RemoteFile> {
        let mut out = self.tagged;
        if let Some(legacy) = self.legacy {
            if !out.iter().any(|f| f.id == legacy.id) {
                out.push(legacy);
            }
        }
        out
    }
}

/// The oldest `EmuDome` folder in «My Drive»: EmuDome's folder before the tag.
async fn legacy(drive: &impl DriveApi) -> Result<Option<RemoteFile>, SyncError> {
    Ok(drive.find(ROOT, DEFAULT_NAME).await?.filter(|f| f.folder))
}

/// Every folder that can be EmuDome's.
pub async fn candidates(drive: &impl DriveApi) -> Result<Found, SyncError> {
    Ok(Found {
        tagged: drive.find_tagged(TAG, TAG_VALUE).await?,
        legacy: legacy(drive).await?,
    })
}

/// Tags `folder` where it is, if it is not yet.
async fn adopt(drive: &impl DriveApi, folder: RemoteFile) -> Result<RemoteFile, SyncError> {
    if is_tagged(&folder) {
        return Ok(folder);
    }
    log::info!("cloud: Drive folder {} adopted as EmuDome's", folder.id);
    let mut set = BTreeMap::new();
    set.insert(TAG.to_owned(), Some(TAG_VALUE.to_owned()));
    drive.set_properties(&folder.id, &set).await
}

fn remember(index: &mut SyncIndex, folder: &RemoteFile, keep_base: bool) -> Result<(), SyncError> {
    index.set_root(
        RootFolder {
            id: folder.id.clone(),
            name: folder.name.clone(),
        },
        keep_base,
    )
}

/// What the caller of [`resolve`] does with the folder.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Want {
    /// Only reads (the Cloud screen's lists, a plan): makes nothing, tags nothing, and never
    /// remembers a folder the index does not have yet; the folder that would be used is answered
    /// read only (the folder question may still be open: the user's answer decides).
    Look,
    /// Writes into it (a push, a marker, a library list): made when missing, and remembered.
    Write,
}

/// EmuDome's folder, in the order the module says; made when missing only with [`Want::Write`].
pub async fn resolve(
    drive: &impl DriveApi,
    index: &mut SyncIndex,
    want: Want,
) -> Result<Option<RemoteFile>, SyncError> {
    let create = want == Want::Write;
    let tagged = drive.find_tagged(TAG, TAG_VALUE).await?;
    let known = index.root().cloned();
    if let Some(known) = &known {
        if let Some(found) = tagged.iter().find(|f| f.id == known.id) {
            if found.name != known.name {
                // Renamed on Drive (the website, another device): Drive is the truth.
                remember(index, found, true)?;
            }
            return Ok(Some(found.clone()));
        }
        log::warn!(
            "cloud: Drive folder {} is gone (trashed, deleted or no longer shared): looking again",
            known.id
        );
    }
    // A device that synced before the tag: its base was made in the oldest `EmuDome` of «My
    // Drive».
    let upgrading = known.is_none() && index.has_entries();
    let old = if upgrading || tagged.is_empty() {
        legacy(drive).await?
    } else {
        None
    };
    let (folder, keep_base) = match (old, tagged.into_iter().next()) {
        (Some(old), _) if upgrading => (adopt(drive, old).await?, true),
        // Never chosen on this device: a lookup answers it without remembering or tagging it.
        (old, first) if known.is_none() && !create => return Ok(first.or(old)),
        (_, Some(first)) => (first, false),
        (Some(old), None) => (adopt(drive, old).await?, false),
        (None, None) if create => {
            let name = known.map_or_else(|| DEFAULT_NAME.to_owned(), |k| k.name);
            let made = drive.create_folder(ROOT, &name, &tag()).await?;
            (made, false)
        }
        (None, None) => return Ok(None),
    };
    remember(index, &folder, keep_base)?;
    Ok(Some(folder))
}

/// The user picked the candidate `id` («Usa questa cartella»): tagged if it was the older
/// versions' `EmuDome`, and remembered. `NotFound`: not a candidate (any more).
pub async fn choose(
    drive: &impl DriveApi,
    index: &mut SyncIndex,
    id: &str,
) -> Result<RemoteFile, SyncError> {
    let found = candidates(drive).await?;
    let legacy_id = found.legacy.as_ref().map(|f| f.id.clone());
    let folder = found
        .all()
        .into_iter()
        .find(|f| f.id == id)
        .ok_or_else(|| SyncError::NotFound(format!("EmuDome folder {id}")))?;
    let keep_base = match index.root() {
        Some(known) => known.id == folder.id,
        None => !index.has_entries() || legacy_id.as_deref() == Some(id),
    };
    let folder = adopt(drive, folder).await?;
    remember(index, &folder, keep_base)?;
    Ok(folder)
}

/// A new folder named `name` (trimmed) in «My Drive», tagged and remembered («Crea la
/// cartella»). An empty name is refused before anything is made.
pub async fn create(
    drive: &impl DriveApi,
    index: &mut SyncIndex,
    name: &str,
) -> Result<RemoteFile, SyncError> {
    let name = clean_name(name).ok_or_else(|| SyncError::Request("empty folder name".into()))?;
    index.readable()?;
    let folder = drive.create_folder(ROOT, &name, &tag()).await?;
    remember(index, &folder, false)?;
    Ok(folder)
}

/// Gives EmuDome's folder the name `name` (trimmed) on Drive («Rinomina la cartella»).
/// `NotFound`: there is no folder yet.
pub async fn rename(
    drive: &impl DriveApi,
    index: &mut SyncIndex,
    name: &str,
) -> Result<RemoteFile, SyncError> {
    let name = clean_name(name).ok_or_else(|| SyncError::Request("empty folder name".into()))?;
    let folder = resolve(drive, index, Want::Look)
        .await?
        .ok_or_else(|| SyncError::NotFound("EmuDome's folder".into()))?;
    let renamed = drive.rename(&folder.id, &name).await?;
    remember(index, &renamed, true)?;
    Ok(renamed)
}

#[cfg(test)]
mod tests;
