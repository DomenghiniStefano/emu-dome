//! The controller thread: reads the pads through [`emudome_platform::pads::PadSource`] (SDL3 on
//! the desktop, Android's own input events on Android), lets
//! [`emudome_core::hotkeys::Router`] decide what the buttons mean, and carries out the result.
//! Everything here is the same on every system; only the source differs.
//!
//! Each pad is read by **position** ([`Pos`]: right face button, bottom one...); triggers past
//! `pad.trig` are L2/R2, the left stick past `pad.stickdpad` (outside the `pad.dead` dead zone)
//! is the d-pad. The router works on positions; each pad's [`PadMap`] (`pad.remap` for its
//! family, `pad.ab`) then gives the game its buttons. Everything is read from the settings
//! through [`PadConfig`] and reloaded at every settings change (`pads::settings_changed`).
//!
//! Routing (pure, in `emudome_core::hotkeys`): in game the buttons go to the core;
//! with the shortcut button (L3) held they are combos; while the interface has the input
//! (quick menu open, or no game) the d-pad and A/B become `emu://nav` events and the game
//! gets nothing. While the Controls section captures a button, nothing is routed.
//!
//! Events to the interface:
//! - `emu://gamepad-connected`, `emu://gamepad-disconnected`: a [`PadInfo`];
//! - `emu://gamepad-changed`: a [`PadInfo`] whose battery charge changed;
//! - `emu://gamepad-state`: a [`PadStates`], while the interface watches (`gamepad_watch`);
//! - the router's actions (`emu://menu`, `emu://nav`, `emu://hotkey`) through the shortcuts'
//!   runner shared with the keyboard (`hotkeys.rs`).

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use emudome_core::bindings::{Family, PadConfig, PadMap, Pos};
use emudome_core::hotkeys::{PadInput, Router};
use emudome_core::input::{Source, Sticks};
use emudome_core::notifications::Notice;
use emudome_core::rumble::{pick_pad, wanted, Candidate, Driver, Gates, Levels};
use emudome_core::ErrorCode;
use emudome_platform::pads::{PadButton, PadDevice, PadEvent, PadKind, PadReading, PadSource};
use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::health::{Part, SharedHealth};
use crate::hotkeys::{HotkeyRunner, Origin};
use crate::pads::{self, PadInfo, PadState, PadStates, PadsState};
use crate::{events, CurrentShared};

/// The source's buttons by position (the Guide button is [`PadInput::guide`], not a position).
const MAP: &[(PadButton, Pos)] = &[
    (PadButton::East, Pos::East),
    (PadButton::South, Pos::South),
    (PadButton::North, Pos::North),
    (PadButton::West, Pos::West),
    (PadButton::L1, Pos::L1),
    (PadButton::R1, Pos::R1),
    (PadButton::Back, Pos::Back),
    (PadButton::Start, Pos::Start),
    (PadButton::Up, Pos::Up),
    (PadButton::Down, Pos::Down),
    (PadButton::Left, Pos::Left),
    (PadButton::Right, Pos::Right),
    (PadButton::L3, Pos::L3),
    (PadButton::R3, Pos::R3),
];

/// How often the controllers are read.
const POLL: Duration = Duration::from_millis(4);

/// `emu://gamepad-state` at most this often (a stick moves at every poll).
const STATE_EVERY: Duration = Duration::from_millis(16);

/// A connected controller.
struct Pad {
    info: PadInfo,
    /// How its positions give the game its buttons (from `pad.remap` for its family).
    map: PadMap,
    /// The directions its sticks gave at the previous poll (`PadConfig::stick_dpad_held`).
    sticks: StickDirs,
    /// It has a motor the game's vibration can use.
    rumble: bool,
}

/// The directions of a pad's sticks at one poll, as d-pad bits.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
struct StickDirs {
    left: u16,
    right: u16,
}

