//! Vibration (`pad.rumble`): what a core asks for through libretro's rumble interface, and the
//! pure rules that carry it to a controller.
//!
//! The core calls `set_rumble_state(port, effect, strength)` from its own thread (or its own
//! worker threads), so the callback only stores the latest strength of each motor in atomics
//! ([`Rumble`], in [`crate::Shared`]); nothing is sent to a device from there. The controller
//! thread reads them on every poll, scales them by `pad.rumble`, silences them when the game is
//! not the one in front ([`wanted`]) and sends the controller only what changed ([`Driver`]).
//!
//! Which pad vibrates is [`pick_pad`]; how the device is driven (SDL3's `SDL_RumbleGamepad`)
//! is `emudome_platform::pads`. Pure, unit-tested, no device.

use std::sync::atomic::{AtomicBool, AtomicU16, Ordering};
use std::time::{Duration, Instant};

use libretro_sys::{RETRO_RUMBLE_STRONG, RETRO_RUMBLE_WEAK};

/// The controller ports a core can vibrate: libretro's players. Only the first one reaches a
/// controller today (one player).
pub const PORTS: usize = 4;

/// How long one rumble command is asked of the device for. A device stops by itself after it
/// (SDL's rumble takes a duration), so a thread that dies leaves nothing vibrating for long.
pub const DURATION_MS: u32 = 1000;

/// A vibration that goes on is sent again this often, well before [`DURATION_MS`] runs out.
pub const REFRESH: Duration = Duration::from_millis(500);

/// The strength of the two motors, each 0 (off) to 0xFFFF as libretro gives them.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Levels {
    /// The heavy, low-frequency motor (`RETRO_RUMBLE_STRONG`).
    pub strong: u16,
    /// The light, high-frequency motor (`RETRO_RUMBLE_WEAK`).
    pub weak: u16,
}

impl Levels {
    pub const OFF: Levels = Levels { strong: 0, weak: 0 };

    pub fn is_off(self) -> bool {
        self == Levels::OFF
    }

    /// Each motor times `percent` / 100 (`pad.rumble`, clamped to 100): 0 is off, 100 as asked.
    pub fn scaled(self, percent: u8) -> Levels {
        let percent = u32::from(percent.min(100));
        let part = |v: u16| u16::try_from(u32::from(v) * percent / 100).unwrap_or(u16::MAX);
        Levels {
            strong: part(self.strong),
            weak: part(self.weak),
        }
    }
}

/// What the core last asked for, per port, and whether the session lets it through. In
/// [`crate::Shared`]: written by the core's callback, read by the controller thread, both lock-free.
#[derive(Default)]
pub struct Rumble {
    strong: [AtomicU16; PORTS],
    weak: [AtomicU16; PORTS],
    /// The session is paused, rewinding or over: the motors stay off whatever the core asked
    /// (what it asked is kept, and goes on when the game does).
    held: AtomicBool,
    /// The core has asked for the interface (logged once).
    asked: AtomicBool,
}

impl Rumble {
    /// The core's `set_rumble_state`: false for a port or an effect that does not exist.
    pub fn set(&self, port: u32, effect: u32, strength: u16) -> bool {
        let Some(port) = usize::try_from(port).ok().filter(|p| *p < PORTS) else {
            return false;
        };
        match effect {
            RETRO_RUMBLE_STRONG => self.strong[port].store(strength, Ordering::Relaxed),
            RETRO_RUMBLE_WEAK => self.weak[port].store(strength, Ordering::Relaxed),
            _ => return false,
        }
        true
    }

    /// What `port`'s motors should do now: what the core asked, off while [`Rumble::hold`] is on.
    pub fn levels(&self, port: usize) -> Levels {
        if port >= PORTS || self.held.load(Ordering::Relaxed) {
            return Levels::OFF;
        }
        Levels {
            strong: self.strong[port].load(Ordering::Relaxed),
            weak: self.weak[port].load(Ordering::Relaxed),
        }
    }

    /// Switches the motors off (`true`: paused, rewinding, the session over) or lets what the core
    /// asked through again.
    pub fn hold(&self, held: bool) {
        self.held.store(held, Ordering::Relaxed);
    }

    /// Forgets what the core asked: a reset or a load changes what the game is doing, and the
    /// core says it again when it vibrates.
    pub fn clear(&self) {
        for motor in self.strong.iter().chain(&self.weak) {
            motor.store(0, Ordering::Relaxed);
        }
    }

    /// True once, the first time the core asks for the interface: for the log.
    pub fn first_ask(&self) -> bool {
        !self.asked.swap(true, Ordering::Relaxed)
    }
}

