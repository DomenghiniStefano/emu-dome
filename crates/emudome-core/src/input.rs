//! RetroPad button state, written by keyboard, controllers and touch,
//! read by the core. One bitmask per source, merged on read.
//! Also the touch-screen pointer (NDS, 3DS), read as `RETRO_DEVICE_POINTER`, and the two analog
//! sticks (3DS Circle Pad and C-stick, read as `RETRO_DEVICE_ANALOG`), and the motion and light
//! sensors (`GET_SENSOR_INTERFACE`: mGBA's tilt, gyro and solar cartridges, the 3DS's
//! accelerometer and gyroscope).
//!
//! The core never reads these atomics directly: the session takes a [`Snapshot`] before each
//! frame and at the core's `input_poll`, so every `input_state` of one poll sees the same input.

use std::sync::atomic::{
    AtomicBool, AtomicI32, AtomicU16, AtomicU32, AtomicU64, AtomicU8, Ordering,
};

use crate::console::ConsoleId;
use crate::screens::{Press, Reach};

/// RetroPad buttons, each with the bit of its libretro id.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Button {
    B = 0,
    Y = 1,
    Select = 2,
    Start = 3,
    Up = 4,
    Down = 5,
    Left = 6,
    Right = 7,
    A = 8,
    X = 9,
    L = 10,
    R = 11,
    /// Left trigger (RetroPad L2).
    L2 = 12,
    /// Right trigger (RetroPad R2).
    R2 = 13,
    /// Left stick click (RetroPad L3): EmuDome's combo modifier, never sent to the core.
    L3 = 14,
    /// Right stick click (RetroPad R3).
    R3 = 15,
}

impl Button {
    /// Every button, in libretro id order.
    pub const ALL: [Button; 16] = [
        Button::B,
        Button::Y,
        Button::Select,
        Button::Start,
        Button::Up,
        Button::Down,
        Button::Left,
        Button::Right,
        Button::A,
        Button::X,
        Button::L,
        Button::R,
        Button::L2,
        Button::R2,
        Button::L3,
        Button::R3,
    ];

    pub fn bit(self) -> u16 {
        1 << (self as u16)
    }

    /// The stable id (same as the serde name): settings values and the interface use it.
    pub fn id(self) -> &'static str {
        match self {
            Button::B => "b",
            Button::Y => "y",
            Button::Select => "select",
            Button::Start => "start",
            Button::Up => "up",
            Button::Down => "down",
            Button::Left => "left",
            Button::Right => "right",
            Button::A => "a",
            Button::X => "x",
            Button::L => "l",
            Button::R => "r",
            Button::L2 => "l2",
            Button::R2 => "r2",
            Button::L3 => "l3",
            Button::R3 => "r3",
        }
    }

    pub fn from_id(id: &str) -> Option<Button> {
        Button::ALL.into_iter().find(|b| b.id() == id)
    }
}

/// Where a pressed button comes from.
#[derive(Debug, Clone, Copy)]
pub enum Source {
    Keyboard = 0,
    Gamepad = 1,
    Touch = 2,
    /// The shell itself: a core's own chord pressed for a moment (the lid,
    /// `core_profile::Lid::Chord`).
    Shell = 3,
}