impl Pad {
    fn log_name(&self) -> &str {
        self.info.name.as_deref().unwrap_or("(unnamed)")
    }
}

/// The game's vibration on its way to the controller: which pad plays, what the device was last
/// told (`emudome_core::rumble`, the rules and their tests), and the pads already logged.
struct RumbleOut {
    driver: Driver,
    /// The pad that vibrates, kept while it is the one being played.
    target: Option<u32>,
    /// Pads whose first vibration, or whose refusal, is in the log.
    logged: Vec<u32>,
}

impl RumbleOut {
    fn new() -> Self {
        Self {
            driver: Driver::new(),
            target: None,
            logged: Vec::new(),
        }
    }

    /// One poll: the strength the game asks (`core`, off while its session is held) scaled by the
    /// row and gated by `gates`, sent to the pad being played if it changed or is due again.
    fn update(
        &mut self,
        source: &mut PadSource,
        pads: &[Pad],
        readings: &[Reading],
        want: Levels,
        now: Instant,
    ) {
        let candidates: Vec<Candidate> = pads
            .iter()
            .zip(readings)
            .map(|(pad, r)| Candidate {
                id: pad.info.id,
                can_rumble: pad.rumble,
                active: r.held != 0 || r.sticks != StickDirs::default(),
            })
            .collect();
        self.target = pick_pad(self.target, &candidates);
        for action in self.driver.step(self.target, want, now) {
            let Levels { strong, weak } = action.levels;
            let accepted = source.rumble(action.pad, strong, weak, action.duration_ms);
            if action.duration_ms == 0 || self.logged.contains(&action.pad) {
                continue;
            }
            self.logged.push(action.pad);
            let name = pads
                .iter()
                .find(|p| p.info.id == action.pad)
                .map_or("(unnamed)", Pad::log_name);
            if accepted {
                log::info!("rumble: first vibration sent to {name} (strong {strong}, weak {weak})");
            } else {
                log::warn!("rumble: {name} refused the vibration");
            }
        }
    }

    fn pad_gone(&mut self, id: u32) {
        self.driver.pad_gone(id);
        self.logged.retain(|p| *p != id);
    }
}

/// The sticks the game gets: the first pad with a stick off centre (several pads are one player).
fn game_sticks(readings: &[Reading]) -> Sticks {
    readings
        .iter()
        .map(|r| Sticks {
            left: (r.axes[0], r.axes[1]),
            right: (r.axes[2], r.axes[3]),
        })
        .find(|s| *s != Sticks::default())
        .unwrap_or_default()
}

/// One poll of one pad.
#[derive(Debug, PartialEq)]
struct Reading {
    /// Positions held: buttons and triggers past the threshold, plus the left stick as d-pad.
    input: PadInput,
    /// The same without the stick, for the tester.
    held: u16,
    axes: [i16; 6],
    /// The sticks' directions, kept for the next poll.
    sticks: StickDirs,
}

/// What the router reads of one pad's state; `before`: its sticks' directions at the previous
/// poll, so a stick near `pad.stickdpad` does not flicker a direction (each flicker a press).
fn reading(raw: &PadReading, config: &PadConfig, before: StickDirs) -> Reading {
    let mut held = MAP
        .iter()
        .filter(|(button, _)| raw.buttons & button.bit() != 0)
        .fold(0, |held, (_, pos)| held | pos.bit());
    let axes = raw.axes;
    let threshold = config.trigger_threshold();
    if axes[4] > threshold {
        held |= Pos::L2.bit();
    }
    if axes[5] > threshold {
        held |= Pos::R2.bit();
    }
    let sticks = StickDirs {
        left: config.stick_dpad_held(axes[0], axes[1], before.left),
        right: config.stick_dpad_held(axes[2], axes[3], before.right),
    };
    Reading {
        input: PadInput {
            buttons: held | sticks.left,
            guide: raw.buttons & PadButton::Guide.bit() != 0,
            // The right stick as directions too: the interface's own steps (`Nav::Stick*`).
            stick: sticks.right,
        },
        held,
        axes,
        sticks,
    }
}

