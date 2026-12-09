//! The input display's data (#242): the buttons and sticks the open game's core is reading, sent
//! to the interface while it shows the display.
//!
//! Command (called through `app/src/emu.ts` only): `input_display_watch`. Event:
//! `emu://input-display` (an [`InputDisplayState`], generated), sent only while watched, only when
//! the input changed and at most about 30 times a second (`emudome_core::input_display::Gate`).
//!
//! The state is the merged input of keyboard, controllers and touch (`InputState::snapshot`, the
//! one the core reads), read from its atomics by a thread of its own that exists only while the
//! display is on: nothing here runs on the audio callback or the emulation thread, takes a lock or
//! allocates until a change is sent.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use emudome_core::input::InputState;
use emudome_core::input_display::{Gate, InputDisplayState};
use tauri::{AppHandle, Emitter, State};

use crate::{events, AppState, CurrentShared};

/// How often the input is looked at; a payload goes out at most every `MIN_INTERVAL`.
const POLL: Duration = Duration::from_millis(8);

/// Whether the interface watches, and which thread serves it.
#[derive(Default)]
pub struct Watch {
    on: AtomicBool,
    /// Bumped at every start and stop: a thread whose number is not the current one ends.
    generation: AtomicU64,
}

pub type WatchState = Arc<Watch>;

impl Watch {
    /// Turns watching on or off. Answers the number of the thread to start, when it just went on.
    fn set(&self, on: bool) -> Option<u64> {
        let was = self.on.swap(on, Ordering::AcqRel);
        if on == was {
            return None;
        }
        let generation = self.generation.fetch_add(1, Ordering::AcqRel) + 1;
        on.then_some(generation)
    }

    fn serves(&self, generation: u64) -> bool {
        self.on.load(Ordering::Acquire) && self.generation.load(Ordering::Acquire) == generation
    }
}

/// One look at the input: what to send, if anything. No game open forgets what was sent, so the
/// next game's first look is sent.
fn look(gate: &mut Gate, input: Option<&InputState>, now: Instant) -> Option<InputDisplayState> {
    match input {
        Some(input) => gate.offer(&input.snapshot(), now),
        None => {
            gate.reset();
            None
        }
    }
}

fn spawn(app: AppHandle, current: CurrentShared, watch: WatchState, generation: u64) {
    let started = std::thread::Builder::new()
        .name("emudome-input-display".into())
        .spawn(move || {
            let mut gate = Gate::default();
            while watch.serves(generation) {
                let shared = current.load_full();
                let input = shared.as_deref().map(|s| &s.input);
                if let Some(state) = look(&mut gate, input, Instant::now()) {
                    if let Err(e) = app.emit(events::INPUT_DISPLAY, state) {
                        log::warn!("emu://input-display not delivered: {e}");
                    }
                }
                std::thread::sleep(POLL);
            }
        });
    if let Err(e) = started {
        log::warn!("the input display's thread did not start: {e}");
    }
}

/// While on, `emu://input-display` carries the input of the open game at every change; the first
/// state follows at once.
#[tauri::command]
pub fn input_display_watch(
    app: AppHandle,
    state: State<'_, AppState>,
    watch: State<'_, WatchState>,
    on: bool,
) {
    if let Some(generation) = watch.set(on) {
        spawn(
            app,
            state.games.current().clone(),
            watch.inner().clone(),
            generation,
        );
    }
}

#[cfg(test)]
mod tests {
    use super::{look, Watch};
    use emudome_core::input::{Button, InputState, Source};
    use emudome_core::input_display::{Gate, MIN_INTERVAL};
    use std::time::Instant;

    #[test]
    fn watching_starts_one_thread_per_turn_on_and_ends_the_older_one() {
        let watch = Watch::default();
        assert_eq!(watch.set(false), None);
        let first = watch.set(true).unwrap();
        assert!(watch.serves(first));
        assert_eq!(watch.set(true), None, "already on");
        assert_eq!(watch.set(false), None);
        assert!(!watch.serves(first));
        let second = watch.set(true).unwrap();
        assert_ne!(first, second);
        assert!(watch.serves(second) && !watch.serves(first));
    }

    #[test]
    fn the_merged_input_is_what_is_sent_and_a_closed_game_is_forgotten() {
        let input = InputState::default();
        let mut gate = Gate::default();
        let t0 = Instant::now();
        input.set(Source::Keyboard, Button::A, true);
        input.set(Source::Touch, Button::Start, true);
        let state = look(&mut gate, Some(&input), t0).unwrap();
        assert_eq!(state.buttons, [Button::Start, Button::A]);
        assert_eq!(look(&mut gate, Some(&input), t0 + MIN_INTERVAL), None);
        // No game: nothing is sent, and the next game's first look goes out whatever it holds.
        assert_eq!(look(&mut gate, None, t0 + MIN_INTERVAL * 2), None);
        assert!(look(&mut gate, Some(&input), t0 + MIN_INTERVAL * 2).is_some());
    }
}
