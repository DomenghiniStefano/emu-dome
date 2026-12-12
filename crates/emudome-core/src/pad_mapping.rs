//! The guided setup of a controller the system does not know (Controls section, Trello #304):
//! the 14 buttons are pressed one at a time, each recorded as the raw input it came from, and the
//! result is an SDL gamepad mapping line (`guid,name,a:b0,b:b1,...,platform:Windows`) that SDL3
//! then treats like one of its own database's. Desktop only (SDL3); Android reads the system's
//! key codes, which carry the layout already, and the commands there say so.
//!
//! - this file: the pure state machine ([`Capture`]: which target is next, one raw input per
//!   target, an input already used refused, skip / back, buttons, hats and axes) and the mapping
//!   line it builds ([`Capture::line`]); the types the interface receives;
//! - `store.rs`: the saved mappings, one file per device
//!   (`<app local data>/local-settings/pad-mappings.json`, never synced: a mapping describes a
//!   model of controller as THIS system numbers its inputs), keyed by the model's GUID;
//! - `mapper.rs`: [`Mapper`], what the controller thread drives: the capture of one pad, the saved
//!   mappings applied at start and after a save, the list of pads with no mapping, over
//!   [`RawPads`] (the platform's `PadSource` in the app, a fake in the tests).
//!
//! The targets are SDL's positions ([`TARGETS`], `bindings::Pos`): the bottom, right, left and top
//! face buttons whatever is printed on them, so a controller set up here is positional like
//! every other one and the face buttons follow the console (docs/decisions.md). The two sticks and
//! their clicks are not part of the setup (a pad with sticks and no database entry keeps them
//! unmapped: `docs/known-gaps.md`).
//!
//! What an input is, as SDL's mapping line writes it ([`Input::sdl`]): a button `b0`, a hat
//! direction `h0.1` (1 up, 2 right, 4 down, 8 left), an axis `a2`, `a2~` (inverted), `+a2` or
//! `-a2` (only its positive or negative half). An axis is read against the value it rested at when
//! the capture started: a trigger that rests at its minimum is `aN`, one that rests at its maximum
//! `aN~`, one that rests in the middle (a d-pad on an axis, a half-range trigger) the half it moved
//! to.

mod mapper;
mod store;
#[cfg(test)]
mod tests;

use serde::Serialize;
use ts_rs::TS;

use crate::bindings::Pos;

pub use mapper::{Mapper, Notice, RawDevice, RawPads};
pub use store::{Store, StoreError, FILE};

/// The buttons the setup asks for, in this order: the face buttons, the shoulders, the triggers,
/// Select, Start and the d-pad.
pub const TARGETS: [Pos; 14] = [
    Pos::South,
    Pos::East,
    Pos::West,
    Pos::North,
    Pos::L1,
    Pos::R1,
    Pos::L2,
    Pos::R2,
    Pos::Back,
    Pos::Start,
    Pos::Up,
    Pos::Down,
    Pos::Left,
    Pos::Right,
];

/// The name SDL's mapping lines give a position.
pub fn sdl_key(pos: Pos) -> &'static str {
    match pos {
        Pos::South => "a",
        Pos::East => "b",
        Pos::West => "x",
        Pos::North => "y",
        Pos::L1 => "leftshoulder",
        Pos::R1 => "rightshoulder",
        Pos::L2 => "lefttrigger",
        Pos::R2 => "righttrigger",
        Pos::L3 => "leftstick",
        Pos::R3 => "rightstick",
        Pos::Back => "back",
        Pos::Start => "start",
        Pos::Up => "dpup",
        Pos::Down => "dpdown",
        Pos::Left => "dpleft",
        Pos::Right => "dpright",
    }
}

/// How far from its rest an axis must be to count as pressed (of its 65535 steps).
const AXIS_PRESSED: i32 = 16384;

/// Which part of an axis an input reads.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AxisRange {
    /// The whole axis, rising from its minimum (`a2`).
    Full,
    /// The whole axis, falling from its maximum (`a2~`).
    FullInverted,
    /// The positive half, from the middle (`+a2`).
    Positive,
    /// The negative half, from the middle (`-a2`).
    Negative,
}

/// A raw input of a controller, as the joystick layer numbers it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Input {
    Button(u8),
    /// One direction of a hat: `mask` is 1 up, 2 right, 4 down or 8 left.
    Hat {
        hat: u8,
        mask: u8,
    },
    Axis {
        index: u8,
        range: AxisRange,
    },
}

impl Input {
    /// The input as an SDL mapping line writes it (`b0`, `h0.1`, `a2`, `a2~`, `+a2`, `-a2`).
    pub fn sdl(self) -> String {
        match self {
            Input::Button(i) => format!("b{i}"),
            Input::Hat { hat, mask } => format!("h{hat}.{mask}"),
            Input::Axis { index, range } => match range {
                AxisRange::Full => format!("a{index}"),
                AxisRange::FullInverted => format!("a{index}~"),
                AxisRange::Positive => format!("+a{index}"),
                AxisRange::Negative => format!("-a{index}"),
            },
        }
    }
}

