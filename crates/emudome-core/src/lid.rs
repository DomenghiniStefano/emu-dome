//! A core's lid chord pressed by the shell (`core_profile::Lid::Chord`, Trello #28, #166), counted
//! in the frames the core ran, never in wall-clock time. A core reads its input only in its frames:
//! a chord held for a moment while the game is paused (the quick menu's «Chiudi il coperchio»)
//! was never seen, and the shell's lid then disagreed with the core's (a game asleep behind a lid
//! the shell called open: black screens, #166). Now the chord stays down until the core ran
//! [`LID_FRAMES`] frames, then stays up for as many, so the next press is an edge of its own: a
//! press made while paused reaches the core as the game runs again. The caller runs one press at
//! a time (two flips are two presses, in order).

//!
//! The lid is not part of a melonDS DS state (`NDS.cpp` has a `TODO: save KeyInput`), so EmuDome
//! records it beside each state ([`crate::saves::SlotMeta::lid_closed`], written from
//! [`LidState`]) and, when a state loads, the shell brings the lid back to the recorded one
//! through the same chord ([`flip_needed`], `Event::StateLid`).

use std::sync::atomic::{AtomicU8, Ordering};
use std::time::Duration;

use crate::input::{Button, Source};
use crate::Shared;

/// Frames the chord is held, and then let go, for the core to see one press: a few, so a core
/// that polls once a frame sees it whatever frame it reads.
pub const LID_FRAMES: u64 = 6;

/// The lid of the open game as the shell has it (its `ScreenSession` is the source of truth; this
/// is the copy the emulation thread reads when it writes a state, without taking the shell's
/// lock). Unsupported until the shell says otherwise: a game whose core has no lid never records
/// one.
#[derive(Debug, Default)]
pub struct LidState(AtomicU8);

impl LidState {
    const UNSUPPORTED: u8 = 0;
    const OPEN: u8 = 1;
    const CLOSED: u8 = 2;

    /// The lid is closed (`Some(true)`), open (`Some(false)`), or the core has none (`None`).
    pub fn set(&self, closed: Option<bool>) {
        let value = match closed {
            None => Self::UNSUPPORTED,
            Some(false) => Self::OPEN,
            Some(true) => Self::CLOSED,
        };
        self.0.store(value, Ordering::SeqCst);
    }

    /// The lid now: `None` for a core with none.
    pub fn get(&self) -> Option<bool> {
        match self.0.load(Ordering::SeqCst) {
            Self::OPEN => Some(false),
            Self::CLOSED => Some(true),
            _ => None,
        }
    }
}

/// Whether the lid must be flipped to match a loaded state's record: the core has a lid and it is
/// not as `recorded` says. A state with no record of its lid never flips it (the caller does not
/// ask).
pub fn flip_needed(supported: bool, now_closed: bool, recorded: bool) -> bool {
    supported && now_closed != recorded
}

/// Frames run so far.
fn frames(shared: &Shared) -> u64 {
    shared.stats.lock().frames
}

/// Waits until the core ran `count` frames from `from` (looking every `poll`); false when `alive`
/// says the game is gone first.
fn wait_frames(
    shared: &Shared,
    from: u64,
    count: u64,
    alive: &dyn Fn() -> bool,
    poll: Duration,
) -> bool {
    while frames(shared).saturating_sub(from) < count {
        if !alive() {
            return false;
        }
        std::thread::sleep(poll);
    }
    true
}