/// The remap family of a pad's kind.
fn family(kind: PadKind) -> Family {
    match kind {
        PadKind::Xbox => Family::Xbox,
        PadKind::PlayStation => Family::PlayStation,
        PadKind::Nintendo => Family::Switch,
        PadKind::Other => Family::Generic,
    }
}

/// What the interface knows of a pad.
fn info(device: &PadDevice) -> PadInfo {
    PadInfo {
        id: device.id,
        name: device.name.clone(),
        family: family(device.kind),
        vendor: device.vendor,
        product: device.product,
        battery: device.battery,
    }
}

/// Starts the controller thread. A thread that cannot start, a source that does not open, or a
/// panic on the thread is reported to the interface (`controllersUnavailable`, `threadStopped`).
pub fn spawn(
    app: AppHandle,
    current: CurrentShared,
    menu_open: Arc<AtomicBool>,
    pads: PadsState,
    hotkeys: Arc<HotkeyRunner>,
    health: SharedHealth,
) {
    let thread_health = health.clone();
    let spawned = std::thread::Builder::new()
        .name("emudome-gamepad".into())
        .spawn(move || {
            let reported = thread_health.clone();
            thread_health.guard(Part::Controllers, || {
                run(app, current, menu_open, pads, &hotkeys, &reported);
            });
        });
    if let Err(e) = spawned {
        log::error!("controller thread not started: {e}");
        health.set(Part::Controllers, Some(ErrorCode::ControllersUnavailable));
    }
}

