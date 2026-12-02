//! The time a game was played on the user's other devices (Trello #185), as their library lists
//! on Google Drive last said: the library shows the total (this device's own time plus these),
//! and the game details each device's share. A device reinstalled has a new id, so its earlier
//! list is one more «other device»: nothing played is lost, nothing is counted twice.
//!
//! Kept in `library.json` by game id (not in a game's record), so a game that comes back to the
//! library later (its folder picked again after a reinstall) has its time at once. Pure: the
//! sync reads the lists, [`merge`] decides what is kept.

use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::GameKey;

/// One other device's time with one game. TypeScript: `PlayElsewhere`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct PlayElsewhere {
    /// The device's sync id (its list's name on Drive).
    pub device_id: String,
    /// The device's name, as its list says.
    pub device: String,
    pub play_time_secs: u64,
    /// Unix ms.
    pub last_played: Option<u64>,
}

/// One game of another device's list.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PlayedGame {
    pub id: GameKey,
    pub play_time_secs: u64,
    /// Unix ms.
    pub last_played: Option<u64>,
}

/// Another device's library list as read now.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DevicePlays {
    pub device_id: String,
    pub device: String,
    pub games: Vec<PlayedGame>,
}

/// What a read of Drive says about the other devices: the lists it could `read`, and the ids of
/// every device whose list is `present` on Drive (read or not). This device is in neither.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct OtherDevices {
    pub read: Vec<DevicePlays>,
    pub present: BTreeSet<String>,
}

/// The other devices' time by game id (its text), as `library.json` keeps it.
pub type Elsewhere = BTreeMap<String, Vec<PlayElsewhere>>;

/// The time kept after a read of Drive:
/// - a device whose list was read: its entries are what the list says now (a game it no longer
///   lists, or never played, has none);
/// - a device whose list is on Drive but could not be read now: its entries are kept as they were
///   (a failed download never takes time away);
/// - a device whose list is gone from Drive: its entries go.
///
/// Each game's entries are ordered by device name, then id.
pub fn merge(kept: &Elsewhere, now: &OtherDevices) -> Elsewhere {
    let read: BTreeSet<&str> = now.read.iter().map(|d| d.device_id.as_str()).collect();
    let mut out: Elsewhere = BTreeMap::new();
    for (game, entries) in kept {
        for e in entries {
            let unread = !read.contains(e.device_id.as_str());
            if unread && now.present.contains(&e.device_id) {
                out.entry(game.clone()).or_default().push(e.clone());
            }
        }
    }
    for device in &now.read {
        for g in &device.games {
            if g.play_time_secs == 0 && g.last_played.is_none() {
                continue;
            }
            out.entry(g.id.as_str().to_owned())
                .or_default()
                .push(PlayElsewhere {
                    device_id: device.device_id.clone(),
                    device: device.device.clone(),
                    play_time_secs: g.play_time_secs,
                    last_played: g.last_played,
                });
        }
    }
    for entries in out.values_mut() {
        entries.sort_by(|a, b| {
            (a.device.as_str(), a.device_id.as_str())
                .cmp(&(b.device.as_str(), b.device_id.as_str()))
        });
    }
    out
}

