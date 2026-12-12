//! The «in use on <device>» marker: a game being played on one device, told to the others. It
//! never blocks: the interface says the game is open elsewhere (or its saves still on their way)
//! and the user plays on, the conflict rule catching what both devices then change.
//!
//! Kept as `appProperties` of the game's Drive folder (`EmuDome/<console>/<title>/`): the device
//! id and name, when the game started there and the last heartbeat, and the marker's [`Phase`]
//! (#195):
//! - [`Phase::Open`]: the game runs there, its heartbeat refreshed every [`HEARTBEAT`]. A
//!   heartbeat older than [`STALE_AFTER`] is a device that stopped without closing (crash,
//!   battery, no network) and counts as free.
//! - [`Phase::Closing`]: the game closed there and its saves are going up: written as soon as
//!   its thread ended, before the push, with the push's bytes done / in all, refreshed while it
//!   runs (looked at every [`CLOSING_REFRESH`], written when it moved and at least every
//!   [`CLOSING_BEAT`]) and removed when the push went through. A closing marker not refreshed
//!   for [`CLOSING_STALE`] is a push that stopped (the network or the device gone): its saves did
//!   not all arrive, so it counts as not uploaded.
//! - [`Phase::NotUploaded`]: the game closed there at `closed` but its push did not run (the
//!   settings, mobile data with «Solo con Wi-Fi») or failed. It never goes stale: Drive's saves
//!   stay older until that device pushes them (which takes the marker off), or until another
//!   device plays the game anyway (its heartbeat replaces the marker). «That device» is its id
//!   ([`crate::index::SyncIndex::device_id`]), never its name: a device whose data was cleared
//!   has a new id, and its old id's marker is another device's to it, told by its name (#407).
//!
//! Older builds know only the four `inUse*` keys of [`Phase::Open`]. The phase lives in keys of
//! its own, tied to the heartbeat they were written with (`inUseStateBeat` = `inUseBeat`), so:
//! - an older build reading a closing marker sees the game open there (its beat is fresh while
//!   the push runs) until it is removed, and one reading a not-uploaded marker sees it open for
//!   [`STALE_AFTER`] after the close, then free: what it showed before at every close;
//! - an older build's heartbeat rewrites the four keys with a new beat: the phase keys left
//!   behind no longer match and the marker reads as open; its release removes the four keys,
//!   leaving no device: no marker at all.
//!
//! A device writes the phases after the close only over its own marker or over none
//! ([`may_mark`]): another device's marker is never touched (a heartbeat, though, takes the game
//! over as before: playing anyway replaces whatever marker is there).

use std::collections::BTreeMap;

use serde::Serialize;
use ts_rs::TS;

use crate::drive::Properties;

/// How often a device playing the game refreshes its marker, ms.
pub const HEARTBEAT: u64 = 2 * 60 * 1000;
/// A heartbeat older than this is stale, ms (several missed heartbeats).
pub const STALE_AFTER: u64 = 10 * 60 * 1000;
/// How often a closing marker is looked at while the push runs, ms: written again when its
/// progress moved since, so a device waiting for it sees the bytes arrive.
pub const CLOSING_REFRESH: u64 = 5 * 1000;
/// A closing marker is written again at least this often while the push runs, ms, even with no
/// progress (a large file going up).
pub const CLOSING_BEAT: u64 = 30 * 1000;
/// A closing marker not refreshed for this long is a push that stopped, ms: four missed
/// [`CLOSING_BEAT`]s. Short, because another device waits on it with its game about to start: a
/// push that died shows as «not uploaded» within two minutes instead of a wait with no end; long
/// enough that a slow upload, written again every [`CLOSING_BEAT`] whatever it moved, is never
/// taken for a dead one.
pub const CLOSING_STALE: u64 = 2 * 60 * 1000;

const DEVICE: &str = "inUseDevice";
const NAME: &str = "inUseName";
const SINCE: &str = "inUseSince";
const BEAT: &str = "inUseBeat";
const STATE: &str = "inUseState";
const STATE_BEAT: &str = "inUseStateBeat";
const CLOSED: &str = "inUseClosed";
const DONE: &str = "inUseDone";
const TOTAL: &str = "inUseTotal";

const CLOSING: &str = "closing";
const NOT_UPLOADED: &str = "notUploaded";

/// Where the game is on the device holding the marker.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Phase {
    /// It runs there.
    Open,
    /// It closed at `closed` (Unix ms) and its saves are going up: `done` of `total` bytes.
    Closing { closed: u64, done: u64, total: u64 },
    /// It closed at `closed` (Unix ms) and its saves did not go up.
    NotUploaded { closed: u64 },
}

impl Phase {
    /// When the game closed, for a phase after the close.
    pub fn closed(&self) -> Option<u64> {
        match self {
            Phase::Open => None,
            Phase::Closing { closed, .. } | Phase::NotUploaded { closed } => Some(*closed),
        }
    }
}

/// A marker as stored.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Marker {
    pub device: String,
    pub name: String,
    /// Unix ms.
    pub since: u64,
    /// Unix ms of the last heartbeat (of the last write, after the close).
    pub beat: u64,
    pub phase: Phase,
}

impl Marker {
    /// The marker in a folder's `appProperties`, if it has a whole one.
    pub fn read(props: &Properties) -> Option<Self> {
        let beat: u64 = props.get(BEAT)?.parse().ok()?;
        Some(Self {
            device: props.get(DEVICE)?.clone(),
            name: props.get(NAME).cloned().unwrap_or_default(),
            since: props.get(SINCE)?.parse().ok()?,
            beat,
            phase: read_phase(props, beat),
        })
    }

