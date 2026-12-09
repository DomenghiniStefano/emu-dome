//! Sensor sources that are not a sensor (Trello #273): the right stick or the mouse read as the
//! tilt of the device, and the writes of a motion sample into [`InputState`].
//!
//! Everything here is pure. Units are libretro's: acceleration in m/s² **with gravity** (a
//! device lying flat reads `(0, 0, +g)`: x to the right, y towards the top, z out of the
//! screen), angular velocity in rad/s. A core that wants another unit (Azahar takes g) is
//! scaled by the wiring (#275), not here.

use crate::input::{InputState, Reading, Sensor, SensorSet};
use crate::ConsoleId;

/// Standard gravity, m/s².
pub const GRAVITY: f32 = 9.806_65;

/// The tilt a fully pushed stick or a mouse at the edge stands for, in degrees.
pub const MAX_TILT_DEGREES: f32 = 45.0;

/// One motion sample: the accelerometer (m/s², gravity included) and the gyroscope (rad/s).
#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct Motion {
    pub accel: [f32; 3],
    pub gyro: [f32; 3],
}

impl Motion {
    /// The device lying flat and still.
    pub const REST: Motion = Motion {
        accel: [0.0, 0.0, GRAVITY],
        gyro: [0.0; 3],
    };
}

/// The accelerometer reading of a device tilted by `x` (positive: right edge down) and `y`
/// (positive: bottom edge down, towards the player), each -1.0..=1.0 of [`MAX_TILT_DEGREES`].
/// Values outside the range are clamped; NaN reads as 0.
pub fn tilt_accel(x: f32, y: f32) -> [f32; 3] {
    let clamp = |v: f32| if v.is_nan() { 0.0 } else { v.clamp(-1.0, 1.0) };
    let max = MAX_TILT_DEGREES.to_radians();
    let (ax, ay) = (clamp(x) * max, clamp(y) * max);
    // Each axis tilts the device on its own; gravity's third part is what is left.
    let (sx, sy) = (ax.sin(), ay.sin());
    let z = (1.0 - sx * sx - sy * sy).max(0.0).sqrt();
    [-GRAVITY * sx, GRAVITY * sy, GRAVITY * z]
}

/// A stick's travel (`-0x8000..=0x7FFF`, y positive downwards as the pads give it) as the
/// motion of a device tilted the same way: pushing right lowers the right edge, pushing down
/// lowers the bottom edge. No gyroscope movement.
pub fn stick_motion(x: i16, y: i16) -> Motion {
    let unit = |v: i16| (f32::from(v) / 32767.0).clamp(-1.0, 1.0);
    Motion {
        accel: tilt_accel(unit(x), unit(y)),
        gyro: [0.0; 3],
    }
}

/// The time constant of a mouse tilt falling back to level once the mouse stops, in seconds.
pub const MOUSE_EASE_SECS: f32 = 0.4;

/// The mouse as a tilt: its movement piles up as the tilt, so a window-sized sweep goes edge to
/// edge, and it falls back to level when the mouse rests ([`MouseTilt::ease`]).
/// [`MouseTilt::recenter`] levels the device at once.
#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct MouseTilt {
    x: f32,
    y: f32,
}

impl MouseTilt {
    /// Adds a movement of `dx`, `dy` pixels (y positive downwards) in a game area `extent`
    /// pixels wide / tall (the full width of it is the whole -1..=1 range). A zero or negative
    /// extent changes nothing.
    pub fn push_delta(&mut self, dx: f32, dy: f32, extent: (f32, f32)) {
        let step = |delta: f32, size: f32| {
            if size > 0.0 && delta.is_finite() {
                delta * 2.0 / size
            } else {
                0.0
            }
        };
        self.x = (self.x + step(dx, extent.0)).clamp(-1.0, 1.0);
        self.y = (self.y + step(dy, extent.1)).clamp(-1.0, 1.0);
    }

    pub fn recenter(&mut self) {
        *self = MouseTilt::default();
    }

    /// Lets the tilt fall back towards level over `dt_secs` (exponential, [`MOUSE_EASE_SECS`]):
    /// a mouse that stops leaves the device levelling out, and a tilt too small to feel is level.
    pub fn ease(&mut self, dt_secs: f32) {
        let keep = if dt_secs.is_finite() && dt_secs > 0.0 {
            (-dt_secs / MOUSE_EASE_SECS).exp()
        } else {
            1.0
        };
        let fall = |v: f32| {
            let v = v * keep;
            if v.abs() < 0.001 {
                0.0
            } else {
                v
            }
        };
        self.x = fall(self.x);
        self.y = fall(self.y);
    }

    pub fn motion(&self) -> Motion {
        Motion {
            accel: tilt_accel(self.x, self.y),
            gyro: [0.0; 3],
        }
    }
}

