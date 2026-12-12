//! The saved mappings: `<app local data>/local-settings/pad-mappings.json`,
//! `{ "$schema": 1, "mappings": [{ "guid", "name", "line" }] }`, one entry per model of
//! controller (its GUID, lowercase). Per device and never synced: a mapping describes the numbers
//! THIS system gives a model's inputs.
//!
//! Written only through [`crate::write_atomic`]. A file that is there but cannot be read (an I/O
//! error, not JSON, a newer layout) is never overwritten (engineering rule 1): every change is
//! refused with [`StoreError::Read`] until it reads again, and nothing from it is applied.

use std::io;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use super::SavedMapping;
use crate::write_atomic;

/// The file's name, inside `local-settings/`.
pub const FILE: &str = "pad-mappings.json";

/// The layout this version writes and reads.
const SCHEMA: u32 = 1;

#[derive(Serialize, Deserialize)]
struct Stored {
    #[serde(rename = "$schema")]
    schema: u32,
    mappings: Vec<SavedMapping>,
}

/// Why a change to the saved mappings was refused.
#[derive(Debug)]
pub enum StoreError {
    /// The file is there but cannot be read: it was not touched.
    Read(io::Error),
    /// The file could not be written: it was not touched.
    Write(io::Error),
}

/// The file of saved mappings.
#[derive(Clone, Debug)]
pub struct Store {
    path: PathBuf,
}

impl Store {
    pub fn new(path: PathBuf) -> Self {
        Store { path }
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    /// The saved mappings; none when there is no file. `Err` when it is there and unreadable.
    pub fn read(&self) -> io::Result<Vec<SavedMapping>> {
        let text = match crate::atomic::read_text(&self.path) {
            Ok(text) => text,
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(e) => return Err(e),
        };
        let stored: Stored = serde_json::from_str(&text)
            .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))?;
        if stored.schema > SCHEMA {
            return Err(io::Error::other(format!(
                "layout {} is newer than {SCHEMA}",
                stored.schema
            )));
        }
        Ok(stored.mappings)
    }

    /// Records `entry` (replacing the one with its GUID): the whole list after it.
    pub fn save(&self, entry: SavedMapping) -> Result<Vec<SavedMapping>, StoreError> {
        let mut all = self.read().map_err(StoreError::Read)?;
        let guid = entry.guid.to_ascii_lowercase();
        let entry = SavedMapping { guid, ..entry };
        match all.iter().position(|m| m.guid == entry.guid) {
            Some(i) => all[i] = entry,
            None => all.push(entry),
        }
        self.write(&all)?;
        Ok(all)
    }

    /// Forgets the mapping of `guid` (one that is not there is fine): the whole list after it.
    pub fn delete(&self, guid: &str) -> Result<Vec<SavedMapping>, StoreError> {
        let mut all = self.read().map_err(StoreError::Read)?;
        let guid = guid.to_ascii_lowercase();
        let before = all.len();
        all.retain(|m| m.guid != guid);
        if all.len() != before {
            self.write(&all)?;
        }
        Ok(all)
    }

    fn write(&self, all: &[SavedMapping]) -> Result<(), StoreError> {
        let bytes = serde_json::to_vec_pretty(&Stored {
            schema: SCHEMA,
            mappings: all.to_vec(),
        })
        .map_err(|e| StoreError::Write(io::Error::other(e)))?;
        write_atomic(&self.path, &bytes).map_err(StoreError::Write)
    }
}
