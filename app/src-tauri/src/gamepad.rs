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
//! gets nothing. While the interface reads the buttons itself (a button's capture, the button
//! test), nothing is routed but Guide / Home, as the way out (`Router::listen`).
//!
//! Events to the interface:
//! - `emu://gamepad-connected`, `emu://gamepad-disconnected`: a [`PadInfo`];
//! - `emu://gamepad-changed`: a [`PadInfo`] whose battery charge changed;
//! - `emu://gamepad-state`: a [`PadStates`], while the interface watches (`gamepad_watch`);
//! - the router's actions (`emu://menu`, `emu://nav`, `emu://hotkey`) through the shortcuts'
//!   runner shared with the keyboard (`hotkeys.rs`);
//! - the guided setup of a controller the system does not know (#304, SDL3 only): the saved
//!   mappings are given to SDL before the pads are read, and the thread runs the setup's jobs
//!   (`pads::Pads::mapping`) and its capture (`emudome_core::pad_mapping::Mapper`), telling
//!   `pads://mapping-progress`, `-ended`, `-unmapped` and `-saved`. While a setup runs nothing
//!   plays or navigates.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc};
use std::time::{Duration, Instant};

use emudome_core::bindings::{left_stick_is_dpad, Family, PadConfig, PadMap, Pos};
use emudome_core::hotkeys::{PadInput, Router};
use emudome_core::input::{InputState, Sensor, SensorSet, Source, Sticks};
use emudome_core::pad_mapping::{
    Mapper, Notice, RawDevice, RawPads, RawSample, Store, UnmappedPad, FILE as MAPPINGS_FILE,
};
use emudome_core::rumble::{pick_pad, wanted, Candidate, Driver, Gates, Levels};
use emudome_core::tilt::{
    choose_source, in_core_units, push_motion, stick_motion, Motion, MotionSource, MouseTilt,
};
use emudome_core::{ErrorCode, Shared};
use emudome_platform::pads::{
    PadButton, PadDevice, PadEvent, PadKind, PadReading, PadSensors, PadSource, RawPad,
};
use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::health::{Part, SharedHealth};
use crate::hotkeys::{HotkeyRunner, Origin};
use crate::pads::{self, PadInfo, PadState, PadStates, PadsState};
use crate::stick_pointer::{self, StickPointerOut, Touch};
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
    /// The motion sensors it has, and the ones running now.
    sensors: PadSensors,
    sensors_on: PadSensors,
}

/// The directions of a pad's sticks at one poll, as d-pad bits, and its analog triggers held
/// (`Pos::L2` / `Pos::R2` bits), kept for the next poll's release margins.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
struct StickDirs {
    left: u16,
    right: u16,
    triggers: u16,
}

/// How far under `pad.trig` (a tenth of the axis, as
/// [`emudome_core::bindings::STICK_RELEASE_MARGIN`] for the sticks) a
/// trigger already held goes off again: a trigger resting near the threshold would otherwise
/// flicker, and each flicker is a new press (L2 / R2 step the Settings level outside a game).
const TRIGGER_RELEASE_MARGIN: i16 = i16::MAX / 10;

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

/// Which of a pad's motion sensors run: only for the `controller` source, and only the ones the
/// core turned on (a running sensor costs the pad's battery) that the pad has.
fn wanted_sensors(source: MotionSource, enabled: SensorSet, has: PadSensors) -> PadSensors {
    if source != MotionSource::Controller {
        return PadSensors::NONE;
    }
    PadSensors {
        accel: has.accel && enabled.contains(Sensor::Accelerometer),
        gyro: has.gyro && enabled.contains(Sensor::Gyroscope),
    }
}

/// The motion sensors' source (`pad.gyro`, #275): the one source `emudome_core::tilt::choose_source`
/// picked writes the readings the core asks for, the others are not read.
struct MotionOut {
    /// The source at the previous poll: a change to one that does not feed levels the device once.
    last: Option<MotionSource>,
    /// Pads whose sensors, or whose refusal, are in the log.
    logged: Vec<u32>,
    /// The mouse as a tilt, fed by `motion_mouse` through `InputState::add_mouse_move`.
    mouse: MouseTilt,
    /// When the mouse tilt was last eased.
    mouse_at: Option<Instant>,
}

