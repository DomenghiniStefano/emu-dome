//! ROM patches (L09, Trello #289): IPS, UPS and BPS read and applied to a ROM held in memory, the
//! files a game's patches are kept in, and the identity of the patched game. Written here, no
//! crate: the three formats are small, and a patch is a file from anywhere, so every read is
//! bounds-checked and a damaged or hostile patch ends in a [`PatchError`], never a panic.
//!
//! - [`apply`] / [`apply_all`]: pure functions on byte slices. UPS and BPS carry the CRC-32 of the
//!   ROM they were made for, of the ROM they make and of themselves, all three checked: a patch
//!   for another ROM is refused ([`PatchError::WrongSourceSize`], [`PatchError::SourceChecksum`]),
//!   never applied to the wrong bytes. IPS has no checksum, so it is applied to whatever it is
//!   given. The result is at most [`MAX_OUTPUT`] bytes.
//! - [`inspect`]: what a patch says about itself (its format, the ROM size and CRC-32 it was made
//!   for), without a ROM.
//! - [`store`]: the patches of a game, kept in its saves folder (`patches.json` and
//!   `patches/<sha1>.<ext>`), so the Drive sync carries them with the rest of it; the link of a
//!   patched game to its original (`patched-from.json`).
//! - [`patched`]: the patched ROM of an original and its identity, which is the hash of the
//!   patched content (docs/decisions.md: a ROM hack is a different game, with its own saves; the
//!   patch file syncs, the patched ROM does not). Never the original's identity.
//!
//! Which consoles ([`supported`]): GB, GBC, GBA and NDS, whose cores take the ROM as a buffer
//! (mGBA, melonDS DS). Azahar takes a path, and a 3DS game is changed by LayeredFS mods, a
//! different mechanism, so the 3DS has no patches.
//!
//! The backend exists and nothing calls it yet: opening a game does not apply patches, and the
//! patch screen (L09) is not built.

mod bps;
mod crc32;
mod game;
mod ips;
mod reader;
pub mod store;
#[cfg(test)]
mod tests;
mod ups;

use std::fmt;

use serde::{Deserialize, Serialize};

use crate::console::ConsoleId;

pub use game::{patched, ApplyError, Patched};

/// The largest ROM a patch may make (and take): the biggest Nintendo DS cartridge. A patch that
/// asks for more is refused before anything is allocated.
pub const MAX_OUTPUT: usize = 512 * 1024 * 1024;

/// The largest patch file taken: the ones in the wild are a few MiB at most.
pub const MAX_PATCH_BYTES: u64 = 64 * 1024 * 1024;

/// The format of a patch file.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    Ips,
    Ups,
    Bps,
}

impl Format {
    /// The format a file's first bytes say, `None` when they say none.
    pub fn of(patch: &[u8]) -> Option<Format> {
        if patch.starts_with(ips::MAGIC) {
            Some(Format::Ips)
        } else if patch.starts_with(ups::MAGIC) {
            Some(Format::Ups)
        } else if patch.starts_with(bps::MAGIC) {
            Some(Format::Bps)
        } else {
            None
        }
    }

    /// The extension a file of this format is kept under.
    pub fn extension(self) -> &'static str {
        match self {
            Format::Ips => "ips",
            Format::Ups => "ups",
            Format::Bps => "bps",
        }
    }
}

/// Why a patch was not applied. The interface will tell them apart; none holds a sentence.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PatchError {
    /// Not an IPS, UPS or BPS file.
    UnknownFormat,
    /// The file ends inside a field or a record.
    Truncated,
    /// A field no patch can hold: an overflowing number, a run outside the ROM, a copy of bytes
    /// not written yet, actions that do not end where the footer starts.
    Malformed,
    /// The result would pass [`MAX_OUTPUT`].
    TooLarge,
    /// The patch was made for a ROM of another size (UPS, BPS).
    WrongSourceSize,
    /// The patch was made for another ROM: its CRC-32 differs (UPS, BPS).
    SourceChecksum,
    /// The patched ROM is not the one the patch says it makes (UPS, BPS).
    TargetChecksum,
    /// The patch file is damaged: its own CRC-32 differs (UPS, BPS).
    PatchChecksum,
}

impl fmt::Display for PatchError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(match self {
            PatchError::UnknownFormat => "not an IPS, UPS or BPS patch",
            PatchError::Truncated => "the patch ends too soon",
            PatchError::Malformed => "the patch is damaged",
            PatchError::TooLarge => "the patched ROM would be too large",
            PatchError::WrongSourceSize => "the patch is for a ROM of another size",
            PatchError::SourceChecksum => "the patch is for another ROM",
            PatchError::TargetChecksum => "the patched ROM does not match what the patch makes",
            PatchError::PatchChecksum => "the patch file is damaged (checksum)",
        })
    }
}

impl std::error::Error for PatchError {}

/// What a patch says about itself.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Info {
    pub format: Format,
    /// The size of the ROM it was made for (UPS, BPS; IPS does not say).
    pub source_size: Option<u64>,
    /// The size of the ROM it makes (UPS, BPS).
    pub target_size: Option<u64>,
    /// The CRC-32 of the ROM it was made for (UPS, BPS).
    pub source_crc32: Option<u32>,
}

/// Reads a patch without a ROM: its format and, for UPS and BPS, the ROM it was made for. The
/// file's structure is checked as far as it can be without the ROM (an IPS file is walked to its
/// end, a UPS or BPS file's own CRC-32 and header are read).
pub fn inspect(patch: &[u8]) -> Result<Info, PatchError> {
    match Format::of(patch).ok_or(PatchError::UnknownFormat)? {
        Format::Ips => {
            ips::apply(&[], patch)?;
            Ok(Info {
                format: Format::Ips,
                source_size: None,
                target_size: None,
                source_crc32: None,
            })
        }
        Format::Ups => ups::info(patch),
        Format::Bps => bps::info(patch),
    }
}

/// `rom` with `patch` applied.
pub fn apply(rom: &[u8], patch: &[u8]) -> Result<Vec<u8>, PatchError> {
    match Format::of(patch).ok_or(PatchError::UnknownFormat)? {
        Format::Ips => ips::apply(rom, patch),
        Format::Ups => ups::apply(rom, patch),
        Format::Bps => bps::apply(rom, patch),
    }
}

/// `rom` with every patch applied in order, each to what the one before made. The error says
/// which patch (its index) failed.
pub fn apply_all<P: AsRef<[u8]>>(
    rom: &[u8],
    patches: &[P],
) -> Result<Vec<u8>, (usize, PatchError)> {
    let mut current: Option<Vec<u8>> = None;
    for (index, patch) in patches.iter().enumerate() {
        let source = current.as_deref().unwrap_or(rom);
        current = Some(apply(source, patch.as_ref()).map_err(|e| (index, e))?);
    }
    Ok(current.unwrap_or_else(|| rom.to_vec()))
}

/// Whether the core of `console` takes patches: the ones that take the ROM as a buffer. Azahar
/// (3DS) takes a path, and the 3DS is modded through LayeredFS, a different thing.
pub fn supported(console: ConsoleId) -> bool {
    match console {
        ConsoleId::Gb | ConsoleId::Gbc | ConsoleId::Gba | ConsoleId::Nds => true,
        ConsoleId::N3ds => false,
    }
}