/// Writes a motion sample as the six readings the core reads.
pub fn push_motion(input: &InputState, motion: &Motion) {
    const ACCEL: [Reading; 3] = [Reading::AccelX, Reading::AccelY, Reading::AccelZ];
    const GYRO: [Reading; 3] = [Reading::GyroX, Reading::GyroY, Reading::GyroZ];
    for (reading, value) in ACCEL.into_iter().zip(motion.accel) {
        input.set_reading(reading, value);
    }
    for (reading, value) in GYRO.into_iter().zip(motion.gyro) {
        input.set_reading(reading, value);
    }
}

/// The one source that feeds the motion sensors (`pad.gyro`, Trello #275): the others are ignored.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MotionSource {
    /// The gyroscope and accelerometer of a connected controller.
    Controller,
    /// The phone's own sensors. No source exists yet (Trello #274), so it is never chosen today.
    Phone,
    /// The mouse over the game as a tilt ([`MouseTilt`]).
    Mouse,
    /// The controller's right stick as a tilt ([`stick_motion`]).
    RightStick,
    /// No motion: the core is told it has no sensor.
    Off,
}

/// What this device can feed, as the shell knows it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Offers {
    /// The controller backend reads motion sensors (SDL3 on the desktop; not Android's).
    pub controller: bool,
    /// The phone's sensors are read (waits for #274).
    pub phone: bool,
}

/// The source `pad.gyro` selects on a device that offers `offers`: a choice the device cannot
/// feed is `off`, and so is a value that is not an option; the default (`controller`) is `off`
/// where the controllers have no motion. `mouse` and `right_stick` need no hardware.
pub fn choose_source(setting: &str, offers: Offers) -> MotionSource {
    match setting {
        "controller" if offers.controller => MotionSource::Controller,
        "phone" if offers.phone => MotionSource::Phone,
        "mouse" => MotionSource::Mouse,
        "right_stick" => MotionSource::RightStick,
        _ => MotionSource::Off,
    }
}

/// The sensors a core may turn on for `source`: the accelerometer and the gyroscope, none for
/// `off`.
pub fn sensors_for(source: MotionSource) -> SensorSet {
    match source {
        MotionSource::Off => SensorSet::NONE,
        MotionSource::Controller
        | MotionSource::Phone
        | MotionSource::Mouse
        | MotionSource::RightStick => SensorSet::NONE
            .with(Sensor::Accelerometer)
            .with(Sensor::Gyroscope),
    }
}

/// The core of `console` reads the acceleration in g, not libretro's m/s² (Azahar). Its
/// gyroscope unit is not checked against a real game.
pub fn reads_g(console: ConsoleId) -> bool {
    match console {
        ConsoleId::N3ds => true,
        ConsoleId::Gb | ConsoleId::Gbc | ConsoleId::Gba | ConsoleId::Nds => false,
    }
}