impl MotionOut {
    fn new() -> Self {
        Self {
            last: None,
            logged: Vec::new(),
            mouse: MouseTilt::default(),
            mouse_at: None,
        }
    }

    /// The mouse tilt after this poll: the movement taken since the last one pushed, the tilt
    /// eased by the time passed. Any other source (or no game) drains the movement and levels it.
    fn mouse_motion(&mut self, input: &InputState, on: bool, now: Instant) -> Motion {
        let (delta, extent) = input.take_mouse_move();
        if !on {
            self.mouse.recenter();
            self.mouse_at = None;
            return Motion::REST;
        }
        let dt = self.mouse_at.map_or(0.0, |at| (now - at).as_secs_f32());
        self.mouse_at = Some(now);
        self.mouse.push_delta(delta.0, delta.1, extent);
        self.mouse.ease(dt);
        self.mouse.motion()
    }

    /// One poll. `shared`: the open game, `None` with no game (every pad's sensors go off).
    /// `stick`: the right stick a tilt follows, centred while the interface has the input.
    fn update(
        &mut self,
        source: &mut PadSource,
        pads: &mut [Pad],
        choice: MotionSource,
        shared: Option<&Shared>,
        stick: (i16, i16),
    ) {
        let enabled = shared.map_or(SensorSet::NONE, |s| s.input.sensors_enabled());
        let active = if shared.is_some() {
            choice
        } else {
            MotionSource::Off
        };
        let target = pads.iter().position(|p| p.sensors.any());
        for (i, pad) in pads.iter_mut().enumerate() {
            let has = if Some(i) == target {
                pad.sensors
            } else {
                PadSensors::NONE
            };
            let want = wanted_sensors(active, enabled, has);
            if want != pad.sensors_on {
                pad.sensors_on = source.set_sensors(pad.info.id, want);
                if want.any() && !self.logged.contains(&pad.info.id) {
                    self.logged.push(pad.info.id);
                    log::info!(
                        "motion: {} sensors on (wanted {want:?}, on {:?})",
                        pad.log_name(),
                        pad.sensors_on
                    );
                }
            }
        }
        let Some(shared) = shared else {
            self.last = None;
            return;
        };
        let input = &shared.input;
        let mouse = self.mouse_motion(input, active == MotionSource::Mouse, Instant::now());
        let motion = match active {
            MotionSource::Mouse => Some(mouse),
            MotionSource::Controller => target
                .and_then(|i| source.read_motion(pads[i].info.id))
                .map(|m| Motion {
                    accel: m.accel,
                    gyro: m.gyro,
                }),
            MotionSource::RightStick => Some(stick_motion(stick.0, stick.1)),
            // The phone's sensors wait for Trello #274: they level the device, as `off` does.
            MotionSource::Phone | MotionSource::Off => {
                (self.last != Some(active)).then_some(Motion::REST)
            }
        };
        self.last = Some(active);
        if let Some(motion) = motion {
            push_motion(input, &in_core_units(input.accel_in_g(), &motion));
        }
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
    /// Positions held: buttons and triggers past the threshold, without the sticks (the tester's
    /// and the vibration's).
    held: u16,
    /// The Guide / Home button.
    guide: bool,
    axes: [i16; 6],
    /// The sticks' directions, kept for the next poll.
    sticks: StickDirs,
}

impl Reading {
    /// What the router reads of this pad: the positions held, the left stick as the d-pad too when
    /// `fold_left_stick` ([`emudome_core::bindings::left_stick_is_dpad`]: always in the interface,
    /// in a game only on a console with no left analog), and the right stick as directions for the
    /// interface's own steps (`Nav::Stick*`).
    fn input(&self, fold_left_stick: bool) -> PadInput {
        PadInput {
            buttons: if fold_left_stick {
                self.held | self.sticks.left
            } else {
                self.held
            },
            guide: self.guide,
            stick: self.sticks.right,
        }
    }
}

/// Every pad's [`Reading::input`], merged: the controllers are one player.
fn merged_input(readings: &[Reading], fold_left_stick: bool) -> PadInput {
    readings
        .iter()
        .map(|r| r.input(fold_left_stick))
        .fold(PadInput::default(), |all, input| PadInput {
            buttons: all.buttons | input.buttons,
            guide: all.guide || input.guide,
            stick: all.stick | input.stick,
        })
}

/// What one pad's state is; `before`: its sticks' directions and triggers at the previous poll,
/// so a stick near `pad.stickdpad` or a trigger near `pad.trig` does not flicker (each flicker a
/// press).
fn reading(raw: &PadReading, config: &PadConfig, before: StickDirs) -> Reading {
    let held = MAP
        .iter()
        .filter(|(button, _)| raw.buttons & button.bit() != 0)
        .fold(0, |held, (_, pos)| held | pos.bit());
    let axes = raw.axes;
    let on = config.trigger_threshold();
    let off = on.saturating_sub(TRIGGER_RELEASE_MARGIN).max(0);
    let triggers = [(Pos::L2, axes[4]), (Pos::R2, axes[5])]
        .into_iter()
        .filter(|(pos, axis)| {
            *axis
                > if before.triggers & pos.bit() != 0 {
                    off
                } else {
                    on
                }
        })
        .fold(0, |mask, (pos, _)| mask | pos.bit());
    let held = held | triggers;
    let sticks = StickDirs {
        left: config.stick_dpad_held(axes[0], axes[1], before.left),
        right: config.stick_dpad_held(axes[2], axes[3], before.right),
        triggers,
    };
    Reading {
        held,
        guide: raw.buttons & PadButton::Guide.bit() != 0,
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
    let (mut mapper, jobs) = start_mapper(&app, &mut source, &shared_pads);

    let mut pads: Vec<Pad> = Vec::new();
    let mut config = PadConfig::default();
    // The generation the config was read at; `None` until the settings are open.
    let mut config_at: Option<u64> = None;
    let mut router = Router::new(config.bindings());
    let mut last_state: Option<PadStates> = None;
    let mut last_state_at = Instant::now();
    let mut events_in = Vec::new();
    let mut rumble = RumbleOut::new();
    let mut motion = MotionOut::new();
    let mut stylus = StickPointerOut::default();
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
                PadEvent::Added { device, .. } => {
                    let pad = Pad {
                        info: info(&device),
                        map: config.pad_map(family(device.kind)),
                        sticks: StickDirs::default(),
                        rumble: device.rumble,
                        sensors: source.sensors(device.id),
                        sensors_on: PadSensors::NONE,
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
                    // A toast only (#386): the notification centre keeps what needs the user.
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
                PadEvent::Unmapped(raw) => {
                    log::info!(
                        "controller without a mapping: {} (guid {}, vid {:04x}, pid {:04x})",
                        raw.name.as_deref().unwrap_or("unnamed"),
                        raw.guid,
                        raw.vendor,
                        raw.product,
                    );
                    if let Some(mapper) = &mut mapper {
                        mapper.unmapped_added(unmapped(raw));
                    }
                }
                PadEvent::UnmappedGone(id) => {
                    if let Some(mapper) = &mut mapper {
                        mapper.unmapped_gone(id);
                    }
                }
            }
        }
        if let Some(mapper) = &mut mapper {
            drive_mapper(&app, mapper, jobs.as_ref(), &mut source);
        }
        let mapping_running = mapper.as_ref().is_some_and(Mapper::is_capturing);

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
        let listening = shared_pads.capture.load(Ordering::Relaxed);
        if listening || mapping_running {
            // The interface reads the buttons itself (a capture, the button test), or a
            // controller is being set up: nothing plays, nothing navigates. While it reads them,
            // Guide / Home alone reaches it, as the way out (`Nav::Home`).
            let input = merged_input(&readings, true);
            if mapping_running {
                router.absorb(input);
            } else {
                hotkeys.run(router.listen(input), Origin::Pads);
            }
            if let Some(shared) = shared {
                shared.input.set_mask(Source::Gamepad, 0);
                shared.input.set_sticks(Sticks::default());
                shared.input.set_interface_has_input(true);
            }
            rumble.update(&mut source, &pads, &readings, Levels::OFF, Instant::now());
            std::thread::sleep(POLL);
            continue;
        }
        // Without a game the interface (start screen) takes the controller.
        let ui_has_input = shared.is_none() || menu_open.load(Ordering::Relaxed);
        // The left stick is also the d-pad in the interface, and in a game only where the console
        // has no left analog: the 3DS's Circle Pad is an analog, never a d-pad as well.
        let fold_left_stick = left_stick_is_dpad(
            shared
                .as_ref()
                .is_some_and(|s| s.input.left_stick_is_analog()),
            ui_has_input,
        );
        let input = merged_input(&readings, fold_left_stick);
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
        // The right stick as a tilt is the game's only while it has the controller.
        let tilt_stick = if routed.game_has_input {
            game_sticks(&readings).right
        } else {
            (0, 0)
        };
        motion.update(
            &mut source,
            &mut pads,
            choose_source(&config.gyro, pads::motion_offers()),
            shared.as_deref(),
            tilt_stick,
        );
        // The right stick as the stylus: the DS only, the setting on, the game has the controller.
        let stylus_on = config.pointer == "right_stick"
            && routed.game_has_input
            && shared
                .as_ref()
                .is_some_and(|s| s.input.stick_pointer_available());
        let press = emudome_core::stick_pointer::press_pos(config.modifier);
        let out = stylus.step(
            stick_pointer::Poll {
                on: stylus_on,
                stick: game_sticks(&readings).right,
                pressed: readings.iter().any(|r| r.held & press.bit() != 0),
                dead: config.dead_zone,
                now: Instant::now(),
            },
            || stick_pointer::world(&app, &shared_pads, shared.as_deref()?),
        );
        if let Some(shared) = shared.as_deref() {
            match out.touch {
                Touch::Keep => {}
                Touch::Press(at) => shared.input.set_pointer(Some(at)),
                Touch::Release => shared.input.set_pointer(None),
            }
        }
        if let Some(cursor) = out.cursor {
            emit(&app, events::STICK_POINTER, cursor);
        }
        if let Some(shared) = shared {
            // The router lets positions through; each pad turns its own into game buttons.
            // The console's own buttons only are kept later, by the input itself (`mask`).
            let mask = pads.iter().zip(&readings).fold(0, |mask, (pad, r)| {
                mask | pad
                    .map
                    .apply(r.input(fold_left_stick).buttons & routed.game_mask)
            });
            shared.input.set_mask(Source::Gamepad, mask);
            // The touch sticks too read centred while the menu or a combo has the input.
            shared.input.set_interface_has_input(!routed.game_has_input);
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

/// The guided setup's state and its job queue, with the saved mappings already given to SDL
/// (before the pads are read, so a known pad is a gamepad from its first poll). `(None, None)`
/// where the backend has no setup (Android) or the data folder is unknown.
fn start_mapper(
    app: &AppHandle,
    source: &mut PadSource,
    shared: &PadsState,
) -> (Option<Mapper>, Option<mpsc::Receiver<pads::MappingJob>>) {
    if !PadSource::MAPPING {
        return (None, None);
    }
    let Some(dir) = crate::dirs::local_or_log(app, "controller mappings") else {
        return (None, None);
    };
    let mut mapper = Mapper::new(Store::new(dir.join("local-settings").join(MAPPINGS_FILE)));
    match mapper.apply_saved(&mut SourceRaw(source)) {
        Ok(0) => {}
        Ok(given) => log::info!("controller mappings: {given} saved ones given to the system"),
        // Left as it is (never written over); the interface reads the same code from the list.
        Err(code) => log::warn!("saved controller mappings not applied: {code:?}"),
    }
    (Some(mapper), Some(shared.serve_jobs()))
}

/// One round of the setup on the controller thread: the jobs the commands queued, the capture of
/// the pad being set up, and the events that came of both.
fn drive_mapper(
    app: &AppHandle,
    mapper: &mut Mapper,
    jobs: Option<&mpsc::Receiver<pads::MappingJob>>,
    source: &mut PadSource,
) {
    let mut raw = SourceRaw(source);
    if let Some(jobs) = jobs {
        while let Ok(job) = jobs.try_recv() {
            job(mapper, &mut raw);
        }
    }
    mapper.tick(&mut raw);
    for notice in mapper.take_notices() {
        match notice {
            Notice::Progress(p) => emit(app, events::PADS_MAPPING_PROGRESS, p),
            Notice::Ended(e) => emit(app, events::PADS_MAPPING_ENDED, e),
            Notice::Unmapped(list) => emit(app, events::PADS_MAPPING_UNMAPPED, list),
            Notice::Saved(list) => emit(app, events::PADS_MAPPING_SAVED, list),
        }
    }
}

fn unmapped(raw: RawPad) -> UnmappedPad {
    UnmappedPad {
        id: raw.id,
        guid: raw.guid,
        name: raw.name,
        vendor: raw.vendor,
        product: raw.product,
    }
}

/// The platform's [`PadSource`] as the setup's [`RawPads`].
struct SourceRaw<'a>(&'a mut PadSource);

impl RawPads for SourceRaw<'_> {
    fn open(&mut self, id: u32) -> Option<RawDevice> {
        self.0.raw_open(id).map(|pad| RawDevice {
            id: pad.id,
            guid: pad.guid,
            name: pad.name,
        })
    }

    fn read(&mut self, id: u32) -> Option<RawSample> {
        self.0.raw_read(id).map(|s| RawSample {
            buttons: s.buttons,
            hats: s.hats,
            axes: s.axes,
        })
    }

    fn close(&mut self, id: u32) {
        self.0.raw_close(id);
    }

    fn platform(&self) -> String {
        self.0.mapping_platform()
    }

    fn add_mapping(&mut self, line: &str) -> Result<(), String> {
        self.0.add_mapping(line)
    }

    fn reset_mappings(&mut self, lines: &[String]) -> Result<(), String> {
        self.0.reset_mappings(lines)
    }
}

fn emit<S: Serialize + Clone>(app: &AppHandle, name: &str, payload: S) {
    if let Err(e) = app.emit(name, payload) {
        log::warn!("{name} not delivered: {e}");
    }
}

#[cfg(test)]
mod tests {
    use emudome_core::bindings::{has_left_analog, left_stick_is_dpad, Family, PadConfig, Pos};
    use emudome_core::hotkeys::PadInput;
    use emudome_core::ConsoleId;
    use emudome_platform::pads::{PadButton, PadKind, PadReading};

    use super::{family, merged_input, reading, Reading, StickDirs, MAP, TRIGGER_RELEASE_MARGIN};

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
    fn a_pads_sensors_run_only_for_the_controller_source_and_what_the_core_turned_on() {
        use emudome_core::input::{Sensor, SensorSet};
        use emudome_core::tilt::MotionSource;
        use emudome_platform::pads::PadSensors;

        use super::wanted_sensors;

        let both = PadSensors {
            accel: true,
            gyro: true,
        };
        let on = SensorSet::NONE.with(Sensor::Gyroscope);
        assert_eq!(
            wanted_sensors(MotionSource::Controller, on, both),
            PadSensors {
                accel: false,
                gyro: true
            }
        );
        for other in [
            MotionSource::Phone,
            MotionSource::Mouse,
            MotionSource::RightStick,
            MotionSource::Off,
        ] {
            assert_eq!(wanted_sensors(other, on, both), PadSensors::NONE);
        }
        // A pad without a gyroscope is not asked for one; nothing on, nothing asked.
        let accel_only = PadSensors {
            accel: true,
            gyro: false,
        };
        assert_eq!(
            wanted_sensors(MotionSource::Controller, on, accel_only),
            PadSensors::NONE
        );
        assert_eq!(
            wanted_sensors(MotionSource::Controller, SensorSet::NONE, both),
            PadSensors::NONE
        );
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
            triggers: Pos::L2.bit(),
        };
        assert_eq!(
            r,
            Reading {
                held,
                guide: true,
                axes: raw.axes,
                sticks,
            }
        );
        // Folded (the interface, and a game with no left analog): the left stick is the d-pad.
        assert_eq!(
            r.input(true),
            PadInput {
                buttons: held | sticks.left,
                guide: true,
                stick: sticks.right,
            }
        );
        assert_ne!(r.input(true).stick, 0, "the right stick up is a step");
    }

    #[test]
    fn the_circle_pad_is_not_the_d_pad_in_a_3ds_game() {
        let config = PadConfig::default();
        let raw = PadReading {
            buttons: PadButton::South.bit(),
            axes: [32767, 0, 0, 0, 0, 0],
        };
        let r = reading(&raw, &config, StickDirs::default());
        assert_ne!(r.sticks.left, 0, "the stick is past pad.stickdpad");
        for console in ConsoleId::ALL {
            let in_game = left_stick_is_dpad(has_left_analog(console), false);
            let in_menu = left_stick_is_dpad(has_left_analog(console), true);
            assert!(in_menu, "{console:?}: the menus step with the stick");
            let buttons = r.input(in_game).buttons;
            if console == ConsoleId::N3ds {
                assert_eq!(buttons, Pos::South.bit(), "3DS: analog only");
            } else {
                assert_eq!(buttons, Pos::South.bit() | r.sticks.left, "{console:?}");
            }
        }
    }

    #[test]
    fn several_pads_are_one_player_and_one_fold() {
        let config = PadConfig::default();
        let a = reading(
            &PadReading {
                buttons: PadButton::South.bit(),
                axes: [0; 6],
            },
            &config,
            StickDirs::default(),
        );
        let b = reading(
            &PadReading {
                buttons: PadButton::Guide.bit(),
                axes: [-32768, 0, 0, 32767, 0, 0],
            },
            &config,
            StickDirs::default(),
        );
        let readings = [a, b];
        let folded = merged_input(&readings, true);
        assert_eq!(folded.buttons, Pos::South.bit() | readings[1].sticks.left);
        assert!(folded.guide);
        assert_eq!(folded.stick, readings[1].sticks.right);
        assert_eq!(merged_input(&readings, false).buttons, Pos::South.bit());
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
        assert_eq!(kept.input(true), first.input(true));
        // From rest the same position is nothing.
        let fresh = reading(&near, &config, StickDirs::default());
        assert_eq!(fresh.sticks, StickDirs::default());
    }

    #[test]
    fn a_trigger_near_the_threshold_stays_held_until_under_the_release_margin() {
        let config = PadConfig::default();
        let on = config.trigger_threshold();
        let at = |l2: i16, r2: i16| PadReading {
            buttons: 0,
            axes: [0, 0, 0, 0, l2, r2],
        };
        let both = Pos::L2.bit() | Pos::R2.bit();
        let first = reading(
            &at(on.saturating_add(1), on.saturating_add(1)),
            &config,
            StickDirs::default(),
        );
        assert_eq!(first.held, both);
        // Resting just under `pad.trig`, inside the margin: still held, so no new press.
        let resting = on.saturating_sub(TRIGGER_RELEASE_MARGIN / 2);
        let near = at(resting, resting);
        let kept = reading(&near, &config, first.sticks);
        assert_eq!(kept.held, both, "no release, so no new level step");
        // From rest the same position is nothing.
        assert_eq!(reading(&near, &config, StickDirs::default()).held, 0);
        // Past the margin it is released.
        let low = at(on.saturating_sub(TRIGGER_RELEASE_MARGIN + 1), 0);
        assert_eq!(reading(&low, &config, kept.sticks).held, 0);
    }
}
