//! The right stick as the stylus (`pad.pointer` = `right_stick`, Trello #286): a cursor that
//! moves over the touch screen at a speed proportional to the stick's deflection, and touches
//! while the stick's own click is held.
//!
//! Pure: the controller thread (`app/src-tauri/src/stick_pointer.rs`) feeds it the stick and the
//! time, and sends the result to the core through the path the mouse and a finger use
//! ([`crate::screens::pointer_at`], composed as the screens are, swapped or turned or not). The
//! cursor lives in fractions of the touch screen's drawn rectangle, so a window that grows, a
//! layout that changes or a screen that is turned never leave it off the screen, and the stick's
//! right is always the picture's right.
//!
//! Only the DS has the right stick free: on the 3DS it is the C-stick, which the games read
//! ([`available`]).

use std::time::Duration;

use crate::bindings::Pos;
use crate::console::ConsoleId;
use crate::screens::Rect;

/// How far a fully pushed stick moves the cursor, in touch-screen widths per second: across the
/// screen in a little over a second, slow enough to aim at a small target with a part of the travel.
pub const FULL_SPEED: f32 = 0.8;

/// The cursor stays drawn this long after the stick last moved or pressed.
pub const IDLE_HIDE: Duration = Duration::from_secs(3);

/// The longest step of time one poll counts, so a stall of the thread never throws the cursor.
const MAX_STEP: f32 = 0.05;

/// The dead zone never swallows the whole travel, whatever `pad.dead` says.
const MAX_DEAD: f32 = 0.95;

/// Whether the right stick can be the stylus in a game of `console`: the DS. The 3DS reads it as
/// the C-stick, the other consoles have no touch screen.
pub fn available(console: ConsoleId) -> bool {
    match console {
        ConsoleId::Nds => true,
        ConsoleId::Gb | ConsoleId::Gbc | ConsoleId::Gba | ConsoleId::N3ds => false,
    }
}

/// The position that touches: the stick's own click (R3), or the right trigger when R3 is the
/// shortcut button (`pad.mod` = r3), which a press of would start a combo.
pub fn press_pos(modifier: Pos) -> Pos {
    if modifier == Pos::R3 {
        Pos::R2
    } else {
        Pos::R3
    }
}

/// The stick's push after the dead zone, each axis in -1..1 (y downwards as the stick reads):
/// nothing inside the round dead zone of `dead_percent` (`pad.dead`), then growing from nothing at
/// its edge to the full push at the rim, in the stick's direction.
pub fn deflection(x: i16, y: i16, dead_percent: u8) -> (f32, f32) {
    let unit = |v: i16| (f32::from(v) / f32::from(i16::MAX)).clamp(-1.0, 1.0);
    let (fx, fy) = (unit(x), unit(y));
    let magnitude = fx.hypot(fy);
    let dead = (f32::from(dead_percent) / 100.0).clamp(0.0, MAX_DEAD);
    if magnitude <= dead || magnitude == 0.0 {
        return (0.0, 0.0);
    }
    let push = ((magnitude - dead) / (1.0 - dead)).min(1.0);
    (fx / magnitude * push, fy / magnitude * push)
}

/// The cursor: where it is on the touch screen, as fractions of the screen's drawn rectangle
/// (0, 0 its top left, 1, 1 its bottom right), as the window shows it.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Cursor {
    pub u: f32,
    pub v: f32,
}

impl Default for Cursor {
    /// In the middle of the screen.
    fn default() -> Self {
        Self { u: 0.5, v: 0.5 }
    }
}

impl Cursor {
    /// Moves for `dt` of time with the stick at (`x`, `y`) past `dead_percent`, over a screen drawn
    /// `screen` (width, height) pixels, and holds at its edges. The speed is the same in pixels
    /// along both axes whatever the screen's shape. Answers whether it moved.
    pub fn step(
        &mut self,
        stick: (i16, i16),
        dead_percent: u8,
        dt: Duration,
        screen: (f32, f32),
    ) -> bool {
        let (dx, dy) = deflection(stick.0, stick.1, dead_percent);
        if (dx == 0.0 && dy == 0.0) || screen.0 <= 0.0 || screen.1 <= 0.0 {
            return false;
        }
        let seconds = dt.as_secs_f32().clamp(0.0, MAX_STEP);
        let before = *self;
        self.u = (self.u + dx * FULL_SPEED * seconds).clamp(0.0, 1.0);
        self.v = (self.v + dy * FULL_SPEED * seconds * screen.0 / screen.1).clamp(0.0, 1.0);
        *self != before
    }

