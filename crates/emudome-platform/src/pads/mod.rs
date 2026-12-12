//! Physical controllers, read through what each system offers (Trello #47): one [`PadSource`]
//! for the app's controller thread, whatever the backend.
//!
//! - Desktop (Windows, Linux): SDL3's gamepad subsystem (`sdl.rs`), with HIDAPI (Steam
//!   Controller without Steam, PS, Switch Pro). SDL already gives every pad its standard layout.
//! - Android: the system's own input events (`android.rs`, Kotlin class
//!   `it.domehub.emudome.platform.GamepadInput`): `KeyEvent` / `MotionEvent` of gamepads and
//!   joysticks, taken in the activity's window before the WebView sees them, and the device list
//!   through `InputManager.InputDeviceListener`. Kotlin only forwards raw key codes and axis
//!   values; the layout (which key is which position, which axes are the right stick and the
//!   triggers) is decided here, in pure tested code (`android_map.rs`).
//!
//! Both give the same thing: devices added / removed with their name, kind and USB ids, and per
//! poll each pad's buttons by **position** ([`PadButton`]) and six axes in SDL's ranges. What the
//! positions mean (game buttons, combos, menu steps) is the app's (`app/src-tauri/src/gamepad.rs`).

#[cfg(target_os = "android")]
pub(crate) mod android;
mod android_map;
mod motion;
pub use motion::{from_sdl, PadMotion, PadSensors};
#[cfg(not(target_os = "android"))]
mod sdl;

#[cfg(target_os = "android")]
use android as backend;
#[cfg(not(target_os = "android"))]
use sdl as backend;

/// A pad's buttons by position (SDL's standard gamepad layout): `South` is the bottom face
/// button whatever is printed on it. The triggers are axes (`PadReading::axes`), a digital
/// trigger reads as a fully pressed axis.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PadButton {
    South,
    East,
    West,
    North,
    L1,
    R1,
    /// Left stick click.
    L3,
    R3,
    /// Select / View / Share / −.
    Back,
    /// Start / Menu / Options / +.
    Start,
    /// Guide / Home / PS.
    Guide,
    Up,
    Down,
    Left,
    Right,
}

impl PadButton {
    pub const ALL: [PadButton; 15] = [
        PadButton::South,
        PadButton::East,
        PadButton::West,
        PadButton::North,
        PadButton::L1,
        PadButton::R1,
        PadButton::L3,
        PadButton::R3,
        PadButton::Back,
        PadButton::Start,
        PadButton::Guide,
        PadButton::Up,
        PadButton::Down,
        PadButton::Left,
        PadButton::Right,
    ];

    /// Its bit in [`PadReading::buttons`].
    pub fn bit(self) -> u16 {
        1 << self as u16
    }

    /// For logs and probes.
    pub fn name(self) -> &'static str {
        match self {
            PadButton::South => "south",
            PadButton::East => "east",
            PadButton::West => "west",
            PadButton::North => "north",
            PadButton::L1 => "l1",
            PadButton::R1 => "r1",
            PadButton::L3 => "l3",
            PadButton::R3 => "r3",
            PadButton::Back => "back",
            PadButton::Start => "start",
            PadButton::Guide => "guide",
            PadButton::Up => "up",
            PadButton::Down => "down",
            PadButton::Left => "left",
            PadButton::Right => "right",
        }
    }
}

/// Which maker's layout a pad has, as far as the system can tell (SDL's controller type; on
/// Android the USB vendor id, then the name).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PadKind {
    /// Xbox pads, and the Steam Controller (Xbox letters).
    Xbox,
    PlayStation,
    /// Switch Pro, Joy-Con, pads in Switch mode.
    Nintendo,
    Other,
}

/// A connected pad.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PadDevice {
    /// The backend's id while it stays connected (SDL's instance id, Android's device id).
    pub id: u32,
    /// `None` when the system knows none.
    pub name: Option<String>,
    pub kind: PadKind,
    /// The backend's own word for its type, for logs (SDL's type string, `android`).
    pub type_name: String,
    pub vendor: u16,
    pub product: u16,
    /// Battery charge left, 0..=100; `None` when wired or not told.
    pub battery: Option<u8>,
    /// The pad has a motor [`PadSource::rumble`] can drive (on Android: the device has a vibrator
    /// of its own, never the phone's).
    pub rumble: bool,
}

/// One pad read at one poll.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct PadReading {
    /// [`PadButton::bit`]s held.
    pub buttons: u16,
    /// Left x, left y, right x, right y (-32768..=32767, y positive downwards), left trigger,
    /// right trigger (0..=32767): SDL's axes, in this order.
    pub axes: [i16; 6],
}

/// What changed in the list of pads since the last poll.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum PadEvent {
    /// A pad to read from now on. `at_start`: it was already there when the source opened.
    Added { device: PadDevice, at_start: bool },
    /// The pad with this id is gone.
    Removed(u32),
    /// The pad's battery charge as the system tells it now (it may be unchanged).
    Battery { id: u32, battery: Option<u8> },
    /// A controller the system sees but has no gamepad mapping for (SDL's database does not know
    /// it): it plays nothing until the guided setup gives it one (Trello #304). Only where
    /// [`PadSource::MAPPING`].
    Unmapped(RawPad),
    /// The unmapped controller with this id is gone, or has a mapping now (it comes as
    /// [`PadEvent::Added`]).
    UnmappedGone(u32),
}

