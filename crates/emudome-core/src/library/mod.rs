//! The game library: which games are on this device, what they are, how long they were played.
//!
//! - `identity.rs`: console, identity from the content (the game's [`crate::GameKey`]), title
//!   and icon of a ROM file (docs/feasibility.md, "Game identity").
//! - `scan.rs`: walks the library folders, identifying files (cached by path + size + mtime), and
//!   the picked document trees of Android (cached by document URI + size + mtime).
//! - `store.rs`: the database (`library.json`), the merge of a scan, flags, covers, play time,
//!   the user's name for a game.
//! - `details.rs`: what Game details › File e informazioni (L10) derives: region, core.
//! - `group.rs`: the regional versions of one game as a family, the version shown (#102).
//! - `elsewhere.rs`: the time played on the user's other devices, from their lists on Drive
//!   (#185): the library shows the total.
//!
//! Pure logic and file I/O only: the Tauri commands are in `app/src-tauri/src/library.rs`.

mod details;
pub mod elsewhere;
pub mod group;
pub mod identity;
pub mod scan;
mod store;

pub use details::{console_phase_pending, core_of, open_extensions, opens, region, Region};
pub use elsewhere::{DevicePlays, OtherDevices, PlayElsewhere, PlayedGame};
pub use group::Family;
pub use identity::{
    console_of_extension, identify, identify_bytes, identify_file, read_icon, read_icon_file, Icon,
    Identity, NotAGame, ReadSeek, EXTENSIONS,
};
pub use scan::{
    identify_cached, identify_open_file, list_when_ready, location_rank, scan, scan_with_documents,
    DocEntry, DocumentError, Documents, Found, OpenedDocument, ScanInput, ScanOutcome, Skipped,
    LOADING_BUDGET, OPEN_DEADLINE,
};
pub use store::{
    cover_colour, CacheEntry, CoverKind, GameRecord, HashCache, Library, ScanReport, NAME_MAX,
};

#[cfg(test)]
mod tests;
