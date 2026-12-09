//! The right stick as the stylus (`pad.pointer` = `right_stick`, Trello #286): what the controller
//! thread does with the stick and its click on a DS game, and what the interface draws.
//!
//! The pure parts are `emudome_core::stick_pointer` (the cursor's movement) and
//! `emudome_core::screens::pointer_at` (the same path the mouse and a finger touch through). This
//! file is the state between polls: the press, the time, and what to tell the interface.
//!
//! Command (called through `app/src/emu.ts` only): `stick_pointer_area`: the area the screens are
//! composed in now (the window and the edges kept clear), which the interface reports when it
//! changes, since the controller thread has no window of its own to measure.
//! Event: `emu://stick-pointer` (a [`StickCursor`], or `null` to hide it), only when it changed
//! and at most about 60 times a second.

use std::time::{Duration, Instant};

use emudome_core::screens::{pointer_at, touch_rect, Reach, Rect};
use emudome_core::stick_pointer::{deflection, Cursor, IDLE_HIDE};
use emudome_core::Shared;
use serde::Serialize;
use tauri::{AppHandle, State};
use ts_rs::TS;

use crate::commands::PointerArea;
use crate::pads::PadsState;

/// The cursor an interface draws: where the stylus is over the window, and whether it touches.
/// Payload of `emu://stick-pointer` (`null` while it is not shown). TypeScript: `StickCursor`
/// (generated).
#[derive(Clone, Copy, Debug, PartialEq, Serialize, TS)]
#[ts(export_to = "app/")]
pub struct StickCursor {
    /// Its centre as a share of the window's width (0 left, 1 right).
    pub x: f32,
    /// Its centre as a share of the window's height (0 top, 1 bottom).
    pub y: f32,
    /// The stick's click is held: the screen is touched.
    pub pressed: bool,
}

/// How often a moving cursor is sent to the interface.
const EMIT_EVERY: Duration = Duration::from_millis(16);

/// The interface reports the area the screens are composed in; `None` (a game closed, nothing on
/// screen to measure) forgets it.
#[tauri::command]
pub(crate) fn stick_pointer_area(pads: State<'_, PadsState>, area: Option<PointerArea>) {
    *pads.stick_area.lock() = area.map(|a| a.area());
}

/// The touch screen as the open game composes it now in the area the interface reported, or
/// `None` before it did, or with no touch screen. The frame's lock is taken here, only when asked.
pub fn world(app: &AppHandle, pads: &PadsState, shared: &Shared) -> Option<World> {
    let area = (*pads.stick_area.lock())?;
    let (frame, split) = {
        let f = shared.frame.lock();
        ((f.width, f.height), f.split)
    };
    let layout = crate::screens::layout(app);
    let rect = touch_rect(&layout, split, frame, area)?;
    Some(World {
        rect,
        area: (area.width, area.height),
        value: Box::new(move |x, y| pointer_at(&layout, split, frame, area, x, y, Reach::Edge)),
    })
}

/// What one poll asks of the controller thread.
pub struct Poll {
    /// The right stick is the stylus now: the setting, a console that has it free, a game that has
    /// the controller.
    pub on: bool,
    /// The right stick as the core reads it (y downwards).
    pub stick: (i16, i16),
    /// The click (or its stand-in) is held.
    pub pressed: bool,
    /// `pad.dead`, percent.
    pub dead: u8,
    pub now: Instant,
}

/// A window point turned into a pointer value.
type PointerOf = Box<dyn Fn(f32, f32) -> Option<(i16, i16)>>;

/// Where the touch screen is, for the polls that move the cursor or press.
pub struct World {
    /// The touch screen in the window, in the area's unit.
    pub rect: Rect,
    /// The area's width and height, the unit of `rect`.
    pub area: (f32, f32),
    /// The pointer value of a window point (`screens::pointer_at`, held at the edge).
    pub value: PointerOf,
}

/// What the core is to be told.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Touch {
    /// Nothing changes.
    Keep,
    /// Touching at this pointer value.
    Press((i16, i16)),
    /// Let go.
    Release,
}

/// What a poll decided.
#[derive(Debug, PartialEq)]
pub struct Out {
    pub touch: Touch,
    /// To send to the interface: `Some(Some(cursor))` a cursor, `Some(None)` hide it.
    pub cursor: Option<Option<StickCursor>>,
}

