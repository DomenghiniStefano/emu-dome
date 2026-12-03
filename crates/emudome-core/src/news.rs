//! «Novità» (Trello #209): what changed in each version of EmuDome, for the user.
//!
//! The notes live in one file of the repository, `release-notes.json` at its root, written by
//! hand before a release (docs/release.md): `{ "<x.y.z>": { "en": ["…"], "it": ["…"] } }`, one
//! line per change, newest version first. It is read here at build time (`include_str!`), so this
//! build carries the notes of its own version and every earlier one; `scripts/release.mjs`
//! refuses a release whose version has no entry, and `scripts/release-notes.mjs` writes the same
//! lines as Google Play's «What's new» texts. The file has no `$schema`: it is a source file of
//! this build, never read by another version.
//!
//! The interface shows them in Settings › Informazioni › Novità (`about.news`) and the
//! notification centre tells about a new version once per device ([`announce`]): a quiet entry
//! under the bell, never a popup (owner, 2026-12-03). Pure but for the marker's two file calls.

use std::io;
use std::path::Path;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// The notes file, as this build carries it.
const RELEASE_NOTES: &str = include_str!("../../../release-notes.json");

/// The most characters Google Play takes as one language's «What's new» text.
pub const PLAY_LIMIT: usize = 500;

/// One version's notes. TypeScript: `ReleaseNotes` (generated).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct ReleaseNotes {
    /// `x.y.z`, as `Cargo.toml` names it.
    #[serde(default)]
    pub version: String,
    /// One line per change, English (every language but Italian).
    pub en: Vec<String>,
    /// The same lines in Italian.
    pub it: Vec<String>,
}

/// A version as three numbers, for ordering; `None` for anything but `x.y.z`.
pub fn version_parts(version: &str) -> Option<(u64, u64, u64)> {
    let parts = version
        .split('.')
        .map(|p| {
            (!p.is_empty() && p.bytes().all(|b| b.is_ascii_digit()))
                .then(|| p.parse::<u64>().ok())
                .flatten()
        })
        .collect::<Option<Vec<u64>>>()?;
    match parts.as_slice() {
        [major, minor, patch] => Some((*major, *minor, *patch)),
        _ => None,
    }
}

/// The notes of a file's text, newest version first; why not.
pub fn parse(text: &str) -> Result<Vec<ReleaseNotes>, String> {
    let map: std::collections::BTreeMap<String, ReleaseNotes> =
        serde_json::from_str(text).map_err(|e| e.to_string())?;
    let mut notes = map
        .into_iter()
        .map(|(version, n)| {
            let parts = version_parts(&version).ok_or(format!("«{version}» is not x.y.z"))?;
            Ok((parts, ReleaseNotes { version, ..n }))
        })
        .collect::<Result<Vec<_>, String>>()?;
    notes.sort_by_key(|n| std::cmp::Reverse(n.0));
    Ok(notes.into_iter().map(|(_, n)| n).collect())
}

/// Every version's notes this build carries, newest first; none when the file is broken (a test
/// keeps it from ever being so).
pub fn all() -> Vec<ReleaseNotes> {
    parse(RELEASE_NOTES).unwrap_or_else(|e| {
        log::error!("release-notes.json not read: {e}");
        Vec::new()
    })
}

/// One language's lines as Google Play shows them: a bullet each, one per line
/// (`scripts/release-notes.mjs` writes the same).
pub fn play_text(lines: &[String]) -> String {
    lines
        .iter()
        .map(|l| format!("• {l}"))
        .collect::<Vec<_>>()
        .join("\n")
}

/// What to do about the notification of a new version, at a start.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Announce {
    /// Nothing to tell, nothing to remember (this version was told, or its turn already passed).
    Nothing,
    /// Remember `installed` as told without telling (a fresh install has nothing new to tell;
    /// the switch is off; this version has no notes; an older version than the one told).
    Remember,
    /// Add the «Novità» notice for `installed`, then remember it.
    Tell,
}

/// The decision at a start, from the version that runs, the one told last on this device (the
/// marker; `None`: never), whether this device was used before (the first run done or a library
/// set up: an update, not a fresh install), whether `general.news` is on, and whether the notes
/// have an entry for `installed`.
pub fn announce(
    installed: &str,
    told: Option<&str>,
    used_before: bool,
    switch_on: bool,
    has_notes: bool,
) -> Announce {
    if told == Some(installed) {
        return Announce::Nothing;
    }
    let newer = match told {
        // An older build never left a marker: the first version with notes on a device in use.
        None => used_before,
        Some(t) => match (version_parts(installed), version_parts(t)) {
            (Some(i), Some(t)) => i > t,
            // A marker this build cannot read as a version: start again from this one.
            (Some(_), None) | (None, Some(_)) | (None, None) => false,
        },
    };
    if newer && switch_on && has_notes {
        Announce::Tell
    } else {
        Announce::Remember
    }
}