/// One read of a controller's raw inputs: the same numbers an SDL mapping line uses.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct RawSample {
    pub buttons: Vec<bool>,
    /// Each hat's directions held: 1 up, 2 right, 4 down, 8 left (a diagonal is two bits).
    pub hats: Vec<u8>,
    /// -32768..=32767.
    pub axes: Vec<i16>,
}

/// The inputs held in `sample`, buttons first, then hats, then axes: an axis counts when it is
/// [`AXIS_PRESSED`] away from where it rested (`rest`, an axis missing from it rests at 0). A hat
/// counts when exactly one direction is held (a diagonal passes through its two straight ones).
fn pressed(sample: &RawSample, rest: &[i16]) -> Vec<Input> {
    let mut found = Vec::new();
    for (i, held) in sample.buttons.iter().enumerate() {
        if let (true, Ok(i)) = (*held, u8::try_from(i)) {
            found.push(Input::Button(i));
        }
    }
    for (i, mask) in sample.hats.iter().enumerate() {
        if let (true, Ok(hat)) = (mask.count_ones() == 1, u8::try_from(i)) {
            found.push(Input::Hat { hat, mask: *mask });
        }
    }
    for (i, value) in sample.axes.iter().enumerate() {
        let at_rest = i32::from(rest.get(i).copied().unwrap_or(0));
        let moved = i32::from(*value) - at_rest;
        let Ok(index) = u8::try_from(i) else {
            continue;
        };
        if moved.abs() < AXIS_PRESSED {
            continue;
        }
        let range = if at_rest <= -AXIS_PRESSED {
            AxisRange::Full
        } else if at_rest >= AXIS_PRESSED {
            AxisRange::FullInverted
        } else if moved > 0 {
            AxisRange::Positive
        } else {
            AxisRange::Negative
        };
        found.push(Input::Axis { index, range });
    }
    found
}

/// What one sample did to the capture.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Feed {
    /// Nothing new (nothing pressed, a press that began before, or one still held).
    Idle,
    /// The input was recorded for the target; the capture moved to the next.
    Captured(Pos, Input),
    /// The input is already another target's: nothing recorded, the same target is still asked.
    Rejected { input: Input, used_by: Pos },
}

/// The capture of one controller: the target asked now, what each target got.
#[derive(Clone, Debug, Default)]
pub struct Capture {
    /// The next target asked, as an index of [`TARGETS`]; `TARGETS.len()` when all were asked.
    index: usize,
    /// What each target got; `None` for one skipped or not asked yet.
    got: [Option<Input>; TARGETS.len()],
    /// Where each axis rested at the first sample; `None` before it.
    rest: Option<Vec<i16>>,
    /// Pressed at the first sample (a stuck button): ignored until it is released once.
    stuck: Vec<Input>,
    /// An input was taken (or refused) and is still held: the next one waits for its release.
    waiting_release: bool,
    rejected: Option<(Input, Pos)>,
}

impl Capture {
    pub fn new() -> Self {
        Self::default()
    }

    /// The target asked now; `None` when every target was asked.
    pub fn target(&self) -> Option<Pos> {
        TARGETS.get(self.index).copied()
    }

    /// The position of the target asked now in [`TARGETS`] (`TARGETS.len()` when done).
    pub fn index(&self) -> usize {
        self.index
    }

    /// Every target was asked (captured or skipped).
    pub fn is_complete(&self) -> bool {
        self.index >= TARGETS.len()
    }

    /// How many targets have an input.
    pub fn captured(&self) -> usize {
        self.got.iter().flatten().count()
    }

    /// What `target` got.
    pub fn input_of(&self, target: Pos) -> Option<Input> {
        TARGETS
            .iter()
            .position(|t| *t == target)
            .and_then(|i| self.got[i])
    }

    /// The input refused last, and the target that has it: shown while the same target is asked.
    pub fn rejected(&self) -> Option<(Input, Pos)> {
        self.rejected
    }

    /// Looks at one sample of the controller. The first one only records where the axes rest and
    /// what is already held. Afterwards the first input that was not held before is recorded for
    /// the target asked, and the next one waits until everything is released.
    pub fn feed(&mut self, sample: &RawSample) -> Feed {
        let Some(rest) = &self.rest else {
            self.stuck = pressed(sample, &sample.axes);
            self.rest = Some(sample.axes.clone());
            return Feed::Idle;
        };
        let held = pressed(sample, rest);
        self.stuck.retain(|s| held.contains(s));
        let fresh = held.into_iter().find(|h| !self.stuck.contains(h));
        let Some(input) = fresh else {
            self.waiting_release = false;
            return Feed::Idle;
        };
        if self.waiting_release || self.is_complete() {
            return Feed::Idle;
        }
        self.waiting_release = true;
        if let Some(i) = self.got.iter().position(|g| *g == Some(input)) {
            self.rejected = Some((input, TARGETS[i]));
            return Feed::Rejected {
                input,
                used_by: TARGETS[i],
            };
        }
        let target = TARGETS[self.index];
        self.got[self.index] = Some(input);
        self.index += 1;
        self.rejected = None;
        Feed::Captured(target, input)
    }