#[derive(Default)]
pub struct InputState {
    sources: [AtomicU16; 4],
    /// The touch-screen pointer in `RETRO_DEVICE_POINTER` values
    /// ([`crate::screens::pointer_value`]): x in bits 0-15, y in 16-31, pressed in bit 32.
    /// One pointer whatever moves it (mouse, finger): the last writer wins.
    pointer: AtomicU64,
    /// A press of the pointer began since the last [`Self::frame_snapshot`]: a touch let go before
    /// the core's next frame still reads as pressed in that frame (at the position it was), so
    /// the shortest tap reaches the game. Set when the pointer goes down, cleared by the frame's
    /// snapshot.
    touched: AtomicBool,
    /// The press under way of the mouse or finger reported by the shell ([`Self::report_pointer`]):
    /// a press that started on the touch screen stays the stylus, held at the edge, until let go.
    /// Read and written only by the shell's pointer reports, never by the core.
    press: parking_lot::Mutex<Press>,
    /// Both sticks, `-0x8000..=0x7FFF` each: left x, left y, right x, right y in bits 0-15,
    /// 16-31, 32-47, 48-63. Written by the controllers only.
    sticks: AtomicU64,
    /// The touch controls' sticks drawn on screen, by [`Stick`] (the 3DS Circle Pad left, its
    /// C-stick right): x in bits 0-15, y in 16-31. One atomic each, so the two never overwrite
    /// each other. Centred (0) leaves the controllers' stick alone; moved, it is the stick the
    /// core reads.
    touch_sticks: [AtomicU32; 2],
    /// The sensor readings as `f32` bits, indexed by libretro's sensor value id ([`Reading`]).
    sensors: [AtomicU32; READINGS],
    /// The sensors the shell can feed ([`SensorSet`] bits): a core's request to turn one on is
    /// accepted only then, so without a source the core keeps its own fallback.
    sensors_available: AtomicU8,
    /// The sensors the core turned on and has not turned off ([`SensorSet`] bits).
    sensors_enabled: AtomicU8,
    /// The right stick can be the stylus in the game's console ([`crate::stick_pointer::available`]).
    stick_pointer: AtomicBool,
    /// The game's core reads the acceleration in g ([`crate::tilt::reads_g`]); set with the console.
    accel_in_g: AtomicBool,
    /// The buttons the game's console has no use for ([`crate::bindings::unused_buttons`]), kept
    /// out of the keyboard's, the controllers' and the touch controls' masks; 0 until
    /// [`Self::set_console`]: nothing blocked.
    unused: AtomicU16,
    /// The bit of the button the game's core opens its microphone with
    /// ([`crate::core_profile::CoreProfile::mic_button`]), 0 when it has none; set with the console.
    mic_button: AtomicU16,
    /// The game's console has a left analog stick ([`crate::bindings::has_left_analog`]).
    left_analog: AtomicBool,
    /// The interface has the input (quick menu open, shortcut button held): the touch sticks read
    /// centred, as the controllers' do ([`Self::set_interface_has_input`]).
    interface_has_input: AtomicBool,
    /// The mouse's movement over the game since the motion poll last took it, in whole pixels
    /// (x, y; y downwards): the `pad.gyro` = mouse source ([`crate::tilt::MouseTilt`]). Written by
    /// the shell's command, taken by the pad poll.
    mouse_move: [AtomicI32; 2],
    /// The game area the movement is measured in, whole pixels: width in bits 0-31, height in 32-63.
    mouse_extent: AtomicU64,
}

/// One analog stick of the RetroPad.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Stick {
    /// The 3DS Circle Pad.
    Left = 0,
    /// The 3DS C-stick.
    Right = 1,
}

/// How many sensor values a core can read (libretro's ids 0 to 6).
pub const READINGS: usize = 7;

/// One sensor value, numbered as libretro's ids (`RETRO_SENSOR_ACCELEROMETER_X`…): acceleration in
/// m/s², angular velocity in rad/s, illuminance in lux.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Reading {
    AccelX = 0,
    AccelY = 1,
    AccelZ = 2,
    GyroX = 3,
    GyroY = 4,
    GyroZ = 5,
    Light = 6,
}

/// One device sensor a core turns on or off (`set_sensor_state`), in libretro's action order.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Sensor {
    Accelerometer = 0,
    Gyroscope = 1,
    Illuminance = 2,
}

impl Sensor {
    /// libretro's `retro_sensor_action`: (the sensor, true to turn it on); `None` for an unknown one.
    pub fn of_action(action: u32) -> Option<(Sensor, bool)> {
        let sensor = match action / 2 {
            0 => Sensor::Accelerometer,
            1 => Sensor::Gyroscope,
            2 => Sensor::Illuminance,
            _ => return None,
        };
        Some((sensor, action.is_multiple_of(2)))
    }
}