    /// The `appProperties` change that writes it (the keys of another phase removed).
    pub fn set(&self) -> BTreeMap<String, Option<String>> {
        let (state, closed, done, total) = match self.phase {
            Phase::Open => (None, None, None, None),
            Phase::Closing {
                closed,
                done,
                total,
            } => (Some(CLOSING), Some(closed), Some(done), Some(total)),
            Phase::NotUploaded { closed } => (Some(NOT_UPLOADED), Some(closed), None, None),
        };
        let text = |v: Option<u64>| v.map(|v| v.to_string());
        BTreeMap::from([
            (DEVICE.to_owned(), Some(self.device.clone())),
            (NAME.to_owned(), Some(self.name.clone())),
            (SINCE.to_owned(), Some(self.since.to_string())),
            (BEAT.to_owned(), Some(self.beat.to_string())),
            (STATE.to_owned(), state.map(str::to_owned)),
            (STATE_BEAT.to_owned(), state.map(|_| self.beat.to_string())),
            (CLOSED.to_owned(), text(closed)),
            (DONE.to_owned(), text(done)),
            (TOTAL.to_owned(), text(total)),
        ])
    }

    /// The `appProperties` change that removes it.
    pub fn clear() -> BTreeMap<String, Option<String>> {
        [
            DEVICE, NAME, SINCE, BEAT, STATE, STATE_BEAT, CLOSED, DONE, TOTAL,
        ]
        .into_iter()
        .map(|k| (k.to_owned(), None))
        .collect()
    }
}

/// The phase in `props`: one written with the heartbeat `beat`, else open (none, an older
/// build's heartbeat written over it, or a phase this build does not know).
fn read_phase(props: &Properties, beat: u64) -> Phase {
    let number = |k: &str| props.get(k).and_then(|v| v.parse::<u64>().ok());
    if number(STATE_BEAT) != Some(beat) {
        return Phase::Open;
    }
    let closed = number(CLOSED).unwrap_or(beat);
    match props.get(STATE).map(String::as_str) {
        Some(CLOSING) => Phase::Closing {
            closed,
            done: number(DONE).unwrap_or(0),
            total: number(TOTAL).unwrap_or(0),
        },
        Some(NOT_UPLOADED) => Phase::NotUploaded { closed },
        Some(other) => {
            log::info!("cloud: an «in use» marker in an unknown state {other}: read as open");
            Phase::Open
        }
        None => Phase::Open,
    }
}

/// Whether a game is in use, for this device. TypeScript: `CloudInUse`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[ts(export_to = "app/", rename = "CloudInUse")]
pub enum InUse {
    /// Nobody plays it (or the last device stopped answering while it played).
    Free,
    /// This device holds the marker.
    Here,
    /// Open on another device: `name`, since `since` (Unix ms), last heard of at `beat`.
    Elsewhere { name: String, since: u64, beat: u64 },
    /// Closed on another device, `name`, whose saves are going up now: `done` of `total` bytes
    /// (`total` 0: not measured yet), last heard of at `beat` (Unix ms).
    Closing {
        name: String,
        done: u64,
        total: u64,
        beat: u64,
    },
    /// Closed on another device, `name`, at `closed` (Unix ms), its saves not on Drive: the push
    /// did not run, failed, or stopped answering.
    NotUploaded { name: String, closed: u64 },
}

/// What `marker` means for `device` at `now` (Unix ms). A beat ahead of this clock (clocks
/// differ) is fresh, never stale.
pub fn in_use(marker: Option<&Marker>, device: &str, now: u64) -> InUse {
    let Some(m) = marker else {
        return InUse::Free;
    };
    if m.device == device {
        return InUse::Here;
    }
    let silent = now.saturating_sub(m.beat);
    match m.phase {
        Phase::Open if silent > STALE_AFTER => InUse::Free,
        Phase::Open => InUse::Elsewhere {
            name: m.name.clone(),
            since: m.since,
            beat: m.beat,
        },
        Phase::Closing { closed, .. } if silent > CLOSING_STALE => InUse::NotUploaded {
            name: m.name.clone(),
            closed,
        },
        Phase::Closing { done, total, .. } => InUse::Closing {
            name: m.name.clone(),
            done,
            total,
            beat: m.beat,
        },
        Phase::NotUploaded { closed } => InUse::NotUploaded {
            name: m.name.clone(),
            closed,
        },
    }
}

/// Whether this device should write its heartbeat now (its marker last written at `beat`).
pub fn heartbeat_due(beat: u64, now: u64) -> bool {
    now.saturating_sub(beat) >= HEARTBEAT
}

/// Whether a closing marker last written at `written` with `progress` (bytes done, in all) is
/// written again at `now`, the push at `moved`: when the push moved, or after [`CLOSING_BEAT`].
pub fn closing_refresh_due(
    written: u64,
    progress: (u64, u64),
    now: u64,
    moved: (u64, u64),
) -> bool {
    moved != progress || now.saturating_sub(written) >= CLOSING_BEAT
}

/// Whether this device may write a phase after the close over `current`: its own marker, or
/// none. Another device's marker is never touched.
pub fn may_mark(current: Option<&Marker>, device: &str) -> bool {
    current.is_none_or(|m| m.device == device)
}

#[cfg(test)]
mod tests;