    /// Leaves the target asked without an input and asks the next. No effect when all were asked.
    pub fn skip(&mut self) {
        if self.index < TARGETS.len() {
            self.got[self.index] = None;
            self.index += 1;
        }
        self.rejected = None;
    }

    /// Goes back to the previous target and forgets what it got, to ask it again. No effect at the
    /// first.
    pub fn back(&mut self) {
        if self.index > 0 {
            self.index -= 1;
            self.got[self.index] = None;
        }
        self.rejected = None;
    }

    /// The SDL mapping line of what was captured: `guid,name,a:b0,...,platform:<platform>`;
    /// `None` when nothing was. `name` loses its commas (they separate the fields).
    pub fn line(&self, guid: &str, name: &str, platform: &str) -> Option<String> {
        if self.captured() == 0 {
            return None;
        }
        let name: String = name
            .chars()
            .map(|c| if c == ',' || c.is_control() { ' ' } else { c })
            .collect();
        let name = name.split_whitespace().collect::<Vec<_>>().join(" ");
        let name = if name.is_empty() { "Controller" } else { &name };
        let mut line = format!("{guid},{name}");
        for (target, input) in TARGETS.iter().zip(self.got) {
            if let Some(input) = input {
                line.push_str(&format!(",{}:{}", sdl_key(*target), input.sdl()));
            }
        }
        line.push_str(&format!(",platform:{platform}"));
        Some(line)
    }

    /// What the interface shows of the capture of `device`.
    pub fn progress(&self, device: MappingDevice) -> MappingProgress {
        MappingProgress {
            device,
            target: self.target(),
            index: self.index,
            total: TARGETS.len(),
            captured: TARGETS
                .iter()
                .zip(self.got)
                .map(|(target, input)| CapturedTarget {
                    target: *target,
                    input: input.map(Input::sdl),
                })
                .collect(),
            rejected: self.rejected.map(|(input, used_by)| RejectedInput {
                input: input.sdl(),
                used_by,
            }),
            complete: self.is_complete(),
        }
    }
}

/// The controller being set up. TypeScript: `MappingDevice` (generated).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
pub struct MappingDevice {
    /// The system's id while the controller stays connected.
    pub id: u32,
    /// The model's GUID: what the saved mapping is keyed by.
    pub guid: String,
    pub name: Option<String>,
}

/// One target of the setup and the input it got (SDL's text for it: `b0`, `h0.1`, `+a2`); `None`
/// for one skipped or not asked yet. TypeScript: `CapturedTarget` (generated).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
pub struct CapturedTarget {
    pub target: Pos,
    pub input: Option<String>,
}

/// An input the setup refused because another target has it. TypeScript: `RejectedInput`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct RejectedInput {
    pub input: String,
    pub used_by: Pos,
}

/// Where the setup of one controller is: payload of `pads://mapping-progress` and the answer of
/// `pad_mapping_start` / `pad_mapping_step`. TypeScript: `MappingProgress` (generated).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
pub struct MappingProgress {
    pub device: MappingDevice,
    /// The target asked now; `None` when all were asked (the interface offers to save).
    pub target: Option<Pos>,
    /// How many targets were asked (captured or skipped) before this one.
    pub index: usize,
    pub total: usize,
    /// Every target, in the order asked.
    pub captured: Vec<CapturedTarget>,
    pub rejected: Option<RejectedInput>,
    pub complete: bool,
}

/// How a setup ended. TypeScript: `MappingEndReason` (generated).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "MappingEndReason")]
pub enum EndReason {
    /// The user stopped it.
    Cancelled,
    /// The mapping was saved and applied.
    Saved,
    /// The controller was unplugged.
    DeviceGone,
}

/// Payload of `pads://mapping-ended`. TypeScript: `MappingEnded` (generated).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, TS)]
pub struct MappingEnded {
    pub reason: EndReason,
}

/// A step the user asks of the setup besides pressing a button. TypeScript: `MappingStep`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum MappingStep {
    /// Leave the target asked without a button.
    Skip,
    /// Ask the previous target again.
    Back,
}

/// A saved mapping. TypeScript: `SavedMapping` (generated).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, serde::Deserialize, TS)]
pub struct SavedMapping {
    /// The model's GUID.
    pub guid: String,
    /// The name it was saved under (the controller's own).
    pub name: String,
    /// The SDL mapping line, the one given to SDL at every start.
    pub line: String,
}

/// A controller the system has no mapping for: it plays nothing until one is set up.
/// TypeScript: `UnmappedPad` (generated).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
pub struct UnmappedPad {
    pub id: u32,
    pub guid: String,
    pub name: Option<String>,
    pub vendor: u16,
    pub product: u16,
}

/// What the setup knows now. TypeScript: `MappingsOverview` (generated).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
pub struct MappingsOverview {
    /// This system can run the setup (false on Android, which needs none).
    pub supported: bool,
    pub saved: Vec<SavedMapping>,
    /// The controllers connected now that have no mapping.
    pub unmapped: Vec<UnmappedPad>,
}