/// What is going on around the game that decides whether it may vibrate a controller.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Gates {
    /// A game is open.
    pub game_open: bool,
    /// The quick menu (or another overlay) has the input.
    pub menu_open: bool,
    /// The Controls section is capturing a button: nothing plays.
    pub capture: bool,
    /// The game has the controller (no combo held, no menu): see `Routed::game_has_input`.
    pub game_has_input: bool,
}

/// The strength to send the controller: what the core asked (`core`, already off while its session
/// is held), times `percent` (`pad.rumble`), and nothing unless the game is open, in front and has
/// the controller.
pub fn wanted(core: Levels, percent: u8, gates: Gates) -> Levels {
    let Gates {
        game_open,
        menu_open,
        capture,
        game_has_input,
    } = gates;
    if game_open && !menu_open && !capture && game_has_input {
        core.scaled(percent)
    } else {
        Levels::OFF
    }
}

/// One pad as [`pick_pad`] sees it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Candidate {
    pub id: u32,
    /// The pad has a motor SDL can drive.
    pub can_rumble: bool,
    /// Something is pressed or moved on it now.
    pub active: bool,
}

/// The pad that vibrates: the one being played, among those that can. Several pads are one player
/// (the game gets all their buttons), so the one the player last used: `previous` while it is
/// active, else the first active one, else `previous` while it is still there, else the first that
/// can vibrate. `None` when none can.
pub fn pick_pad(previous: Option<u32>, pads: &[Candidate]) -> Option<u32> {
    let usable = |c: &&Candidate| c.can_rumble;
    let kept = previous.and_then(|id| pads.iter().filter(usable).find(|c| c.id == id));
    if let Some(c) = kept.filter(|c| c.active) {
        return Some(c.id);
    }
    if let Some(c) = pads.iter().filter(usable).find(|c| c.active) {
        return Some(c.id);
    }
    kept.or_else(|| pads.iter().find(usable)).map(|c| c.id)
}

/// A rumble command for the device: the pad, the strengths, how long. Strengths of 0 and a duration
/// of 0 stop it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Action {
    pub pad: u32,
    pub levels: Levels,
    pub duration_ms: u32,
}

impl Action {
    fn play(pad: u32, levels: Levels) -> Self {
        Self {
            pad,
            levels,
            duration_ms: DURATION_MS,
        }
    }

    fn stop(pad: u32) -> Self {
        Self {
            pad,
            levels: Levels::OFF,
            duration_ms: 0,
        }
    }
}

/// What the device has been told, so only a change (or a refresh before the duration runs out) is
/// sent again. A device with nothing playing is told nothing.
#[derive(Debug, Default)]
pub struct Driver {
    playing: Option<Playing>,
}

#[derive(Debug, Clone, Copy)]
struct Playing {
    pad: u32,
    levels: Levels,
    sent_at: Instant,
}

impl Driver {
    pub fn new() -> Self {
        Self::default()
    }

    /// The commands to send now: `target` is the pad that vibrates (`None`: none), `want` the
    /// strength it should have. A pad no longer the target is stopped first.
    pub fn step(&mut self, target: Option<u32>, want: Levels, now: Instant) -> Vec<Action> {
        let mut actions = Vec::new();
        if let Some(playing) = self.playing {
            if Some(playing.pad) != target {
                actions.push(Action::stop(playing.pad));
                self.playing = None;
            }
        }
        let Some(pad) = target else {
            return actions;
        };
        if want.is_off() {
            if self.playing.take().is_some() {
                actions.push(Action::stop(pad));
            }
            return actions;
        }
        let due = match self.playing {
            Some(p) => p.levels != want || now.saturating_duration_since(p.sent_at) >= REFRESH,
            None => true,
        };
        if due {
            actions.push(Action::play(pad, want));
            self.playing = Some(Playing {
                pad,
                levels: want,
                sent_at: now,
            });
        }
        actions
    }

    /// The pad is gone: nothing to stop on it.
    pub fn pad_gone(&mut self, pad: u32) {
        if self.playing.is_some_and(|p| p.pad == pad) {
            self.playing = None;
        }
    }