/// A set of [`Sensor`]s.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct SensorSet(u8);

impl SensorSet {
    pub const NONE: SensorSet = SensorSet(0);

    pub fn with(self, sensor: Sensor) -> SensorSet {
        SensorSet(self.0 | 1 << sensor as u8)
    }

    pub fn contains(self, sensor: Sensor) -> bool {
        self.0 & 1 << sensor as u8 != 0
    }
}

/// The analog sticks as the core reads them (`RETRO_DEVICE_ANALOG`; y grows downwards).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Sticks {
    pub left: (i16, i16),
    pub right: (i16, i16),
}

/// Everything the core can read, frozen at one moment.
#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct Snapshot {
    pub mask: u16,
    pub pointer: Pointer,
    pub sticks: Sticks,
    /// The sensor values, indexed by libretro's id ([`Reading`]).
    pub sensors: [f32; READINGS],
}

/// Where the touch-screen pointer is, as the core reads it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Pointer {
    pub x: i16,
    pub y: i16,
    pub pressed: bool,
}

const POINTER_PRESSED: u64 = 1 << 32;

impl InputState {
    pub fn set(&self, source: Source, button: Button, pressed: bool) {
        let slot = &self.sources[source as usize];
        if pressed {
            slot.fetch_or(button.bit(), Ordering::Relaxed);
        } else {
            slot.fetch_and(!button.bit(), Ordering::Relaxed);
        }
    }

    /// Lets go of every button of `source`: the keyboard when the quick menu opens or the window
    /// loses the focus, so a key released elsewhere is never held in the game.
    pub fn release(&self, source: Source) {
        self.set_mask(source, 0);
    }

    /// Replaces a source's whole mask at once (handy for controllers).
    pub fn set_mask(&self, source: Source, mask: u16) {
        self.sources[source as usize].store(mask, Ordering::Relaxed);
    }

    /// The buttons the core reads: every source's, the ones the console has no use for removed
    /// ([`Self::set_console`]), then the shell's own presses, which are the core's chords (the
    /// lid) and pass as they are.
    pub fn mask(&self) -> u16 {
        let held = |source: Source| self.sources[source as usize].load(Ordering::Relaxed);
        let users = held(Source::Keyboard) | held(Source::Gamepad) | held(Source::Touch);
        (users & !self.unused.load(Ordering::Relaxed)) | held(Source::Shell)
    }

    /// The console of the game the session runs, set once before the core reads anything: the
    /// buttons it has no use for stop reaching the core, and the left stick's role is known.
    pub fn set_console(&self, console: ConsoleId) {
        self.unused
            .store(crate::bindings::unused_buttons(console), Ordering::Relaxed);
        let mic = crate::core_profile::CoreId::for_console(console)
            .profile()
            .mic_button
            .map_or(0, Button::bit);
        self.mic_button.store(mic, Ordering::Relaxed);
        self.left_analog
            .store(crate::bindings::has_left_analog(console), Ordering::Relaxed);
        self.accel_in_g
            .store(crate::tilt::reads_g(console), Ordering::Relaxed);
        self.stick_pointer
            .store(crate::stick_pointer::available(console), Ordering::Relaxed);
    }

    /// The «Microfono» action held (`true`) or let go (#419): the core's microphone button
    /// ([`crate::core_profile::CoreProfile::mic_button`]) pressed or released on the shell's own
    /// source, which no console filter removes. False, and nothing pressed, when the core has none.
    pub fn set_microphone(&self, held: bool) -> bool {
        let bit = self.mic_button.load(Ordering::Relaxed);
        if bit == 0 {
            return false;
        }
        let slot = &self.sources[Source::Shell as usize];
        if held {
            slot.fetch_or(bit, Ordering::Relaxed);
        } else {
            slot.fetch_and(!bit, Ordering::Relaxed);
        }
        true
    }