/// The total of a game: this device's `own` time and last play with the other devices'.
pub fn total(
    own_secs: u64,
    own_last: Option<u64>,
    elsewhere: &[PlayElsewhere],
) -> (u64, Option<u64>) {
    let secs = elsewhere
        .iter()
        .fold(own_secs, |sum, e| sum.saturating_add(e.play_time_secs));
    let last = elsewhere
        .iter()
        .filter_map(|e| e.last_played)
        .chain(own_last)
        .max();
    (secs, last)
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;

    use super::{merge, total, DevicePlays, Elsewhere, OtherDevices, PlayElsewhere, PlayedGame};
    use crate::GameKey;

    fn key(hex: &str) -> GameKey {
        GameKey::parse(&format!("gba:{hex}")).unwrap()
    }

    fn played(hex: &str, secs: u64, last: Option<u64>) -> PlayedGame {
        PlayedGame {
            id: key(hex),
            play_time_secs: secs,
            last_played: last,
        }
    }

    fn device(id: &str, name: &str, games: Vec<PlayedGame>) -> DevicePlays {
        DevicePlays {
            device_id: id.into(),
            device: name.into(),
            games,
        }
    }

    fn entry(id: &str, name: &str, secs: u64, last: Option<u64>) -> PlayElsewhere {
        PlayElsewhere {
            device_id: id.into(),
            device: name.into(),
            play_time_secs: secs,
            last_played: last,
        }
    }

    fn present(ids: &[&str]) -> BTreeSet<String> {
        ids.iter().map(|s| (*s).to_owned()).collect()
    }

    #[test]
    fn a_reinstalled_phone_gets_back_the_time_of_its_earlier_install() {
        // The old install's list (id «old») is still on Drive; this device is the new install.
        let now = OtherDevices {
            read: vec![device(
                "old",
                "Galaxy A71",
                vec![played("aa", 7200, Some(1_000))],
            )],
            present: present(&["old"]),
        };
        let merged = merge(&Elsewhere::new(), &now);
        assert_eq!(
            merged["gba:aa"],
            vec![entry("old", "Galaxy A71", 7200, Some(1_000))]
        );
        // A game not in the library yet keeps its time for when it comes back.
        assert_eq!(merged.len(), 1);
    }

    #[test]
    fn a_list_read_again_replaces_its_entries_and_drops_what_it_no_longer_lists() {
        let kept: Elsewhere = [
            ("gba:aa".to_owned(), vec![entry("pc", "PC", 60, Some(1))]),
            ("gba:bb".to_owned(), vec![entry("pc", "PC", 30, Some(2))]),
        ]
        .into();
        let now = OtherDevices {
            read: vec![device("pc", "PC", vec![played("aa", 120, Some(5))])],
            present: present(&["pc"]),
        };
        let merged = merge(&kept, &now);
        assert_eq!(merged["gba:aa"], vec![entry("pc", "PC", 120, Some(5))]);
        assert!(!merged.contains_key("gba:bb"));
    }

    #[test]
    fn a_list_that_could_not_be_read_keeps_its_time_and_a_list_gone_loses_it() {
        let kept: Elsewhere = [(
            "gba:aa".to_owned(),
            vec![
                entry("pc", "PC", 60, Some(1)),
                entry("tab", "Tablet", 30, None),
            ],
        )]
        .into();
        let now = OtherDevices {
            read: Vec::new(),
            // The PC's list is there but failed to download; the tablet's is gone.
            present: present(&["pc"]),
        };
        assert_eq!(
            merge(&kept, &now)["gba:aa"],
            vec![entry("pc", "PC", 60, Some(1))]
        );
    }

    #[test]
    fn a_game_never_played_on_a_device_has_no_entry_and_entries_are_ordered_by_name() {
        let now = OtherDevices {
            read: vec![
                device("z", "Tablet", vec![played("aa", 10, None)]),
                device(
                    "y",
                    "PC",
                    vec![played("aa", 20, None), played("bb", 0, None)],
                ),
            ],
            present: present(&["y", "z"]),
        };
        let merged = merge(&Elsewhere::new(), &now);
        assert_eq!(
            merged["gba:aa"],
            vec![entry("y", "PC", 20, None), entry("z", "Tablet", 10, None)]
        );
        assert!(!merged.contains_key("gba:bb"));
    }

    #[test]
    fn the_total_adds_every_device_and_takes_the_latest_play() {
        let elsewhere = [entry("pc", "PC", 3600, Some(50)), entry("t", "T", 60, None)];
        assert_eq!(total(600, Some(10), &elsewhere), (4260, Some(50)));
        assert_eq!(total(0, None, &[]), (0, None));
        assert_eq!(total(0, Some(70), &elsewhere), (3660, Some(70)));
        assert_eq!(total(u64::MAX, None, &elsewhere).0, u64::MAX, "never wraps");
    }
}
