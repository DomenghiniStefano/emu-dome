//! The input display (#242): the buttons and the sticks the core is reading, shown over the game
//! for whoever streams. What reaches the interface is the merged [`Snapshot`] of keyboard,
//! controllers and touch, so each shows alike.
//!
//! This module is the pure part: the payload ([`InputDisplayState`]) and the [`Gate`] that decides
//! when one is worth sending: only when the input changed, and at most once per
//! [`MIN_INTERVAL`]. A change the interval holds back is not lost: the gate compares against what
//! it last sent at every offer, so the next offer after the interval carries it. The thread that
//! offers the snapshot and the event are the shell's (`app/src-tauri/src/input_display.rs`).
//!
//! Nothing here allocates until a payload is sent, and nothing takes a lock.

use std::time::{Duration, Instant};

use serde::Serialize;
use ts_rs::TS;

use crate::input::{Button, Snapshot};

/// A payload at most this often: about 30 per second.
pub const MIN_INTERVAL: Duration = Duration::from_millis(33);

/// A stick's position, each axis from -100 to 100 in percent of its travel; y grows downwards,
/// as the core reads it. TypeScript: `StickPosition` (generated).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, TS)]
pub struct StickPosition {
    pub x: i8,
    pub y: i8,
}

impl StickPosition {
    /// A stick from the core's `-0x8000..=0x7FFF` values.
    fn of((x, y): (i16, i16)) -> StickPosition {
        let percent = |v: i16| (i32::from(v) * 100 / 0x7FFF).clamp(-100, 100) as i8;
        StickPosition {
            x: percent(x),
            y: percent(y),
        }
    }
}

/// What the display shows: the buttons held and both sticks. Payload of `emu://input-display`.
/// TypeScript: `InputDisplayState` (generated).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
pub struct InputDisplayState {
    /// The buttons held, in the order of `Button::ALL`. Every button the pad can send is here; the
    /// interface draws the ones its console uses.
    pub buttons: Vec<Button>,
    /// The left stick (the 3DS Circle Pad).
    pub left: StickPosition,
    /// The right stick (the 3DS C-stick).
    pub right: StickPosition,
}

/// The input as the display tells it apart: the mask and both sticks in percent. Copy, so
/// comparing it with the last one sent costs nothing.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Shown {
    mask: u16,
    left: StickPosition,
    right: StickPosition,
}

impl Shown {
    fn of(snapshot: &Snapshot) -> Shown {
        Shown {
            mask: snapshot.mask,
            left: StickPosition::of(snapshot.sticks.left),
            right: StickPosition::of(snapshot.sticks.right),
        }
    }

    fn state(self) -> InputDisplayState {
        InputDisplayState {
            buttons: Button::ALL
                .into_iter()
                .filter(|b| self.mask & b.bit() != 0)
                .collect(),
            left: self.left,
            right: self.right,
        }
    }
}

impl InputDisplayState {
    /// The display's view of one snapshot.
    pub fn of(snapshot: &Snapshot) -> InputDisplayState {
        Shown::of(snapshot).state()
    }
}

/// Decides which snapshots become a payload: the first one, then each that differs from the last
/// one sent, no sooner than [`MIN_INTERVAL`] after it.
#[derive(Debug, Default)]
pub struct Gate {
    last: Option<(Shown, Instant)>,
}

impl Gate {
    /// The payload to send for `snapshot` taken at `now`, or `None`.
    pub fn offer(&mut self, snapshot: &Snapshot, now: Instant) -> Option<InputDisplayState> {
        let shown = Shown::of(snapshot);
        if let Some((last, at)) = self.last {
            if last == shown || now.saturating_duration_since(at) < MIN_INTERVAL {
                return None;
            }
        }
        self.last = Some((shown, now));
        Some(shown.state())
    }

    /// Forgets what was sent: the next offer is sent whatever it holds (the display was turned
    /// on again, and its picture is empty).
    pub fn reset(&mut self) {
        self.last = None;
    }
}

#[cfg(test)]
mod tests {
    use super::{Gate, InputDisplayState, StickPosition, MIN_INTERVAL};
    use crate::input::{Button, Snapshot, Sticks};
    use std::time::{Duration, Instant};

    fn held(buttons: &[Button]) -> Snapshot {
        Snapshot {
            mask: buttons.iter().fold(0, |m, b| m | b.bit()),
            ..Snapshot::default()
        }
    }