    /// The right stick can be the stylus in this game (`pad.pointer` = `right_stick`): the DS.
    pub fn stick_pointer_available(&self) -> bool {
        self.stick_pointer.load(Ordering::Relaxed)
    }

    /// The core reads the acceleration in g, not m/s² ([`crate::tilt::in_core_units`]).
    pub fn accel_in_g(&self) -> bool {
        self.accel_in_g.load(Ordering::Relaxed)
    }

    /// The game's console reads a left analog stick: the controller thread then keeps that stick
    /// out of the d-pad while the game has the input ([`crate::bindings::left_stick_is_dpad`]).
    pub fn left_stick_is_analog(&self) -> bool {
        self.left_analog.load(Ordering::Relaxed)
    }

    /// The interface has the input (the quick menu is open, or the shortcut button is held): the
    /// touch sticks read centred until it gives it back, wherever the finger is.
    pub fn set_interface_has_input(&self, has: bool) {
        self.interface_has_input.store(has, Ordering::Relaxed);
    }

    /// Touches the screen at `at` (pointer values), or lets go with `None`: the last position
    /// stays, as a finger lifted where it was.
    pub fn set_pointer(&self, at: Option<(i16, i16)>) {
        let packed = match at {
            Some((x, y)) => u64::from(x as u16) | (u64::from(y as u16) << 16) | POINTER_PRESSED,
            None => self.pointer.load(Ordering::Relaxed) & !POINTER_PRESSED,
        };
        let before = self.pointer.swap(packed, Ordering::Relaxed);
        if packed & POINTER_PRESSED != 0 && before & POINTER_PRESSED == 0 {
            self.touched.store(true, Ordering::Release);
        }
    }

    /// One report of the shell's mouse or finger over the game, `pressed` or let go, `at` its
    /// pointer value reaching as asked ([`crate::screens::pointer_at`]): the stylus follows
    /// [`Press::report`], so a drag that started on the touch screen and leaves it stays pressed
    /// at the screen's edge, as the console's frame holds the stylus there.
    pub fn report_pointer(&self, pressed: bool, at: impl FnOnce(Reach) -> Option<(i16, i16)>) {
        let mut press = self.press.lock();
        let (next, stylus) = press.report(pressed, at);
        *press = next;
        self.set_pointer(stylus);
    }

    pub fn pointer(&self) -> Pointer {
        let p = self.pointer.load(Ordering::Relaxed);
        Pointer {
            x: p as u16 as i16,
            y: (p >> 16) as u16 as i16,
            pressed: p & POINTER_PRESSED != 0,
        }
    }

    /// Both sticks at once (centred: `Sticks::default()`).
    pub fn set_sticks(&self, sticks: Sticks) {
        let part = |v: i16, shift: u32| u64::from(v as u16) << shift;
        let packed = part(sticks.left.0, 0)
            | part(sticks.left.1, 16)
            | part(sticks.right.0, 32)
            | part(sticks.right.1, 48);
        self.sticks.store(packed, Ordering::Relaxed);
    }

    pub fn sticks(&self) -> Sticks {
        let p = self.sticks.load(Ordering::Relaxed);
        let part = |shift: u32| (p >> shift) as u16 as i16;
        Sticks {
            left: (part(0), part(16)),
            right: (part(32), part(48)),
        }
    }

    /// The touch controls' `stick` at (x, y) (`-0x8000..=0x7FFF`, y downwards), centred with
    /// `(0, 0)` when the finger lets go.
    pub fn set_touch_stick(&self, stick: Stick, x: i16, y: i16) {
        let packed = u32::from(x as u16) | (u32::from(y as u16) << 16);
        self.touch_sticks[stick as usize].store(packed, Ordering::Relaxed);
    }