/// The stylus between polls.
#[derive(Default)]
pub struct StickPointerOut {
    cursor: Cursor,
    /// The core is being touched by it.
    pressed: bool,
    /// The previous poll, for the time between.
    at: Option<Instant>,
    /// The last time the stick moved or clicked.
    active_at: Option<Instant>,
    /// What the interface should show, and what it was last told and when.
    want: Option<StickCursor>,
    sent: Option<StickCursor>,
    sent_at: Option<Instant>,
}

impl StickPointerOut {
    /// One poll. `world` is asked only when the cursor moves or a press begins, so an idle stick
    /// takes no lock of the video's.
    pub fn step(&mut self, poll: Poll, world: impl FnOnce() -> Option<World>) -> Out {
        let dt = self
            .at
            .replace(poll.now)
            .map_or(Duration::ZERO, |at| poll.now.saturating_duration_since(at));
        if !poll.on {
            return self.stop(poll.now);
        }
        let mut touch = Touch::Keep;
        if !poll.pressed && self.pressed {
            self.pressed = false;
            touch = Touch::Release;
            self.touch_changed(poll.now);
        }
        let moving = deflection(poll.stick.0, poll.stick.1, poll.dead) != (0.0, 0.0);
        if moving || (poll.pressed && !self.pressed) {
            if let Some(world) = world() {
                self.cursor
                    .step(poll.stick, poll.dead, dt, (world.rect.w, world.rect.h));
                let (x, y) = self.cursor.window_point(world.rect);
                if poll.pressed {
                    if let Some(value) = (world.value)(x, y) {
                        self.pressed = true;
                        touch = Touch::Press(value);
                    }
                }
                self.active_at = Some(poll.now);
                self.want = Some(StickCursor {
                    x: x / world.area.0,
                    y: y / world.area.1,
                    pressed: self.pressed,
                });
            }
        }
        if !self.pressed
            && self
                .active_at
                .is_some_and(|at| poll.now.saturating_duration_since(at) >= IDLE_HIDE)
        {
            self.want = None;
        }
        Out {
            touch,
            cursor: self.flush(poll.now),
        }
    }

    /// The stick is not the stylus (the setting, the console, a menu): let go, hide.
    fn stop(&mut self, now: Instant) -> Out {
        let touch = if self.pressed {
            self.pressed = false;
            Touch::Release
        } else {
            Touch::Keep
        };
        self.active_at = None;
        self.want = None;
        Out {
            touch,
            cursor: self.flush(now),
        }
    }

    /// A release shows at once on the cursor that is drawn.
    fn touch_changed(&mut self, now: Instant) {
        self.active_at = Some(now);
        if let Some(want) = &mut self.want {
            want.pressed = self.pressed;
        }
    }

    /// What goes to the interface now, if anything: a change of what it shows, at most every
    /// `EMIT_EVERY` unless it is a press or a release or the cursor appearing or going.
    fn flush(&mut self, now: Instant) -> Option<Option<StickCursor>> {
        if self.want == self.sent {
            return None;
        }
        let only_moved =
            matches!((self.want, self.sent), (Some(a), Some(b)) if a.pressed == b.pressed);
        let too_soon = self
            .sent_at
            .is_some_and(|at| now.saturating_duration_since(at) < EMIT_EVERY);
        if only_moved && too_soon {
            return None;
        }
        self.sent = self.want;
        self.sent_at = Some(now);
        Some(self.want)
    }
}

#[cfg(test)]
mod tests {
    use std::time::{Duration, Instant};

    use emudome_core::screens::Rect;

    use super::{Out, Poll, StickCursor, StickPointerOut, Touch, World, EMIT_EVERY};

    const FULL: i16 = i16::MAX;
    const TICK: Duration = Duration::from_millis(4);

    fn world() -> Option<World> {
        Some(World {
            rect: Rect {
                x: 100.0,
                y: 0.0,
                w: 800.0,
                h: 600.0,
            },
            area: (1000.0, 600.0),
            value: Box::new(|x, y| Some((x as i16, y as i16))),
        })
    }

    fn poll(now: Instant, stick: (i16, i16), pressed: bool) -> Poll {
        Poll {
            on: true,
            stick,
            pressed,
            dead: 15,
            now,
        }
    }

    #[test]
    fn an_idle_stick_asks_for_no_screen_and_sends_nothing() {
        let mut out = StickPointerOut::default();
        let now = Instant::now();
        let step = out.step(poll(now, (0, 0), false), || {
            panic!("an idle stick must not look at the screen")
        });
        assert_eq!(
            step,
            Out {
                touch: Touch::Keep,
                cursor: None
            }
        );
    }