/// A controller as the system's joystick layer sees it, before any gamepad mapping.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RawPad {
    /// The backend's id while it stays connected (SDL's joystick instance id).
    pub id: u32,
    /// SDL's GUID string of the model (32 hex digits): what a mapping is keyed by.
    pub guid: String,
    /// `None` when the system knows none.
    pub name: Option<String>,
    pub vendor: u16,
    pub product: u16,
}

/// One read of a controller's raw inputs, as the joystick layer numbers them (the numbers an SDL
/// mapping string uses: `b0`, `h0.1`, `a2`).
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct RawSample {
    pub buttons: Vec<bool>,
    /// Each hat's directions held: 1 up, 2 right, 4 down, 8 left (a diagonal is two bits).
    pub hats: Vec<u8>,
    /// -32768..=32767.
    pub axes: Vec<i16>,
}

/// The controllers of this system. Open it on the thread that polls it, and keep it there (SDL
/// is used from the thread that initialised it).
pub struct PadSource {
    inner: backend::Source,
}

impl PadSource {
    /// What reads the pads here, for logs: `SDL3` or `Android input`.
    pub const BACKEND: &'static str = backend::NAME;

    /// The backend reads the pads' motion sensors ([`PadSource::sensors`]).
    pub const MOTION: bool = backend::MOTION;

    /// The backend can read a controller's raw inputs and take a gamepad mapping for it (the
    /// guided setup, Trello #304): SDL3 only. Android reads the system's own key codes, which
    /// carry the layout already.
    pub const MAPPING: bool = backend::MAPPING;

    /// Starts reading the controllers. The pads already connected come as the first
    /// [`PadEvent::Added`]s, with `at_start` set. `Err` with the system's reason when the
    /// controllers cannot be read at all.
    pub fn open() -> Result<PadSource, String> {
        backend::Source::open().map(|inner| PadSource { inner })
    }

    /// Appends to `events` what changed since the last call.
    pub fn poll(&mut self, events: &mut Vec<PadEvent>) {
        self.inner.poll(events);
    }

    /// The pad's state now; `None` for an id that is not connected.
    pub fn read(&mut self, id: u32) -> Option<PadReading> {
        self.inner.read(id)
    }

    /// Vibrates the pad: `strong` the heavy motor, `weak` the light one, each 0..=0xFFFF, for
    /// `duration_ms` (the pad stops by itself after it; both 0 stops it now, and each call
    /// replaces the last). False when the pad is not connected, has no motor or the system
    /// refuses it. On Android it goes through `GamepadInput.rumble` to the pad's own vibrators.
    pub fn rumble(&mut self, id: u32, strong: u16, weak: u16, duration_ms: u32) -> bool {
        self.inner.rumble(id, strong, weak, duration_ms)
    }

    /// The motion sensors the pad has (SDL3's gamepad sensors; none on Android).
    pub fn sensors(&mut self, id: u32) -> PadSensors {
        self.inner.sensors(id)
    }

    /// Turns the pad's gyroscope and accelerometer on or off (each only if it has it); they
    /// are off until asked, as a running sensor costs the pad's battery. Returns what is on now.
    pub fn set_sensors(&mut self, id: u32, on: PadSensors) -> PadSensors {
        self.inner.set_sensors(id, on)
    }

    /// The latest sample of the sensors that are on, in libretro's axes; `None` for a pad that
    /// is not connected or has none on. Call [`PadSource::poll`] regularly: SDL takes new
    /// samples there.
    pub fn read_motion(&mut self, id: u32) -> Option<PadMotion> {
        self.inner.read_motion(id)
    }

    /// Starts reading the raw inputs of the controller `id` (mapped or not): what it is, or `None`
    /// when it is not connected or the backend has no raw inputs ([`PadSource::MAPPING`]). Close it
    /// with [`PadSource::raw_close`].
    pub fn raw_open(&mut self, id: u32) -> Option<RawPad> {
        self.inner.raw_open(id)
    }

    /// The raw inputs of a controller opened with [`PadSource::raw_open`], as of the last
    /// [`PadSource::poll`]; `None` when it was not opened or is gone.
    pub fn raw_read(&mut self, id: u32) -> Option<RawSample> {
        self.inner.raw_read(id)
    }

    /// Stops reading the raw inputs of `id`.
    pub fn raw_close(&mut self, id: u32) {
        self.inner.raw_close(id);
    }

    /// The platform word a mapping string ends with (`platform:Windows`).
    pub fn mapping_platform(&self) -> String {
        self.inner.mapping_platform()
    }

    /// Gives the system a gamepad mapping line (`guid,name,a:b0,...`). A connected controller it
    /// matches becomes a gamepad: it comes as the next [`PadEvent::Added`] (a mapped one is
    /// remapped in place). `Err` with the system's reason when the line is refused.
    pub fn add_mapping(&mut self, line: &str) -> Result<(), String> {
        self.inner.add_mapping(line)
    }

    /// Drops every mapping given with [`PadSource::add_mapping`] and gives `lines` instead: how a
    /// mapping is deleted (the system has no call to remove one). Controllers that lose their
    /// mapping go back to unmapped.
    pub fn reset_mappings(&mut self, lines: &[String]) -> Result<(), String> {
        self.inner.reset_mappings(lines)
    }
}