    fn touch_stick(&self, stick: Stick) -> (i16, i16) {
        let p = self.touch_sticks[stick as usize].load(Ordering::Relaxed);
        (p as u16 as i16, (p >> 16) as u16 as i16)
    }

    /// Adds the mouse's movement of `dx`, `dy` pixels in a game area of `extent` pixels. Lock-free,
    /// so any thread may call it; values that are not finite count as nothing, and the sums
    /// saturate.
    pub fn add_mouse_move(&self, dx: f32, dy: f32, extent: (f32, f32)) {
        let whole = |v: f32| if v.is_finite() { v.round() as i32 } else { 0 };
        for (acc, d) in self.mouse_move.iter().zip([whole(dx), whole(dy)]) {
            acc.update(Ordering::Relaxed, Ordering::Relaxed, |v| {
                v.saturating_add(d)
            });
        }
        let size = |v: f32| {
            if v.is_finite() && v > 0.0 {
                v as u32
            } else {
                0
            }
        };
        let packed = u64::from(size(extent.0)) | (u64::from(size(extent.1)) << 32);
        self.mouse_extent.store(packed, Ordering::Relaxed);
    }

    /// The movement added since the last call and the area it was measured in, the sums back to 0.
    pub fn take_mouse_move(&self) -> ((f32, f32), (f32, f32)) {
        let dx = self.mouse_move[0].swap(0, Ordering::Relaxed) as f32;
        let dy = self.mouse_move[1].swap(0, Ordering::Relaxed) as f32;
        let e = self.mouse_extent.load(Ordering::Relaxed);
        ((dx, dy), (e as u32 as f32, (e >> 32) as u32 as f32))
    }

    /// A sensor's latest value, kept until the next one.
    pub fn set_reading(&self, reading: Reading, value: f32) {
        self.sensors[reading as usize].store(value.to_bits(), Ordering::Relaxed);
    }

    /// The sensors the shell can feed; set before the core asks (cores ask once, while loading
    /// or at their first frame, and do not ask again after a refusal).
    pub fn set_sensors_available(&self, sensors: SensorSet) {
        self.sensors_available.store(sensors.0, Ordering::Relaxed);
    }

    /// The sensors the core turned on: the shell starts their sources, and stops the others.
    pub fn sensors_enabled(&self) -> SensorSet {
        SensorSet(self.sensors_enabled.load(Ordering::Relaxed))
    }

    /// The core's `set_sensor_state` for `sensor`: turning it on is accepted only for an available
    /// one; turning it off always is. True when accepted.
    pub fn switch_sensor(&self, sensor: Sensor, on: bool) -> bool {
        let bit = SensorSet::NONE.with(sensor).0;
        if !on {
            self.sensors_enabled.fetch_and(!bit, Ordering::Relaxed);
            return true;
        }
        if self.sensors_available.load(Ordering::Relaxed) & bit == 0 {
            return false;
        }
        self.sensors_enabled.fetch_or(bit, Ordering::Relaxed);
        true
    }

    /// What the core reads for the frame about to run: the [`Self::snapshot`], with the pointer
    /// pressed also when it went down and up again since the previous frame's (the touch is held
    /// for this one frame, at its last position; the next reads it let go).
    pub fn frame_snapshot(&self) -> Snapshot {
        let mut snapshot = self.snapshot();
        if self.touched.swap(false, Ordering::AcqRel) {
            snapshot.pointer.pressed = true;
        }
        snapshot
    }