/// `motion` in the unit the core reads ([`reads_g`] of its console, kept by
/// [`InputState::accel_in_g`]).
pub fn in_core_units(accel_in_g: bool, motion: &Motion) -> Motion {
    if accel_in_g {
        Motion {
            accel: motion.accel.map(|a| a / GRAVITY),
            gyro: motion.gyro,
        }
    } else {
        *motion
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const DESKTOP: Offers = Offers {
        controller: true,
        phone: false,
    };

    #[test]
    fn each_choice_selects_its_source() {
        assert_eq!(
            choose_source("controller", DESKTOP),
            MotionSource::Controller
        );
        assert_eq!(choose_source("mouse", DESKTOP), MotionSource::Mouse);
        assert_eq!(
            choose_source("right_stick", DESKTOP),
            MotionSource::RightStick
        );
        assert_eq!(choose_source("off", DESKTOP), MotionSource::Off);
        let all = Offers {
            controller: true,
            phone: true,
        };
        assert_eq!(choose_source("phone", all), MotionSource::Phone);
    }

    #[test]
    fn a_source_the_device_lacks_is_off() {
        // The default on a device whose controllers have no motion (Android's pads).
        assert_eq!(
            choose_source("controller", Offers::default()),
            MotionSource::Off
        );
        // `phone` has no source yet (#274).
        assert_eq!(choose_source("phone", DESKTOP), MotionSource::Off);
        // Not an option at all.
        assert_eq!(choose_source("tilt", DESKTOP), MotionSource::Off);
        assert_eq!(choose_source("", DESKTOP), MotionSource::Off);
        // Mouse and stick need no hardware.
        assert_eq!(
            choose_source("right_stick", Offers::default()),
            MotionSource::RightStick
        );
    }

    #[test]
    fn off_offers_the_core_no_sensor() {
        assert_eq!(sensors_for(MotionSource::Off), SensorSet::NONE);
        let on = sensors_for(MotionSource::Mouse);
        assert!(on.contains(Sensor::Accelerometer) && on.contains(Sensor::Gyroscope));
        assert!(!on.contains(Sensor::Illuminance));
    }

    #[test]
    fn azahar_reads_the_acceleration_in_g() {
        for console in ConsoleId::ALL {
            assert_eq!(reads_g(console), console == ConsoleId::N3ds, "{console:?}");
        }
        let flat = in_core_units(true, &Motion::REST);
        assert!(close(flat.accel[2], 1.0) && close(flat.accel[0], 0.0));
        let m = Motion {
            accel: [1.0, 2.0, 3.0],
            gyro: [4.0, 5.0, 6.0],
        };
        assert_eq!(in_core_units(false, &m), m);
        assert_eq!(in_core_units(true, &m).gyro, m.gyro);
    }

    fn close(a: f32, b: f32) -> bool {
        (a - b).abs() < 1e-3
    }

    #[test]
    fn centred_is_flat() {
        assert_eq!(tilt_accel(0.0, 0.0), [0.0, 0.0, GRAVITY]);
        assert_eq!(stick_motion(0, 0), Motion::REST);
    }

    #[test]
    fn stick_right_lowers_the_right_edge() {
        let m = stick_motion(i16::MAX, 0);
        let s = MAX_TILT_DEGREES.to_radians().sin();
        assert!(close(m.accel[0], -GRAVITY * s));
        assert!(close(m.accel[1], 0.0));
        assert!(m.accel[2] > 0.0);
    }

    #[test]
    fn stick_down_lowers_the_bottom_edge() {
        let m = stick_motion(0, i16::MAX);
        assert!(m.accel[1] > 0.0 && close(m.accel[0], 0.0));
        let up = stick_motion(0, i16::MIN);
        assert!(up.accel[1] < 0.0);
    }

    #[test]
    fn gravity_keeps_its_length_on_one_axis() {
        for v in [i16::MIN, -12000, 0, 9000, i16::MAX] {
            let a = stick_motion(v, 0).accel;
            let len = (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt();
            assert!(close(len, GRAVITY), "{v}: {len}");
        }
    }

    #[test]
    fn diagonal_never_exceeds_gravity() {
        let a = stick_motion(i16::MAX, i16::MAX).accel;
        let len = (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt();
        assert!(len <= GRAVITY * 1.001 && a[2] >= 0.0);
    }

    #[test]
    fn out_of_range_and_nan_are_tamed() {
        assert_eq!(tilt_accel(5.0, 0.0), tilt_accel(1.0, 0.0));
        assert_eq!(tilt_accel(f32::NAN, f32::NAN), [0.0, 0.0, GRAVITY]);
    }

    #[test]
    fn mouse_piles_up_and_clamps() {
        let mut m = MouseTilt::default();
        m.push_delta(100.0, 0.0, (400.0, 300.0));
        assert!(close(m.x, 0.5));
        m.push_delta(1000.0, -50.0, (400.0, 300.0));
        assert!(close(m.x, 1.0));
        assert!(close(m.y, -1.0 / 3.0));
        assert!(m.motion().accel[0] < 0.0);
        m.recenter();
        assert_eq!(m.motion(), Motion::REST);
    }

    #[test]
    fn mouse_tilt_eases_back_to_level() {
        let mut m = MouseTilt::default();
        m.push_delta(200.0, -100.0, (400.0, 300.0));
        let before = m.x;
        m.ease(MOUSE_EASE_SECS);
        assert!(close(m.x, before * (-1.0f32).exp()));
        assert!(m.x > 0.0);
        m.ease(0.0);
        m.ease(f32::NAN);
        assert!(close(m.x, before * (-1.0f32).exp()));
        m.ease(20.0);
        assert_eq!(m, MouseTilt::default());
    }

    #[test]
    fn mouse_ignores_a_bad_extent_or_delta() {
        let mut m = MouseTilt::default();
        m.push_delta(10.0, 10.0, (0.0, -3.0));
        m.push_delta(f32::NAN, f32::INFINITY, (100.0, 100.0));
        assert_eq!(m, MouseTilt::default());
    }

    #[test]
    fn push_writes_the_six_readings() {
        let input = InputState::default();
        let motion = Motion {
            accel: [1.0, 2.0, 3.0],
            gyro: [4.0, 5.0, 6.0],
        };
        push_motion(&input, &motion);
        let s = input.snapshot().sensors;
        assert_eq!(&s[..6], &[1.0, 2.0, 3.0, 4.0, 5.0, 6.0]);
        assert_eq!(s[Reading::Light as usize], 0.0);
    }
}
