//! A pad's motion sensors (Trello #273): what the system reports and the pure conversion to
//! libretro's axes. Desktop only reads them (SDL3 gamepad sensors: DualShock 4, DualSense,
//! Switch Pro); the Android backend reports none.

/// Which motion sensors a pad has.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct PadSensors {
    pub accel: bool,
    pub gyro: bool,
}

impl PadSensors {
    pub const NONE: PadSensors = PadSensors {
        accel: false,
        gyro: false,
    };

    pub fn any(self) -> bool {
        self.accel || self.gyro
    }
}

/// One motion sample in libretro's frame: acceleration in m/s² with gravity (a pad lying flat
/// reads `(0, 0, +g)`: x to the right, y away from the player, z up) and angular velocity in
/// rad/s. A sensor the pad lacks, or that was not turned on, stays zero.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct PadMotion {
    pub accel: [f32; 3],
    pub gyro: [f32; 3],
}

/// SDL's gamepad axes (x to the right, y up, z towards the player; a pad lying flat reads
/// `(0, +g, 0)`) as libretro's (see [`PadMotion`]): `(x, y, z)` becomes `(x, -z, y)`, a
/// rotation, so it holds for the gyroscope too. Not yet checked against a real pad.
pub fn from_sdl(v: [f32; 3]) -> [f32; 3] {
    [v[0], -v[2], v[1]]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_pad_lying_flat_reads_gravity_on_z() {
        assert_eq!(from_sdl([0.0, 9.8, 0.0]), [0.0, 0.0, 9.8]);
    }

    #[test]
    fn the_player_side_is_minus_y() {
        // The pad's front tilted up reads along SDL's +z (towards the player).
        assert_eq!(from_sdl([0.0, 0.0, 1.0]), [0.0, -1.0, 0.0]);
        assert_eq!(from_sdl([1.0, 0.0, 0.0]), [1.0, 0.0, 0.0]);
    }

    #[test]
    fn the_conversion_is_a_rotation() {
        let v = [1.0_f32, 2.0, 3.0];
        let w = from_sdl(v);
        let len = |a: [f32; 3]| (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt();
        assert!((len(v) - len(w)).abs() < 1e-6);
        // Determinant +1: x cross y equals z for the images of the unit vectors.
        let (x, y, z) = (
            from_sdl([1.0, 0.0, 0.0]),
            from_sdl([0.0, 1.0, 0.0]),
            from_sdl([0.0, 0.0, 1.0]),
        );
        let cross = [
            x[1] * y[2] - x[2] * y[1],
            x[2] * y[0] - x[0] * y[2],
            x[0] * y[1] - x[1] * y[0],
        ];
        assert_eq!(cross, z);
    }

    #[test]
    fn none_has_no_sensor() {
        assert!(!PadSensors::NONE.any());
        assert!(PadSensors {
            accel: false,
            gyro: true
        }
        .any());
    }
}