    /// What the core reads until the next snapshot. Each touch stick, while moved, is its stick
    /// (a controller's otherwise), unless the interface has the input: then it reads centred.
    pub fn snapshot(&self) -> Snapshot {
        let mut sticks = self.sticks();
        if !self.interface_has_input.load(Ordering::Relaxed) {
            for (stick, value) in [
                (Stick::Left, &mut sticks.left),
                (Stick::Right, &mut sticks.right),
            ] {
                let touch = self.touch_stick(stick);
                if touch != (0, 0) {
                    *value = touch;
                }
            }
        }
        Snapshot {
            mask: self.mask(),
            pointer: self.pointer(),
            sticks,
            sensors: std::array::from_fn(|i| {
                f32::from_bits(self.sensors[i].load(Ordering::Relaxed))
            }),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{
        Button, InputState, Pointer, Reading, Sensor, SensorSet, Snapshot, Source, Stick, Sticks,
    };

    #[test]
    fn sticks_keep_both_axes_and_their_signs() {
        let input = InputState::default();
        assert_eq!(input.sticks(), Sticks::default());
        let s = Sticks {
            left: (-32768, 32767),
            right: (-1, 12345),
        };
        input.set_sticks(s);
        assert_eq!(input.sticks(), s);
        input.set(Source::Gamepad, Button::A, true);
        let snap = input.snapshot();
        assert_eq!(
            snap,
            Snapshot {
                mask: Button::A.bit(),
                pointer: Pointer::default(),
                sticks: s,
                sensors: [0.0; super::READINGS],
            }
        );
        // A snapshot does not move with later input.
        input.set_sticks(Sticks::default());
        assert_eq!(snap.sticks, s);
    }

    #[test]
    fn sensor_readings_are_frozen_in_the_snapshot() {
        let input = InputState::default();
        assert_eq!(input.snapshot().sensors, [0.0; super::READINGS]);
        input.set_reading(Reading::AccelX, -9.81);
        input.set_reading(Reading::GyroZ, 1.5);
        input.set_reading(Reading::Light, 400.0);
        let snap = input.snapshot();
        assert_eq!(snap.sensors, [-9.81, 0.0, 0.0, 0.0, 0.0, 1.5, 400.0]);
        input.set_reading(Reading::AccelX, 0.0);
        assert_eq!(snap.sensors[Reading::AccelX as usize], -9.81);
    }

    #[test]
    fn a_core_turns_on_only_the_sensors_the_shell_can_feed() {
        let input = InputState::default();
        assert!(!input.switch_sensor(Sensor::Accelerometer, true));
        assert_eq!(input.sensors_enabled(), SensorSet::NONE);
        input.set_sensors_available(
            SensorSet::NONE
                .with(Sensor::Accelerometer)
                .with(Sensor::Gyroscope),
        );
        assert!(input.switch_sensor(Sensor::Accelerometer, true));
        assert!(input.switch_sensor(Sensor::Gyroscope, true));
        assert!(!input.switch_sensor(Sensor::Illuminance, true));
        let on = input.sensors_enabled();
        assert!(on.contains(Sensor::Accelerometer) && on.contains(Sensor::Gyroscope));
        assert!(!on.contains(Sensor::Illuminance));
        // Turning off always succeeds, an unavailable sensor included.
        assert!(input.switch_sensor(Sensor::Accelerometer, false));
        assert!(input.switch_sensor(Sensor::Illuminance, false));
        assert_eq!(
            input.sensors_enabled(),
            SensorSet::NONE.with(Sensor::Gyroscope)
        );
    }

    #[test]
    fn sensor_actions_follow_libretros_order() {
        assert_eq!(Sensor::of_action(0), Some((Sensor::Accelerometer, true)));
        assert_eq!(Sensor::of_action(3), Some((Sensor::Gyroscope, false)));
        assert_eq!(Sensor::of_action(4), Some((Sensor::Illuminance, true)));
        assert_eq!(Sensor::of_action(6), None);
        assert_eq!(Sensor::of_action(u32::MAX), None);
    }

    #[test]
    fn the_touch_stick_is_the_left_stick_while_moved() {
        let input = InputState::default();
        let pad = Sticks {
            left: (1000, -2000),
            right: (5, 6),
        };
        input.set_sticks(pad);
        input.set_touch_stick(Stick::Left, -32768, 32767);
        assert_eq!(
            input.snapshot().sticks,
            Sticks {
                left: (-32768, 32767),
                right: (5, 6)
            }
        );
        // The controllers' own state is untouched; centred, the controller's stick is back.
        assert_eq!(input.sticks(), pad);
        input.set_touch_stick(Stick::Left, 0, 0);
        assert_eq!(input.snapshot().sticks, pad);
    }

    #[test]
    fn the_touch_c_stick_is_the_right_stick_while_moved_beside_the_circle_pad() {
        let input = InputState::default();
        let pad = Sticks {
            left: (1000, -2000),
            right: (5, 6),
        };
        input.set_sticks(pad);
        input.set_touch_stick(Stick::Right, 32767, -32768);
        assert_eq!(
            input.snapshot().sticks,
            Sticks {
                left: (1000, -2000),
                right: (32767, -32768)
            }
        );
        // Both at once, each its own; centring one leaves the other moved.
        input.set_touch_stick(Stick::Left, -100, 200);
        assert_eq!(
            input.snapshot().sticks,
            Sticks {
                left: (-100, 200),
                right: (32767, -32768)
            }
        );
        input.set_touch_stick(Stick::Right, 0, 0);
        assert_eq!(
            input.snapshot().sticks,
            Sticks {
                left: (-100, 200),
                right: (5, 6)
            }
        );
        input.set_touch_stick(Stick::Left, 0, 0);
        assert_eq!(input.snapshot().sticks, pad);
    }

    #[test]
    fn mouse_movement_sums_until_taken() {
        let input = InputState::default();
        input.add_mouse_move(10.0, -4.0, (640.0, 480.0));
        input.add_mouse_move(5.4, f32::NAN, (640.0, 480.0));
        assert_eq!(input.take_mouse_move(), ((15.0, -4.0), (640.0, 480.0)));
        assert_eq!(input.take_mouse_move().0, (0.0, 0.0));
    }

    #[test]
    fn a_touch_stick_held_while_the_interface_has_the_input_reads_centred() {
        let input = InputState::default();
        let pad = Sticks {
            left: (1000, -2000),
            right: (5, 6),
        };
        input.set_sticks(pad);
        input.set_touch_stick(Stick::Left, -32768, 32767);
        input.set_touch_stick(Stick::Right, 32767, -32768);
        // The quick menu opens (or the shortcut button goes down) under the finger.
        input.set_interface_has_input(true);
        assert_eq!(input.snapshot().sticks, pad, "the finger is still down");
        // The finger's value is kept: the game gets it back when the interface lets go.
        input.set_interface_has_input(false);
        assert_eq!(
            input.snapshot().sticks,
            Sticks {
                left: (-32768, 32767),
                right: (32767, -32768)
            }
        );
    }

    #[test]
    fn the_microphone_presses_the_ds_cores_l3_and_nothing_on_the_other_consoles() {
        use crate::ConsoleId;
        let ds = InputState::default();
        ds.set_console(ConsoleId::Nds);
        // L3 from a user source never reaches melonDS DS...
        ds.set(Source::Keyboard, Button::L3, true);
        ds.set(Source::Gamepad, Button::L3, true);
        assert_eq!(ds.mask(), 0);
        // ...the «Microfono» action does, and lets go of it again.
        assert!(ds.set_microphone(true));
        assert_eq!(ds.mask(), Button::L3.bit());
        assert!(ds.set_microphone(false));
        assert_eq!(ds.mask(), 0);
        // The lid chord on the same source is left alone.
        ds.set(Source::Shell, Button::L2, true);
        ds.set_microphone(true);
        ds.set_microphone(false);
        assert_eq!(ds.mask(), Button::L2.bit());
        // Azahar's L3 is the 3DS Home button, and the Game Boy consoles have no microphone.
        for console in [
            ConsoleId::N3ds,
            ConsoleId::Gba,
            ConsoleId::Gbc,
            ConsoleId::Gb,
        ] {
            let other = InputState::default();
            other.set_console(console);
            assert!(!other.set_microphone(true), "{console:?}");
            assert_eq!(other.mask(), 0, "{console:?}");
        }
    }

    #[test]
    fn releasing_a_source_lets_go_of_its_buttons_only() {
        let input = InputState::default();
        input.set(Source::Keyboard, Button::Right, true);
        input.set(Source::Keyboard, Button::A, true);
        input.set(Source::Gamepad, Button::B, true);
        input.release(Source::Keyboard);
        assert_eq!(input.mask(), Button::B.bit());
        input.release(Source::Gamepad);
        assert_eq!(input.mask(), 0);
    }

    #[test]
    fn a_drag_off_the_touch_screen_stays_pressed_at_its_edge() {
        use crate::screens::Reach;
        let input = InputState::default();
        let pressed = |x, y| Pointer {
            x,
            y,
            pressed: true,
        };
        input.report_pointer(true, |_| Some((100, 200)));
        assert_eq!(input.pointer(), pressed(100, 200));
        // Off the screen: the edge's value, still pressed.
        input.report_pointer(true, |reach| (reach == Reach::Edge).then_some((32767, 200)));
        assert_eq!(input.pointer(), pressed(32767, 200));
        input.report_pointer(false, |_| Some((0, 0)));
        assert!(!input.pointer().pressed);
        // A new press off the screen is no touch, even once on it.
        input.report_pointer(true, |reach| (reach == Reach::Edge).then_some((1, 1)));
        input.report_pointer(true, |_| Some((5, 5)));
        assert!(!input.pointer().pressed);
    }

    #[test]
    fn the_pointer_keeps_its_place_when_released() {
        let input = InputState::default();
        assert_eq!(input.pointer(), Pointer::default());
        input.set_pointer(Some((-32639, 12345)));
        assert_eq!(
            input.pointer(),
            Pointer {
                x: -32639,
                y: 12345,
                pressed: true
            }
        );
        input.set_pointer(None);
        assert_eq!(
            input.pointer(),
            Pointer {
                x: -32639,
                y: 12345,
                pressed: false
            }
        );
    }

    #[test]
    fn a_tap_inside_one_frame_is_pressed_for_that_frame_and_let_go_in_the_next() {
        let input = InputState::default();
        input.frame_snapshot();
        // Down and up before the core's next frame.
        input.report_pointer(true, |_| Some((100, 200)));
        input.report_pointer(false, |_| None);
        assert!(!input.pointer().pressed);
        let first = input.frame_snapshot().pointer;
        assert_eq!(
            first,
            Pointer {
                x: 100,
                y: 200,
                pressed: true
            }
        );
        let next = input.frame_snapshot().pointer;
        assert_eq!((next.x, next.y, next.pressed), (100, 200, false));
        // The live view never carries the latch.
        input.report_pointer(true, |_| Some((1, 2)));
        input.report_pointer(false, |_| None);
        assert!(!input.snapshot().pointer.pressed);
    }

    #[test]
    fn a_held_touch_reads_pressed_and_follows_the_drag_frame_after_frame() {
        let input = InputState::default();
        input.report_pointer(true, |_| Some((10, 20)));
        assert_eq!(input.frame_snapshot().pointer.x, 10);
        input.report_pointer(true, |_| Some((30, 40)));
        input.report_pointer(true, |_| Some((50, 60)));
        let moved = input.frame_snapshot().pointer;
        assert_eq!((moved.x, moved.y, moved.pressed), (50, 60, true));
        let held = input.frame_snapshot().pointer;
        assert!(held.pressed);
        input.report_pointer(false, |_| None);
        assert!(!input.frame_snapshot().pointer.pressed);
    }

    #[test]
    fn a_press_off_the_touch_screen_latches_nothing() {
        use crate::screens::Reach;
        let input = InputState::default();
        input.report_pointer(true, |reach| (reach == Reach::Edge).then_some((1, 1)));
        input.report_pointer(false, |_| None);
        assert!(!input.frame_snapshot().pointer.pressed);
    }
}