    #[test]
    fn a_push_shows_the_cursor_from_the_middle_and_moves_it() {
        let mut out = StickPointerOut::default();
        let t0 = Instant::now();
        let first = out.step(poll(t0, (FULL, 0), false), world);
        let Some(Some(cursor)) = first.cursor else {
            panic!("the cursor appears");
        };
        // Shown where it is (the middle: no time has passed yet), then it moves with the time.
        assert!(
            cursor.x == 0.5 && cursor.y == 0.5 && !cursor.pressed,
            "{cursor:?}"
        );
        assert_eq!(first.touch, Touch::Keep);
        // Time passes between polls: the next one moves it further right.
        let second = out.step(poll(t0 + EMIT_EVERY * 2, (FULL, 0), false), world);
        let Some(Some(next)) = second.cursor else {
            panic!("it moved");
        };
        assert!(next.x > cursor.x);
    }

    #[test]
    fn a_press_touches_where_the_cursor_is_and_a_release_lets_go() {
        let mut out = StickPointerOut::default();
        let t0 = Instant::now();
        let down = out.step(poll(t0, (0, 0), true), world);
        // The middle of the screen (x 500, y 300 in the window).
        assert_eq!(down.touch, Touch::Press((500, 300)));
        assert_eq!(
            down.cursor,
            Some(Some(StickCursor {
                x: 0.5,
                y: 0.5,
                pressed: true
            }))
        );
        // Held and still: nothing to do, nothing asked of the screen.
        let held = out.step(poll(t0 + TICK, (0, 0), true), || panic!("held and still"));
        assert_eq!(held.touch, Touch::Keep);
        let up = out.step(poll(t0 + TICK * 2, (0, 0), false), || panic!("a release"));
        assert_eq!(up.touch, Touch::Release);
        assert_eq!(
            up.cursor,
            Some(Some(StickCursor {
                x: 0.5,
                y: 0.5,
                pressed: false
            })),
            "a release shows at once"
        );
    }

    #[test]
    fn a_drag_goes_on_touching_at_every_step() {
        let mut out = StickPointerOut::default();
        let t0 = Instant::now();
        out.step(poll(t0, (0, 0), true), world);
        let drag = out.step(poll(t0 + TICK, (FULL, 0), true), world);
        let Touch::Press((x, _)) = drag.touch else {
            panic!("still touching");
        };
        assert!(x > 500);
    }

    #[test]
    fn turning_it_off_while_pressed_lets_go_and_hides_the_cursor() {
        let mut out = StickPointerOut::default();
        let t0 = Instant::now();
        out.step(poll(t0, (0, 0), true), world);
        let off = out.step(
            Poll {
                on: false,
                ..poll(t0 + TICK, (0, 0), true)
            },
            || panic!("off"),
        );
        assert_eq!(off.touch, Touch::Release);
        assert_eq!(off.cursor, Some(None));
        // Off again: nothing more to say.
        let again = out.step(
            Poll {
                on: false,
                ..poll(t0 + TICK * 2, (0, 0), false)
            },
            || panic!("off"),
        );
        assert_eq!(
            again,
            Out {
                touch: Touch::Keep,
                cursor: None
            }
        );
    }

    #[test]
    fn a_moving_cursor_is_sent_at_most_every_16_ms_and_the_idle_one_goes_after_three_seconds() {
        let mut out = StickPointerOut::default();
        let t0 = Instant::now();
        assert!(out.step(poll(t0, (FULL, 0), false), world).cursor.is_some());
        assert_eq!(
            out.step(poll(t0 + TICK, (FULL, 0), false), world).cursor,
            None,
            "too soon after the last one"
        );
        // The stick let go: the last place still goes out once the interval has passed.
        let settled = out.step(poll(t0 + EMIT_EVERY * 2, (0, 0), false), world);
        assert!(matches!(settled.cursor, Some(Some(_))));
        // Three seconds of nothing hide it.
        let gone = out.step(poll(t0 + Duration::from_secs(4), (0, 0), false), world);
        assert_eq!(gone.cursor, Some(None));
    }

    #[test]
    fn a_press_with_no_touch_screen_to_ask_does_nothing() {
        let mut out = StickPointerOut::default();
        let down = out.step(poll(Instant::now(), (0, 0), true), || None);
        assert_eq!(
            down,
            Out {
                touch: Touch::Keep,
                cursor: None
            }
        );
    }
}