    fn stick(left: (i16, i16), right: (i16, i16)) -> Snapshot {
        Snapshot {
            sticks: Sticks { left, right },
            ..Snapshot::default()
        }
    }

    #[test]
    fn the_buttons_come_named_in_libretro_order() {
        let state = InputDisplayState::of(&held(&[Button::Right, Button::A, Button::B, Button::L]));
        assert_eq!(
            state.buttons,
            [Button::B, Button::Right, Button::A, Button::L]
        );
        let json = serde_json::to_value(&state).unwrap();
        assert_eq!(json["buttons"], serde_json::json!(["b", "right", "a", "l"]));
        assert_eq!(json["left"], serde_json::json!({ "x": 0, "y": 0 }));
    }

    #[test]
    fn a_stick_is_a_percent_of_its_travel_and_never_past_it() {
        let state = InputDisplayState::of(&stick((0x7FFF, -0x8000), (0x3FFF, -0x4000)));
        assert_eq!(state.left, StickPosition { x: 100, y: -100 });
        assert_eq!(state.right, StickPosition { x: 49, y: -50 });
        assert_eq!(
            InputDisplayState::of(&Snapshot::default()).left,
            StickPosition::default()
        );
    }

    #[test]
    fn the_first_offer_is_sent_even_when_nothing_is_held() {
        let mut gate = Gate::default();
        let now = Instant::now();
        let state = gate.offer(&Snapshot::default(), now).unwrap();
        assert!(state.buttons.is_empty());
    }

    #[test]
    fn an_unchanged_input_is_not_sent_again() {
        let mut gate = Gate::default();
        let t0 = Instant::now();
        assert!(gate.offer(&held(&[Button::A]), t0).is_some());
        for ms in [10, 40, 500, 5000] {
            assert_eq!(
                gate.offer(&held(&[Button::A]), t0 + Duration::from_millis(ms)),
                None
            );
        }
    }

    #[test]
    fn a_change_is_sent_once_the_interval_has_passed_and_not_lost_before() {
        let mut gate = Gate::default();
        let t0 = Instant::now();
        assert!(gate.offer(&held(&[Button::A]), t0).is_some());
        // Let go 10 ms later: held back, and still pending at 20 ms.
        for ms in [10, 20] {
            assert_eq!(
                gate.offer(&Snapshot::default(), t0 + Duration::from_millis(ms)),
                None
            );
        }
        let sent = gate.offer(&Snapshot::default(), t0 + MIN_INTERVAL).unwrap();
        assert!(sent.buttons.is_empty());
        // Sent, so not again.
        assert_eq!(
            gate.offer(&Snapshot::default(), t0 + MIN_INTERVAL * 2),
            None
        );
    }

    #[test]
    fn at_most_about_thirty_payloads_a_second_whatever_changes() {
        let mut gate = Gate::default();
        let t0 = Instant::now();
        let mut sent = 0;
        // A button flipping every millisecond for a second.
        for ms in 0..1000u64 {
            let snapshot = if ms % 2 == 0 {
                held(&[Button::A])
            } else {
                Snapshot::default()
            };
            if gate
                .offer(&snapshot, t0 + Duration::from_millis(ms))
                .is_some()
            {
                sent += 1;
            }
        }
        assert!((29..=31).contains(&sent), "{sent}");
    }

    #[test]
    fn a_stick_that_jitters_inside_one_percent_sends_nothing() {
        let mut gate = Gate::default();
        let t0 = Instant::now();
        assert!(gate.offer(&stick((100, -100), (0, 0)), t0).is_some());
        // 327 is 0.99 % of 0x7FFF: still 0 %.
        assert_eq!(
            gate.offer(
                &stick((327, -327), (-327, 327)),
                t0 + Duration::from_millis(100)
            ),
            None
        );
        assert!(gate
            .offer(&stick((9000, 0), (0, 0)), t0 + Duration::from_millis(200))
            .is_some());
    }

    #[test]
    fn a_reset_gate_sends_the_next_offer_at_once() {
        let mut gate = Gate::default();
        let t0 = Instant::now();
        assert!(gate.offer(&held(&[Button::A]), t0).is_some());
        gate.reset();
        assert!(gate
            .offer(&held(&[Button::A]), t0 + Duration::from_millis(1))
            .is_some());
    }
}