    /// The window point the cursor is at, with the touch screen drawn as `screen`.
    pub fn window_point(&self, screen: Rect) -> (f32, f32) {
        (screen.x + self.u * screen.w, screen.y + self.v * screen.h)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::screens::{pointer_at, Area, Inset, Layout, Reach, Rotation, Split};

    const FULL: i16 = i16::MAX;
    const TICK: Duration = Duration::from_millis(4);
    const SPLIT: Split = Split::DsStacked { gap: 0 };

    fn close(a: f32, b: f32) -> bool {
        (a - b).abs() < 1e-4
    }

    #[test]
    fn only_the_ds_has_the_right_stick_free() {
        for console in ConsoleId::ALL {
            assert_eq!(available(console), console == ConsoleId::Nds, "{console:?}");
        }
    }

    #[test]
    fn the_stick_click_touches_and_the_right_trigger_stands_in_when_it_is_the_shortcut_button() {
        assert_eq!(press_pos(Pos::L3), Pos::R3);
        assert_eq!(press_pos(Pos::Back), Pos::R3);
        assert_eq!(press_pos(Pos::R3), Pos::R2);
    }

    #[test]
    fn inside_the_dead_zone_the_stick_is_nothing() {
        // 15 % of the travel, round: a corner of the square is outside it, an axis inside.
        assert_eq!(deflection(0, 0, 15), (0.0, 0.0));
        assert_eq!(deflection(4000, 0, 15), (0.0, 0.0));
        assert_eq!(deflection(3000, 3000, 15), (0.0, 0.0));
        assert_ne!(deflection(4000, 4000, 15), (0.0, 0.0));
    }

    #[test]
    fn past_the_dead_zone_the_push_grows_from_nothing_to_the_rim() {
        let (just, _) = deflection(
            i16::try_from(i32::from(FULL) * 16 / 100).unwrap_or(0),
            0,
            15,
        );
        assert!(just > 0.0 && just < 0.02, "{just}");
        let (half, _) = deflection(FULL / 2, 0, 0);
        assert!(close(half, 0.5), "{half}");
        let (full, zero) = deflection(FULL, 0, 15);
        assert!(close(full, 1.0) && zero == 0.0);
        // The diagonal keeps its direction and never exceeds the rim.
        let (dx, dy) = deflection(FULL, -FULL, 15);
        assert!(close(dx, -dy) && dx.hypot(dy) <= 1.0001);
        assert!(dx > 0.0 && dy < 0.0);
        // The most negative reading and a dead zone of 100 are tamed.
        assert_eq!(deflection(i16::MIN, 0, 15).0, -1.0);
        assert_eq!(deflection(FULL, 0, 100), (0.05 / 0.05, 0.0));
    }

    #[test]
    fn the_cursor_moves_in_proportion_to_the_push_and_stops_at_the_edges() {
        let screen = (256.0, 192.0);
        let mut c = Cursor::default();
        assert!(
            !c.step((0, 0), 15, TICK, screen),
            "a resting stick does not move it"
        );
        let mut half = c;
        half.step((FULL / 2, 0), 0, Duration::from_millis(40), screen);
        let mut full = c;
        full.step((FULL, 0), 0, Duration::from_millis(40), screen);
        assert!(close(half.u - 0.5, (full.u - 0.5) / 2.0));
        assert!(close(full.u, 0.5 + FULL_SPEED * 0.04));
        assert_eq!(full.v, 0.5);
        // Down moves as many pixels as right: the screen is wider than tall, so a smaller share.
        let mut down = c;
        down.step((0, FULL), 0, Duration::from_millis(40), screen);
        assert!(close((down.v - 0.5) * 192.0, (full.u - 0.5) * 256.0));
        // Held for long, it stops at the screen's edge on every side.
        for stick in [(FULL, 0), (-FULL, 0), (0, FULL), (0, -FULL)] {
            let mut c = Cursor::default();
            for _ in 0..2000 {
                c.step(stick, 15, TICK, screen);
            }
            assert!(
                [c.u, c.v].iter().all(|n| (0.0..=1.0).contains(n)),
                "{stick:?}: {c:?}"
            );
            assert!(c.u == 0.0 || c.u == 1.0 || c.v == 0.0 || c.v == 1.0);
        }
    }

    #[test]
    fn a_long_pause_of_the_thread_does_not_throw_the_cursor() {
        let mut c = Cursor::default();
        c.step((FULL, 0), 0, Duration::from_secs(5), (256.0, 192.0));
        assert!(close(c.u, 0.5 + FULL_SPEED * MAX_STEP));
        // A screen with no size moves nothing.
        let mut c = Cursor::default();
        assert!(!c.step((FULL, 0), 0, TICK, (0.0, 192.0)));
    }

    #[test]
    fn the_window_point_is_inside_the_screen_and_the_corners_are_its_corners() {
        let screen = Rect {
            x: 100.0,
            y: 40.0,
            w: 512.0,
            h: 384.0,
        };
        assert_eq!(Cursor::default().window_point(screen), (356.0, 232.0));
        assert_eq!(
            Cursor { u: 0.0, v: 0.0 }.window_point(screen),
            (100.0, 40.0)
        );
        assert_eq!(
            Cursor { u: 1.0, v: 1.0 }.window_point(screen),
            (612.0, 424.0)
        );
    }

    /// The whole path on a DS frame (256 x 384, the screens stacked), for the screens as the
    /// layout composes them: a cursor at the screen's corners and centre lands on the touch
    /// screen's own pixels, so the stylus reaches every pixel the mouse does.
    #[test]
    fn the_cursor_reaches_the_touch_screens_corners_and_centre_through_the_mouses_path() {
        let frame = (256, 384);
        let area = Area {
            width: 512.0,
            height: 768.0,
            inset: Inset::default(),
        };
        let layout = Layout::default();
        let screen = touch_rect_of(&layout, frame, area);
        let value = |u: f32, v: f32| {
            let (x, y) = Cursor { u, v }.window_point(screen);
            pointer_at(&layout, SPLIT, frame, area, x, y, Reach::Edge)
        };
        let want = |px: u32, py: u32| {
            let bottom = SPLIT
                .screens(frame.0, frame.1)
                .into_iter()
                .find(|s| s.id == crate::screens::ScreenId::Bottom)
                .map(|s| s.src)
                .unwrap_or_default();
            Some(crate::screens::pointer_value(bottom, frame, px, py))
        };
        assert_eq!(value(0.0, 0.0), want(0, 0));
        assert_eq!(value(1.0, 1.0), want(255, 191));
        assert_eq!(value(0.5, 0.5), want(128, 96));
    }

    /// Turned a quarter, the stick's right is still the picture's right: the cursor's fractions
    /// are of the drawn rectangle, and `pointer_at` turns them back to the screen's own axes.
    #[test]
    fn a_turned_screen_keeps_the_sticks_directions_as_drawn() {
        let frame = (256, 384);
        let area = Area {
            width: 768.0,
            height: 768.0,
            inset: Inset::default(),
        };
        let layout = Layout {
            rotation: Rotation::Left,
            ..Layout::default()
        };
        let screen = touch_rect_of(&layout, frame, area);
        let at = |u: f32, v: f32| {
            let (x, y) = Cursor { u, v }.window_point(screen);
            pointer_at(&layout, SPLIT, frame, area, x, y, Reach::Edge)
        };
        // The drawn top left and bottom right are two opposite corners of the screen's own axes.
        let (a, b) = (at(0.0, 0.0), at(1.0, 1.0));
        assert!(a.is_some() && b.is_some() && a != b);
    }

    fn touch_rect_of(layout: &Layout, frame: (u32, u32), area: Area) -> Rect {
        let rect = crate::screens::touch_rect(layout, SPLIT, frame, area);
        assert!(rect.is_some(), "a DS frame has a touch screen");
        rect.unwrap_or_default()
    }
}
