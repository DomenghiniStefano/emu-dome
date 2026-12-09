//! The patched game: an original ROM with its patches applied, and who it is.

use std::path::Path;

use crate::console::ConsoleId;
use crate::library::{console_of_extension, identify_bytes, Identity, NotAGame};
use crate::GameKey;

use super::{apply_all, supported, PatchError};

/// An original ROM with its patches applied.
#[derive(Debug)]
pub struct Patched {
    /// The patched ROM: what the core is given.
    pub rom: Vec<u8>,
    /// Who the patched game is: its key is the hash of [`Self::rom`], so it has saves of its own.
    pub identity: Identity,
    /// The game it comes from: kept as the link ([`super::store::write_link`]), never the key
    /// anything of the patched game is stored under.
    pub original: GameKey,
}

/// Why no patched game was made.
#[derive(Debug)]
pub enum ApplyError {
    /// The console takes no patches ([`supported`]).
    Unsupported(ConsoleId),
    /// The game has no patches: it is the original.
    NoPatches,
    /// The original is not a game (the library's own check, [`identify_bytes`]).
    OriginalNotAGame(NotAGame),
    /// The patch at `index` (0 is the first) was refused.
    Patch { index: usize, error: PatchError },
    /// The patches make something that is no longer a game of its console (a header the library
    /// does not accept).
    PatchedNotAGame(NotAGame),
    /// The patches leave the ROM as it was: the same game, not another one.
    Unchanged,
}

/// The patched game of `original` (the ROM's bytes; `name` gives only its extension and its title)
/// with `patches` applied in order. Its identity comes from the patched content like any ROM's
/// ([`identify_bytes`]): the game's key is the hash of the patched bytes, so the saves of the
/// patched game are its own and never the original's (docs/decisions.md).
pub fn patched<P: AsRef<[u8]>>(
    name: &Path,
    original: &[u8],
    patches: &[P],
) -> Result<Patched, ApplyError> {
    let console = name
        .extension()
        .and_then(|e| console_of_extension(&e.to_string_lossy()))
        .ok_or(ApplyError::OriginalNotAGame(NotAGame::Extension))?;
    if !supported(console) {
        return Err(ApplyError::Unsupported(console));
    }
    if patches.is_empty() {
        return Err(ApplyError::NoPatches);
    }
    let original_identity = identify_bytes(name, original).map_err(ApplyError::OriginalNotAGame)?;
    let rom = apply_all(original, patches)
        .map_err(|(index, error)| ApplyError::Patch { index, error })?;
    let identity = identify_bytes(name, &rom).map_err(ApplyError::PatchedNotAGame)?;
    if identity.id == original_identity.id {
        return Err(ApplyError::Unchanged);
    }
    Ok(Patched {
        rom,
        identity,
        original: original_identity.id,
    })
}
