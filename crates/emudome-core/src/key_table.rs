//! The key table (G12) in game, on a computer: a panel over the game that lists the keys, moved
//! and resized with the mouse and collapsed to its title bar. This module owns what its stored
//! placement looks like (`pad.ktplace`, per device, never synced) and what a valid one is, so
//! the engine (`Kind::KeyTable`) and the interface agree. Where it goes, the clamping to the
//! window and the columns are the interface's (`app/src/components/key-table/`).
//!
//! The input display (#242) is placed the same way and stores its placement in `pad.idplace`, the
//! same type.
//!
//! The placement is kept in proportion to the game window (fractions of its width and height),
//! so a window of another size keeps the panel where it was left.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// The smallest width and height the table may be given, as fractions of the window.
pub const MIN_SIZE: f64 = 0.05;

/// Where the key table sits over the game. TypeScript: `KeyTablePlacement` (generated).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "KeyTablePlacement")]
pub struct Placement {
    /// Left edge, from 0 to 1 of the window's width.
    pub x: f64,
    /// Top edge, from 0 to 1 of the window's height.
    pub y: f64,
    /// Width, [`MIN_SIZE`] to 1 of the window's width.
    pub w: f64,
    /// Height of the open table, [`MIN_SIZE`] to 1 of the window's height.
    pub h: f64,
    /// Shown as its title bar alone.
    pub collapsed: bool,
}

impl Placement {
    /// The placement a stored text holds: JSON of the shape above, every number finite and in
    /// range. `None` for anything else, the empty text (nothing saved yet) included.
    pub fn parse(text: &str) -> Option<Placement> {
        let placement: Placement = serde_json::from_str(text).ok()?;
        placement.is_valid().then_some(placement)
    }

    /// Whether a stored value is acceptable for the schema: nothing saved (empty), or a placement.
    pub fn valid_text(text: &str) -> bool {
        text.is_empty() || Self::parse(text).is_some()
    }

    fn is_valid(&self) -> bool {
        let unit = |v: f64| v.is_finite() && (0.0..=1.0).contains(&v);
        let size = |v: f64| v.is_finite() && (MIN_SIZE..=1.0).contains(&v);
        unit(self.x) && unit(self.y) && size(self.w) && size(self.h)
    }
}

#[cfg(test)]
mod tests {
    use super::Placement;

    #[test]
    fn a_placement_in_range_reads_back() {
        let text = r#"{"x":0.35,"y":0.04,"w":0.3,"h":0.4,"collapsed":true}"#;
        assert_eq!(
            Placement::parse(text),
            Some(Placement {
                x: 0.35,
                y: 0.04,
                w: 0.3,
                h: 0.4,
                collapsed: true
            })
        );
        let written = serde_json::to_string(&Placement::parse(text).unwrap()).unwrap();
        assert_eq!(Placement::parse(&written), Placement::parse(text));
    }

    #[test]
    fn nothing_saved_is_valid_and_reads_as_no_placement() {
        assert!(Placement::valid_text(""));
        assert_eq!(Placement::parse(""), None);
    }

    #[test]
    fn a_placement_out_of_range_or_malformed_is_refused() {
        for text in [
            "x",
            "{}",
            r#"{"x":1.2,"y":0,"w":0.3,"h":0.4,"collapsed":false}"#,
            r#"{"x":-0.1,"y":0,"w":0.3,"h":0.4,"collapsed":false}"#,
            r#"{"x":0,"y":0,"w":0.01,"h":0.4,"collapsed":false}"#,
            r#"{"x":0,"y":0,"w":0.3,"h":1.5,"collapsed":false}"#,
            r#"{"x":0,"y":0,"w":0.3,"h":0.4}"#,
            r#"{"x":null,"y":0,"w":0.3,"h":0.4,"collapsed":false}"#,
        ] {
            assert!(!Placement::valid_text(text), "{text}");
        }
    }
}