/// Presses `hold` + `press` on `shared`'s input (the shell's own source) for [`LID_FRAMES`] frames
/// the core runs, then lets go for as many, waiting meanwhile while the game is paused (no frame
/// runs). `alive` false (the game closed, another opened): the chord is let go at once and the
/// press is not delivered (false).
pub fn press_chord(
    shared: &Shared,
    hold: Button,
    press: Button,
    alive: &dyn Fn() -> bool,
    poll: Duration,
) -> bool {
    shared.input.set(Source::Shell, hold, true);
    shared.input.set(Source::Shell, press, true);
    let held = wait_frames(shared, frames(shared), LID_FRAMES, alive, poll);
    shared.input.set(Source::Shell, hold, false);
    shared.input.set(Source::Shell, press, false);
    held && wait_frames(shared, frames(shared), LID_FRAMES, alive, poll)
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Arc;
    use std::time::Duration;

    use super::{flip_needed, press_chord, LidState, LID_FRAMES};
    use crate::input::Button;
    use crate::Shared;

    const POLL: Duration = Duration::from_millis(1);

    #[test]
    fn the_lid_state_tells_open_closed_and_none() {
        let lid = LidState::default();
        assert_eq!(lid.get(), None, "a core with no lid until said otherwise");
        for state in [Some(false), Some(true), None] {
            lid.set(state);
            assert_eq!(lid.get(), state);
        }
    }

    #[test]
    fn a_loaded_state_flips_the_lid_only_when_it_differs_and_the_core_has_one() {
        assert!(
            flip_needed(true, false, true),
            "closed in the save, open now"
        );
        assert!(
            flip_needed(true, true, false),
            "open in the save, closed now"
        );
        assert!(!flip_needed(true, true, true));
        assert!(!flip_needed(true, false, false));
        assert!(!flip_needed(false, false, true), "no lid, nothing to press");
    }

    /// A core that runs `n` frames, reading the input at each (what it holds then).
    fn run_frames(shared: &Shared, n: u64) -> Vec<u16> {
        (0..n)
            .map(|_| {
                let mask = shared.input.mask();
                shared.stats.lock().frames += 1;
                std::thread::sleep(Duration::from_millis(1));
                mask
            })
            .collect()
    }

    fn chord() -> u16 {
        Button::L2.bit() | Button::Y.bit()
    }

    /// The rising edges of the chord the core saw.
    fn presses(seen: &[u16]) -> usize {
        let down: Vec<bool> = seen.iter().map(|m| m & chord() == chord()).collect();
        (0..down.len())
            .filter(|&i| down[i] && (i == 0 || !down[i - 1]))
            .count()
    }

    #[test]
    fn a_press_made_while_paused_waits_for_the_game_to_run() {
        let shared = Arc::new(Shared::default());
        let s = shared.clone();
        let pressing =
            std::thread::spawn(move || press_chord(&s, Button::L2, Button::Y, &|| true, POLL));
        // Paused: no frame runs for a while (the quick menu is open); the chord waits held.
        std::thread::sleep(Duration::from_millis(60));
        assert_eq!(shared.input.mask() & chord(), chord(), "held while paused");
        assert!(!pressing.is_finished());
        // The game runs again: the core sees the chord down, then up.
        // Frames until the press is done: a fixed count raced the pressing thread on a loaded PC
        // (it fell behind, then waited forever for frames that no longer came).
        let mut seen = Vec::new();
        while !pressing.is_finished() {
            seen.extend(run_frames(&shared, 1));
        }
        assert!(pressing.join().unwrap(), "delivered");
        assert_eq!(presses(&seen), 1);
        assert!(seen[..LID_FRAMES as usize - 1]
            .iter()
            .all(|m| m & chord() == chord()));
        assert_eq!(shared.input.mask(), 0, "let go");
    }

    #[test]
    fn on_a_ds_the_lid_chord_reaches_the_core_while_a_controllers_l2_does_not() {
        use crate::input::Source;
        use crate::ConsoleId;
        let shared = Arc::new(Shared::default());
        shared.input.set_console(ConsoleId::Nds);
        // A controller's (and the keyboard's) L2 + Y never reach melonDS DS, so never flip the lid.
        shared
            .input
            .set_mask(Source::Gamepad, Button::L2.bit() | Button::Y.bit());
        shared.input.set(Source::Keyboard, Button::L2, true);
        assert_eq!(shared.input.mask(), Button::Y.bit());
        shared.input.set_mask(Source::Gamepad, 0);
        shared.input.set(Source::Keyboard, Button::L2, false);
        // The shell's own chord (L3 + Select, the touch button, the quick menu) is the lid.
        let s = shared.clone();
        let pressing =
            std::thread::spawn(move || press_chord(&s, Button::L2, Button::Y, &|| true, POLL));
        // Frames until the press is done: a fixed count raced the pressing thread on a loaded PC
        // (it fell behind, then waited forever for frames that no longer came).
        let mut seen = Vec::new();
        while !pressing.is_finished() {
            seen.extend(run_frames(&shared, 1));
        }
        assert!(pressing.join().unwrap(), "delivered");
        assert_eq!(presses(&seen), 1, "the core saw L2 + Y once");
        assert_eq!(shared.input.mask(), 0, "let go");
    }

    #[test]
    fn two_presses_in_a_row_are_two_edges() {
        let shared = Arc::new(Shared::default());
        let s = shared.clone();
        let pressing = std::thread::spawn(move || {
            press_chord(&s, Button::L2, Button::Y, &|| true, POLL)
                && press_chord(&s, Button::L2, Button::Y, &|| true, POLL)
        });
        let mut seen = Vec::new();
        while !pressing.is_finished() {
            seen.extend(run_frames(&shared, 1));
        }
        assert!(pressing.join().unwrap());
        assert_eq!(presses(&seen), 2, "close then open: two flips");
    }

    #[test]
    fn a_game_gone_before_its_frames_lets_go_and_delivers_nothing() {
        let shared = Arc::new(Shared::default());
        let alive = Arc::new(AtomicBool::new(true));
        let (s, a) = (shared.clone(), alive.clone());
        let pressing = std::thread::spawn(move || {
            press_chord(
                &s,
                Button::L2,
                Button::Y,
                &|| a.load(Ordering::SeqCst),
                POLL,
            )
        });
        std::thread::sleep(Duration::from_millis(20));
        alive.store(false, Ordering::SeqCst);
        assert!(!pressing.join().unwrap());
        assert_eq!(shared.input.mask(), 0, "never left held");
    }
}