fn run(
    app: AppHandle,
    current: CurrentShared,
    menu_open: Arc<AtomicBool>,
    shared_pads: PadsState,
    hotkeys: &HotkeyRunner,
    health: &SharedHealth,
) {
    let mut source = match PadSource::open() {
        Ok(source) => source,
        Err(detail) => {
            log::warn!("controllers unavailable ({}): {detail}", PadSource::BACKEND);
            health.set(Part::Controllers, Some(ErrorCode::ControllersUnavailable));
            return;
        }
    };
    log::info!("controllers: {} ready", PadSource::BACKEND);

    let mut pads: Vec<Pad> = Vec::new();
    let mut config = PadConfig::default();
    // The generation the config was read at; `None` until the settings are open.
    let mut config_at: Option<u64> = None;
    let mut router = Router::new(config.bindings());
    let mut last_state: Option<PadStates> = None;
    let mut last_state_at = Instant::now();
    let mut events_in = Vec::new();
    let mut rumble = RumbleOut::new();
    loop {
        let generation = pads::config_generation();
        if config_at != Some(generation) {
            if let Some(fresh) = pads::current_config(&app) {
                config = fresh;
                config_at = Some(generation);
                router.set_bindings(config.bindings());
                for pad in &mut pads {
                    pad.map = config.pad_map(pad.info.family);
                }
            }
        }

        source.poll(&mut events_in);
        for event in events_in.drain(..) {
            match event {
                PadEvent::Added { device, at_start } => {
                    let pad = Pad {
                        info: info(&device),
                        map: config.pad_map(family(device.kind)),
                        sticks: StickDirs::default(),
                        rumble: device.rumble,
                    };
                    log::info!(
                        "controller connected: {} (type {}, family {}, vid {:04x}, pid {:04x}, battery {:?}, rumble {})",
                        pad.log_name(),
                        device.type_name,
                        pad.info.family.id(),
                        pad.info.vendor,
                        pad.info.product,
                        pad.info.battery,
                        pad.rumble,
                    );
                    emit(&app, events::GAMEPAD_CONNECTED, pad.info.clone());
                    // The controllers already there at start arrive as «added» too: only the ones
                    // connected afterwards become a notification (X03, #32).
                    if !at_start {
                        crate::notifications::record(
                            &app,
                            Notice::ControllerConnected {
                                name: pad.info.name.clone().unwrap_or_default(),
                            },
                        );
                    }
                    shared_pads.list.lock().push(pad.info.clone());
                    pads.push(pad);
                }
                PadEvent::Battery { id, battery } => {
                    if let Some(pad) = pads.iter_mut().find(|p| p.info.id == id) {
                        if pad.info.battery != battery {
                            pad.info.battery = battery;
                            for listed in shared_pads.list.lock().iter_mut() {
                                if listed.id == pad.info.id {
                                    listed.battery = battery;
                                }
                            }
                            emit(&app, events::GAMEPAD_CHANGED, pad.info.clone());
                        }
                    }
                }
                PadEvent::Removed(id) => {
                    if let Some(i) = pads.iter().position(|p| p.info.id == id) {
                        let pad = pads.remove(i);
                        rumble.pad_gone(pad.info.id);
                        log::info!("controller disconnected: {}", pad.log_name());
                        shared_pads.list.lock().retain(|p| p.id != pad.info.id);
                        emit(&app, events::GAMEPAD_DISCONNECTED, pad.info.clone());
                    }
                }
            }
        }

        let readings: Vec<Reading> = pads
            .iter_mut()
            .map(|p| {
                let r = reading(
                    &source.read(p.info.id).unwrap_or_default(),
                    &config,
                    p.sticks,
                );
                p.sticks = r.sticks;
                r
            })
            .collect();
        let input = readings
            .iter()
            .fold(PadInput::default(), |all, r| PadInput {
                buttons: all.buttons | r.input.buttons,
                guide: all.guide || r.input.guide,
                stick: all.stick | r.input.stick,
            });

        if shared_pads.watch.load(Ordering::Relaxed) {
            let states = PadStates {
                pads: pads
                    .iter()
                    .zip(&readings)
                    .map(|(pad, r)| PadState {
                        id: pad.info.id,
                        held: Pos::in_mask(r.held),
                        axes: r.axes,
                    })
                    .collect(),
            };
            let now = Instant::now();
            if last_state.as_ref() != Some(&states) && now - last_state_at >= STATE_EVERY {
                emit(&app, events::GAMEPAD_STATE, states.clone());
                last_state = Some(states);
                last_state_at = now;
            }
        } else {
            last_state = None;
        }

        let shared = current.load_full();
        if shared_pads.capture.load(Ordering::Relaxed) {
            // The Controls section is waiting for a button: nothing plays, nothing navigates.
            router.absorb(input);
            if let Some(shared) = shared {
                shared.input.set_mask(Source::Gamepad, 0);
                shared.input.set_sticks(Sticks::default());
            }
            rumble.update(&mut source, &pads, &readings, Levels::OFF, Instant::now());
            std::thread::sleep(POLL);
            continue;
        }
        // Without a game the interface (start screen) takes the controller.
        let ui_has_input = shared.is_none() || menu_open.load(Ordering::Relaxed);
        let routed = router.step(input, ui_has_input, Instant::now());
        // The game's vibration: off unless a game is open, in front and has the controller.
        let want = wanted(
            shared.as_ref().map_or(Levels::OFF, |s| s.rumble.levels(0)),
            config.rumble,
            Gates {
                game_open: shared.is_some(),
                menu_open: menu_open.load(Ordering::Relaxed),
                capture: false,
                game_has_input: routed.game_has_input,
            },
        );
        rumble.update(&mut source, &pads, &readings, want, Instant::now());
        if let Some(shared) = shared {
            // The router lets positions through; each pad turns its own into game buttons.
            let mask = pads.iter().zip(&readings).fold(0, |mask, (pad, r)| {
                mask | pad.map.apply(r.input.buttons & routed.game_mask)
            });
            shared.input.set_mask(Source::Gamepad, mask);
            // The sticks as they are (cores keep their own dead zones), from the first pad that
            // moves one; centred while the menu or a combo has the controller.
            shared.input.set_sticks(if routed.game_has_input {
                game_sticks(&readings)
            } else {
                Sticks::default()
            });
        }
        hotkeys.run(routed.actions, Origin::Pads);
        std::thread::sleep(POLL);
    }
}