    /// The commands that leave every motor off (the controller thread ends).
    pub fn stop_all(&mut self) -> Vec<Action> {
        self.playing
            .take()
            .map(|p| Action::stop(p.pad))
            .into_iter()
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use std::time::{Duration, Instant};

    use super::{
        pick_pad, wanted, Action, Candidate, Driver, Gates, Levels, Rumble, DURATION_MS, PORTS,
        REFRESH,
    };
    use libretro_sys::{RETRO_RUMBLE_STRONG, RETRO_RUMBLE_WEAK};

    fn lv(strong: u16, weak: u16) -> Levels {
        Levels { strong, weak }
    }

    const OPEN: Gates = Gates {
        game_open: true,
        menu_open: false,
        capture: false,
        game_has_input: true,
    };

    #[test]
    fn the_core_sets_each_motor_of_each_port_and_a_bad_call_is_refused() {
        let r = Rumble::default();
        assert!(r.set(0, RETRO_RUMBLE_STRONG, 0xffff));
        assert!(r.set(0, RETRO_RUMBLE_WEAK, 0x1234));
        assert!(r.set(1, RETRO_RUMBLE_WEAK, 7));
        assert_eq!(r.levels(0), lv(0xffff, 0x1234));
        assert_eq!(r.levels(1), lv(0, 7));
        assert_eq!(r.levels(2), Levels::OFF);
        // Nothing past the last port, no effect that does not exist.
        assert!(!r.set(PORTS as u32, RETRO_RUMBLE_STRONG, 1));
        assert!(!r.set(u32::MAX, RETRO_RUMBLE_STRONG, 1));
        assert!(!r.set(0, 2, 1));
        assert_eq!(r.levels(PORTS), Levels::OFF);
        assert!(r.set(0, RETRO_RUMBLE_STRONG, 0));
        assert_eq!(r.levels(0), lv(0, 0x1234));
    }

    #[test]
    fn a_held_session_is_silent_and_remembers_what_the_core_asked() {
        let r = Rumble::default();
        r.set(0, RETRO_RUMBLE_STRONG, 500);
        r.hold(true);
        assert_eq!(r.levels(0), Levels::OFF);
        r.hold(false);
        assert_eq!(r.levels(0), lv(500, 0));
        r.clear();
        assert_eq!(r.levels(0), Levels::OFF);
    }

    #[test]
    fn the_interface_is_asked_for_once() {
        let r = Rumble::default();
        assert!(r.first_ask());
        assert!(!r.first_ask());
    }

    #[test]
    fn the_row_scales_both_motors_without_overflow() {
        let full = lv(u16::MAX, 40_000);
        assert_eq!(full.scaled(100), full);
        assert_eq!(full.scaled(0), Levels::OFF);
        assert_eq!(full.scaled(50), lv(32_767, 20_000));
        // A value past 100 is 100.
        assert_eq!(full.scaled(255), full);
        assert_eq!(lv(1, 1).scaled(70), Levels::OFF);
    }

    #[test]
    fn it_vibrates_only_with_the_game_open_in_front_and_holding_the_controller() {
        let core = lv(1000, 2000);
        assert_eq!(wanted(core, 100, OPEN), core);
        assert_eq!(wanted(core, 50, OPEN), lv(500, 1000));
        assert_eq!(wanted(core, 0, OPEN), Levels::OFF);
        for gates in [
            Gates {
                game_open: false,
                ..OPEN
            },
            Gates {
                menu_open: true,
                ..OPEN
            },
            Gates {
                capture: true,
                ..OPEN
            },
            Gates {
                game_has_input: false,
                ..OPEN
            },
        ] {
            assert_eq!(wanted(core, 100, gates), Levels::OFF, "{gates:?}");
        }
    }

    fn cand(id: u32, can_rumble: bool, active: bool) -> Candidate {
        Candidate {
            id,
            can_rumble,
            active,
        }
    }

    #[test]
    fn the_pad_that_vibrates_is_the_one_being_played_among_those_that_can() {
        assert_eq!(pick_pad(None, &[]), None);
        // Only pads that have a motor.
        assert_eq!(pick_pad(None, &[cand(1, false, true)]), None);
        assert_eq!(
            pick_pad(None, &[cand(1, false, true), cand(2, true, false)]),
            Some(2)
        );
        // The active one wins over the first.
        let pads = [cand(1, true, false), cand(2, true, true)];
        assert_eq!(pick_pad(None, &pads), Some(2));
        assert_eq!(pick_pad(Some(1), &pads), Some(2));
        // The previous one stays while it is active, even when another is too.
        let both = [cand(1, true, true), cand(2, true, true)];
        assert_eq!(pick_pad(Some(2), &both), Some(2));
        // Nobody active: the previous stays, else the first.
        let idle = [cand(1, true, false), cand(2, true, false)];
        assert_eq!(pick_pad(Some(2), &idle), Some(2));
        assert_eq!(pick_pad(Some(9), &idle), Some(1));
        assert_eq!(pick_pad(None, &idle), Some(1));
        // The previous one without a motor is not kept.
        assert_eq!(
            pick_pad(Some(1), &[cand(1, false, true), cand(2, true, false)]),
            Some(2)
        );
    }

    #[test]
    fn the_device_is_told_only_what_changed_and_refreshed_before_it_runs_out() {
        let t0 = Instant::now();
        let mut d = Driver::new();
        let on = lv(100, 0);
        // Nothing playing, nothing wanted: nothing sent.
        assert!(d.step(Some(1), Levels::OFF, t0).is_empty());
        assert_eq!(
            d.step(Some(1), on, t0),
            vec![Action {
                pad: 1,
                levels: on,
                duration_ms: DURATION_MS
            }]
        );
        // The same, soon after: nothing.
        assert!(d
            .step(Some(1), on, t0 + Duration::from_millis(4))
            .is_empty());
        assert!(d
            .step(Some(1), on, t0 + REFRESH - Duration::from_millis(1))
            .is_empty());
        // Refreshed at REFRESH, well inside the device's duration.
        assert_eq!(d.step(Some(1), on, t0 + REFRESH).len(), 1);
        assert!(REFRESH.as_millis() < u128::from(DURATION_MS));
        // A change goes at once.
        let other = lv(100, 50);
        assert_eq!(
            d.step(Some(1), other, t0 + REFRESH + Duration::from_millis(4))[0].levels,
            other
        );
        // Silence stops it, once.
        let stop = d.step(Some(1), Levels::OFF, t0 + Duration::from_secs(1));
        assert_eq!(
            stop,
            vec![Action {
                pad: 1,
                levels: Levels::OFF,
                duration_ms: 0
            }]
        );
        assert!(d
            .step(Some(1), Levels::OFF, t0 + Duration::from_secs(2))
            .is_empty());
    }

    #[test]
    fn a_pad_that_stops_being_the_target_is_stopped_and_the_new_one_plays() {
        let t0 = Instant::now();
        let mut d = Driver::new();
        let on = lv(9, 9);
        d.step(Some(1), on, t0);
        let moved = d.step(Some(2), on, t0 + Duration::from_millis(4));
        assert_eq!(moved.len(), 2);
        assert_eq!(moved[0].pad, 1);
        assert!(moved[0].levels.is_off());
        assert_eq!(moved[1].pad, 2);
        assert_eq!(moved[1].levels, on);
        // No pad can vibrate any more: the one playing is stopped.
        let none = d.step(None, on, t0 + Duration::from_millis(8));
        assert_eq!(none.len(), 1);
        assert_eq!(none[0].pad, 2);
        assert!(d.step(None, on, t0 + Duration::from_millis(12)).is_empty());
    }

    #[test]
    fn a_pad_that_is_gone_is_not_stopped_and_stop_all_leaves_nothing_on() {
        let t0 = Instant::now();
        let mut d = Driver::new();
        d.step(Some(3), lv(1, 1), t0);
        d.pad_gone(3);
        assert!(d.stop_all().is_empty());
        assert!(d.step(None, Levels::OFF, t0).is_empty());
        // Back, and it plays again from the start.
        assert_eq!(d.step(Some(3), lv(1, 1), t0).len(), 1);
        let all = d.stop_all();
        assert_eq!(all.len(), 1);
        assert!(all[0].levels.is_off() && all[0].duration_ms == 0);
        assert!(d.stop_all().is_empty());
    }

    /// The rules of the card end to end: pause, the menu, the game closing and the game losing the
    /// controller each switch the motors off, and the vibration comes back with the game.
    #[test]
    fn pause_menu_close_and_a_lost_controller_all_end_in_a_stop() {
        let t0 = Instant::now();
        let rumble = Rumble::default();
        rumble.set(0, RETRO_RUMBLE_STRONG, u16::MAX);
        let mut d = Driver::new();
        let mut at = t0;
        let mut tick = |d: &mut Driver, held: bool, gates: Gates| {
            rumble.hold(held);
            at += Duration::from_millis(4);
            d.step(Some(1), wanted(rumble.levels(0), 100, gates), at)
        };
        assert_eq!(tick(&mut d, false, OPEN).len(), 1);
        // Paused: stop, and nothing more while it lasts.
        assert!(tick(&mut d, true, OPEN)[0].levels.is_off());
        assert!(tick(&mut d, true, OPEN).is_empty());
        // Resumed: the core's last ask plays again.
        assert_eq!(tick(&mut d, false, OPEN)[0].levels, lv(u16::MAX, 0));
        for closed in [
            Gates {
                menu_open: true,
                ..OPEN
            },
            Gates {
                game_open: false,
                ..OPEN
            },
            Gates {
                game_has_input: false,
                ..OPEN
            },
        ] {
            assert!(tick(&mut d, false, closed)[0].levels.is_off(), "{closed:?}");
            assert_eq!(tick(&mut d, false, OPEN).len(), 1);
        }
    }
}