/// The version told last on this device, from its marker file (`<app local data>/news/told`):
/// `Ok(None)` when there is none. A marker that cannot be read is an error, and the caller then
/// neither tells nor writes this run: a file that cannot be read is never written over.
pub fn read_told(path: &Path) -> io::Result<Option<String>> {
    match crate::atomic::read_text(path) {
        Ok(text) => Ok(Some(text.trim().to_owned())),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

/// Remembers `version` as told (atomically, the folder made when missing).
pub fn write_told(path: &Path, version: &str) -> io::Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    crate::check_readable(path)?;
    crate::write_atomic(path, format!("{version}\n").as_bytes())
}

#[cfg(test)]
mod tests {
    use super::{
        all, announce, parse, play_text, read_told, version_parts, write_told, Announce, PLAY_LIMIT,
    };
    use crate::settings::test_dir::TestDir;

    #[test]
    fn the_repository_notes_parse_and_every_entry_is_complete_and_fits_play() {
        let notes = parse(super::RELEASE_NOTES).expect("release-notes.json parses");
        assert!(!notes.is_empty());
        for n in &notes {
            assert!(version_parts(&n.version).is_some(), "{}", n.version);
            for (lang, lines) in [("en", &n.en), ("it", &n.it)] {
                assert!(!lines.is_empty(), "{} has no {lang} lines", n.version);
                assert!(
                    lines.iter().all(|l| !l.trim().is_empty()),
                    "{} has an empty {lang} line",
                    n.version
                );
                let chars = play_text(lines).chars().count();
                assert!(
                    chars <= PLAY_LIMIT,
                    "{} {lang}: {chars} characters, Google Play takes {PLAY_LIMIT}",
                    n.version
                );
            }
            assert_eq!(
                n.en.len(),
                n.it.len(),
                "{}: one Italian line per English one",
                n.version
            );
        }
        assert_eq!(all(), notes);
    }

    #[test]
    fn the_notes_of_this_build_s_version_are_there() {
        let version = env!("CARGO_PKG_VERSION");
        assert!(
            all().iter().any(|n| n.version == version),
            "release-notes.json has no entry for {version}: write it before the release"
        );
    }

    #[test]
    fn versions_are_ordered_as_numbers_newest_first() {
        let text = r#"{
            "0.0.9": { "en": ["a"], "it": ["a"] },
            "0.0.10": { "en": ["b"], "it": ["b"] },
            "1.0.0": { "en": ["c"], "it": ["c"] }
        }"#;
        let versions: Vec<String> = parse(text)
            .unwrap()
            .into_iter()
            .map(|n| n.version)
            .collect();
        assert_eq!(versions, ["1.0.0", "0.0.10", "0.0.9"]);
    }

    #[test]
    fn a_version_that_is_not_x_y_z_is_refused() {
        for bad in ["1.0", "1.0.0.1", "v1.0.0", "1.0.x", "1..0", ""] {
            assert_eq!(version_parts(bad), None, "{bad}");
            let text = format!(r#"{{ "{bad}": {{ "en": ["a"], "it": ["a"] }} }}"#);
            assert!(parse(&text).is_err(), "{bad}");
        }
        assert_eq!(version_parts("0.10.2"), Some((0, 10, 2)));
    }

    #[test]
    fn a_new_version_is_told_once_on_a_device_in_use() {
        assert_eq!(
            announce("0.0.15", Some("0.0.14"), true, true, true),
            Announce::Tell
        );
        assert_eq!(
            announce("0.0.15", Some("0.0.15"), true, true, true),
            Announce::Nothing
        );
        // The first version with notes, over a build that left no marker.
        assert_eq!(announce("0.0.15", None, true, true, true), Announce::Tell);
    }

    #[test]
    fn a_fresh_install_the_switch_off_or_no_notes_only_remember() {
        // A fresh install: nothing is new to its user.
        assert_eq!(
            announce("0.0.15", None, false, true, true),
            Announce::Remember
        );
        // `general.news` off: remembered, so turning it on later tells nothing old.
        assert_eq!(
            announce("0.0.15", Some("0.0.14"), true, false, true),
            Announce::Remember
        );
        // A build whose version has no notes (a development build).
        assert_eq!(
            announce("0.0.15", Some("0.0.14"), true, true, false),
            Announce::Remember
        );
        // An older version than the one told (a debug build over the Play one).
        assert_eq!(
            announce("0.0.13", Some("0.0.14"), true, true, true),
            Announce::Remember
        );
        // A marker that is not a version.
        assert_eq!(
            announce("0.0.15", Some("junk"), true, true, true),
            Announce::Remember
        );
    }

    #[test]
    fn the_marker_survives_a_restart_and_an_unreadable_one_is_an_error() {
        let dir = TestDir::new("news");
        let path = dir.path("news/told");
        assert_eq!(read_told(&path).unwrap(), None);
        write_told(&path, "0.0.15").unwrap();
        assert_eq!(read_told(&path).unwrap().as_deref(), Some("0.0.15"));
        write_told(&path, "0.0.16").unwrap();
        assert_eq!(read_told(&path).unwrap().as_deref(), Some("0.0.16"));

        // A folder where the marker should be: not readable, and never written over.
        let blocked = dir.path("blocked/told");
        std::fs::create_dir_all(&blocked).unwrap();
        assert!(read_told(&blocked).is_err());
        assert!(write_told(&blocked, "0.0.15").is_err());
        assert!(blocked.is_dir());
    }
}