fn emit<S: Serialize + Clone>(app: &AppHandle, name: &str, payload: S) {
    if let Err(e) = app.emit(name, payload) {
        log::warn!("{name} not delivered: {e}");
    }
}

#[cfg(test)]
mod tests {
    use emudome_core::bindings::{Family, PadConfig, Pos};
    use emudome_core::hotkeys::PadInput;
    use emudome_platform::pads::{PadButton, PadKind, PadReading};

    use super::{family, reading, Reading, StickDirs, MAP};

    #[test]
    fn every_position_but_the_triggers_has_a_button_and_guide_has_none() {
        for pos in Pos::ALL {
            let mapped = MAP.iter().filter(|(_, p)| *p == pos).count();
            let expected = usize::from(!matches!(pos, Pos::L2 | Pos::R2));
            assert_eq!(mapped, expected, "{pos:?}");
        }
        for button in PadButton::ALL {
            let mapped = MAP.iter().filter(|(b, _)| *b == button).count();
            assert_eq!(
                mapped,
                usize::from(button != PadButton::Guide),
                "{button:?}"
            );
        }
    }

    #[test]
    fn kinds_give_their_remap_family() {
        assert_eq!(family(PadKind::Xbox), Family::Xbox);
        assert_eq!(family(PadKind::PlayStation), Family::PlayStation);
        assert_eq!(family(PadKind::Nintendo), Family::Switch);
        assert_eq!(family(PadKind::Other), Family::Generic);
    }

    #[test]
    fn a_reading_folds_triggers_guide_and_sticks_as_before() {
        let config = PadConfig::default();
        let threshold = config.trigger_threshold();
        let raw = PadReading {
            buttons: PadButton::South.bit() | PadButton::Guide.bit(),
            axes: [32767, 0, 0, -32768, threshold.saturating_add(1), threshold],
        };
        let r = reading(&raw, &config, StickDirs::default());
        let held = Pos::South.bit() | Pos::L2.bit();
        let sticks = StickDirs {
            left: config.stick_dpad_mask(32767, 0),
            right: config.stick_dpad_mask(0, -32768),
        };
        assert_eq!(
            r,
            Reading {
                input: PadInput {
                    buttons: held | sticks.left,
                    guide: true,
                    stick: sticks.right,
                },
                held,
                axes: raw.axes,
                sticks,
            }
        );
        assert_ne!(r.input.stick, 0, "the right stick up is a step");
    }

    #[test]
    fn a_stick_near_the_threshold_keeps_its_direction_from_one_poll_to_the_next() {
        let config = PadConfig::default();
        let on = PadReading {
            buttons: 0,
            axes: [i16::MAX, 0, 0, i16::MAX, 0, 0],
        };
        let first = reading(&on, &config, StickDirs::default());
        assert_ne!(first.sticks.left, 0);
        assert_ne!(first.sticks.right, 0);
        // Both sticks back just under `pad.stickdpad` (50%), still over the release margin.
        let just_under = i16::try_from(i32::from(i16::MAX) * 47 / 100).unwrap_or(0);
        let near = PadReading {
            buttons: 0,
            axes: [just_under, 0, 0, just_under, 0, 0],
        };
        let kept = reading(&near, &config, first.sticks);
        assert_eq!(kept.sticks, first.sticks, "no release, so no new press");
        assert_eq!(kept.input.buttons, first.input.buttons);
        assert_eq!(kept.input.stick, first.input.stick);
        // From rest the same position is nothing.
        let fresh = reading(&near, &config, StickDirs::default());
        assert_eq!(fresh.sticks, StickDirs::default());
    }
}
