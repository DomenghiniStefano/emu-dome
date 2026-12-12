use std::collections::HashMap;

use super::{
    sdl_key, AxisRange, Capture, EndReason, Feed, Input, Mapper, MappingEnded, MappingStep, Notice,
    RawDevice, RawPads, RawSample, SavedMapping, Store, UnmappedPad, TARGETS,
};
use crate::bindings::Pos;
use crate::settings::test_dir::TestDir;
use crate::{ErrorCode, IoCause};

const GUID: &str = "03000000aabbccdd0000000000000000";

fn buttons(held: &[usize]) -> RawSample {
    let mut buttons = vec![false; 16];
    for i in held {
        buttons[*i] = true;
    }
    RawSample {
        buttons,
        hats: vec![0],
        axes: vec![0; 6],
    }
}

fn hat(mask: u8) -> RawSample {
    RawSample {
        buttons: vec![false; 16],
        hats: vec![mask],
        axes: vec![0; 6],
    }
}

fn axes(values: [i16; 6]) -> RawSample {
    RawSample {
        buttons: vec![false; 16],
        hats: vec![0],
        axes: values.to_vec(),
    }
}

/// Presses `sample` and releases it: what the capture did at the press.
fn tap(capture: &mut Capture, sample: &RawSample, released: &RawSample) -> Feed {
    let fed = capture.feed(sample);
    capture.feed(released);
    fed
}

fn started(rest: &RawSample) -> Capture {
    let mut capture = Capture::new();
    assert_eq!(capture.feed(rest), Feed::Idle);
    capture
}

#[test]
fn the_targets_are_the_14_positions_and_each_has_its_sdl_name() {
    assert_eq!(TARGETS.len(), 14);
    let names: Vec<&str> = TARGETS.iter().map(|t| sdl_key(*t)).collect();
    assert_eq!(
        names,
        [
            "a",
            "b",
            "x",
            "y",
            "leftshoulder",
            "rightshoulder",
            "lefttrigger",
            "righttrigger",
            "back",
            "start",
            "dpup",
            "dpdown",
            "dpleft",
            "dpright"
        ]
    );
}

#[test]
fn buttons_are_taken_one_per_target_in_order_until_all_are_asked() {
    let mut capture = started(&buttons(&[]));
    for (n, target) in TARGETS.iter().enumerate() {
        assert_eq!(capture.target(), Some(*target));
        let fed = tap(&mut capture, &buttons(&[n]), &buttons(&[]));
        assert_eq!(fed, Feed::Captured(*target, Input::Button(n as u8)));
    }
    assert!(capture.is_complete());
    assert_eq!(capture.target(), None);
    assert_eq!(capture.captured(), 14);
    assert_eq!(capture.input_of(Pos::Start), Some(Input::Button(9)));
    // Nothing more is taken.
    assert_eq!(tap(&mut capture, &buttons(&[0]), &buttons(&[])), Feed::Idle);
}

#[test]
fn the_line_is_guid_name_the_captured_targets_in_order_and_the_platform() {
    let mut capture = started(&buttons(&[]));
    tap(&mut capture, &buttons(&[2]), &buttons(&[]));
    tap(&mut capture, &buttons(&[1]), &buttons(&[]));
    assert_eq!(
        capture.line(GUID, "Pad, \"Pro\"\n", "Windows").unwrap(),
        format!("{GUID},Pad \"Pro\",a:b2,b:b1,platform:Windows")
    );
    assert_eq!(
        capture.line(GUID, " , ", "Linux").unwrap(),
        format!("{GUID},Controller,a:b2,b:b1,platform:Linux")
    );
}

#[test]
fn nothing_captured_has_no_line() {
    let capture = started(&buttons(&[]));
    assert_eq!(capture.line(GUID, "Pad", "Windows"), None);
}

#[test]
fn a_hat_direction_is_h_hat_dot_mask_and_a_diagonal_waits_for_a_straight_one() {
    let mut capture = started(&hat(0));
    skip_to(&mut capture, Pos::Up);
    // Up and right together are not one direction.
    assert_eq!(capture.feed(&hat(3)), Feed::Idle);
    assert_eq!(capture.feed(&hat(0)), Feed::Idle);
    assert_eq!(
        tap(&mut capture, &hat(1), &hat(0)),
        Feed::Captured(Pos::Up, Input::Hat { hat: 0, mask: 1 })
    );
    assert_eq!(
        tap(&mut capture, &hat(4), &hat(0)),
        Feed::Captured(Pos::Down, Input::Hat { hat: 0, mask: 4 })
    );
    assert_eq!(Input::Hat { hat: 0, mask: 8 }.sdl(), "h0.8");
}

#[test]
fn an_axis_is_read_against_where_it_rested() {
    // A trigger that rests at its minimum: the whole axis.
    let mut capture = started(&axes([0, 0, 0, 0, -32768, 0]));
    skip_to(&mut capture, Pos::L2);
    assert_eq!(
        tap(
            &mut capture,
            &axes([0, 0, 0, 0, 32767, 0]),
            &axes([0, 0, 0, 0, -32768, 0])
        ),
        Feed::Captured(
            Pos::L2,
            Input::Axis {
                index: 4,
                range: AxisRange::Full
            }
        )
    );
    // One that rests at its maximum: the whole axis, inverted.
    let mut capture = started(&axes([0, 0, 0, 0, 0, 32767]));
    skip_to(&mut capture, Pos::R2);
    let fed = tap(
        &mut capture,
        &axes([0, 0, 0, 0, 0, -32768]),
        &axes([0, 0, 0, 0, 0, 32767]),
    );
    assert_eq!(
        fed,
        Feed::Captured(
            Pos::R2,
            Input::Axis {
                index: 5,
                range: AxisRange::FullInverted
            }
        )
    );
    // One that rests in the middle: the half it moved to (a d-pad on an axis).
    let mut capture = started(&axes([0; 6]));
    skip_to(&mut capture, Pos::Left);
    let fed = tap(&mut capture, &axes([-32768, 0, 0, 0, 0, 0]), &axes([0; 6]));
    assert_eq!(
        fed,
        Feed::Captured(
            Pos::Left,
            Input::Axis {
                index: 0,
                range: AxisRange::Negative
            }
        )
    );
    let fed = tap(&mut capture, &axes([32767, 0, 0, 0, 0, 0]), &axes([0; 6]));
    assert_eq!(
        fed,
        Feed::Captured(
            Pos::Right,
            Input::Axis {
                index: 0,
                range: AxisRange::Positive
            }
        )
    );
}

#[test]
fn the_axes_as_mapping_text() {
    let axis = |range| Input::Axis { index: 2, range }.sdl();
    assert_eq!(axis(AxisRange::Full), "a2");
    assert_eq!(axis(AxisRange::FullInverted), "a2~");
    assert_eq!(axis(AxisRange::Positive), "+a2");
    assert_eq!(axis(AxisRange::Negative), "-a2");
}

#[test]
fn a_small_axis_movement_is_not_a_press() {
    let mut capture = started(&axes([0; 6]));
    assert_eq!(
        capture.feed(&axes([9000, -9000, 12000, 0, 0, 0])),
        Feed::Idle
    );
    assert_eq!(capture.captured(), 0);
}

#[test]
fn an_input_used_by_another_target_is_refused_and_the_same_target_is_asked_again() {
    let mut capture = started(&buttons(&[]));
    assert!(matches!(
        tap(&mut capture, &buttons(&[3]), &buttons(&[])),
        Feed::Captured(Pos::South, _)
    ));
    let refused = tap(&mut capture, &buttons(&[3]), &buttons(&[]));
    assert_eq!(
        refused,
        Feed::Rejected {
            input: Input::Button(3),
            used_by: Pos::South
        }
    );
    assert_eq!(capture.target(), Some(Pos::East));
    assert_eq!(capture.rejected(), Some((Input::Button(3), Pos::South)));
    assert_eq!(capture.captured(), 1);
    // Another button is taken, and the refusal is forgotten.
    assert!(matches!(
        tap(&mut capture, &buttons(&[5]), &buttons(&[])),
        Feed::Captured(Pos::East, Input::Button(5))
    ));
    assert_eq!(capture.rejected(), None);
}

#[test]
fn a_button_held_across_samples_is_one_press_and_the_next_waits_for_the_release() {
    let mut capture = started(&buttons(&[]));
    assert_eq!(
        capture.feed(&buttons(&[1])),
        Feed::Captured(Pos::South, Input::Button(1))
    );
    // Still held, and another one pressed on top: nothing until everything is let go.
    assert_eq!(capture.feed(&buttons(&[1])), Feed::Idle);
    assert_eq!(capture.feed(&buttons(&[1, 2])), Feed::Idle);
    assert_eq!(capture.feed(&buttons(&[])), Feed::Idle);
    assert_eq!(
        capture.feed(&buttons(&[2])),
        Feed::Captured(Pos::East, Input::Button(2))
    );
}

#[test]
fn a_button_stuck_down_at_the_start_is_ignored_until_it_is_released() {
    let mut capture = started(&buttons(&[7]));
    assert_eq!(capture.feed(&buttons(&[7])), Feed::Idle);
    assert_eq!(
        capture.feed(&buttons(&[7, 0])),
        Feed::Captured(Pos::South, Input::Button(0))
    );
    capture.feed(&buttons(&[]));
    // Released once, it counts like any other.
    assert_eq!(
        capture.feed(&buttons(&[7])),
        Feed::Captured(Pos::East, Input::Button(7))
    );
}

#[test]
fn skip_leaves_the_target_empty_and_back_asks_the_previous_one_again() {
    let mut capture = started(&buttons(&[]));
    tap(&mut capture, &buttons(&[0]), &buttons(&[]));
    capture.skip();
    assert_eq!(capture.target(), Some(Pos::West));
    assert_eq!(capture.input_of(Pos::East), None);
    capture.back();
    assert_eq!(capture.target(), Some(Pos::East));
    capture.back();
    assert_eq!(capture.target(), Some(Pos::South));
    assert_eq!(capture.input_of(Pos::South), None);
    // At the first target back does nothing.
    capture.back();
    assert_eq!(capture.target(), Some(Pos::South));
    // The freed input can be used again.
    assert_eq!(
        tap(&mut capture, &buttons(&[0]), &buttons(&[])),
        Feed::Captured(Pos::South, Input::Button(0))
    );
}

#[test]
fn skipping_every_target_completes_the_setup_with_nothing_to_save() {
    let mut capture = started(&buttons(&[]));
    for _ in 0..20 {
        capture.skip();
    }
    assert!(capture.is_complete());
    assert_eq!(capture.line(GUID, "Pad", "Windows"), None);
}

#[test]
fn the_progress_lists_every_target_with_its_input() {
    let mut capture = started(&buttons(&[]));
    tap(&mut capture, &buttons(&[4]), &buttons(&[]));
    let device = super::MappingDevice {
        id: 7,
        guid: GUID.into(),
        name: Some("Pad".into()),
    };
    let progress = capture.progress(device);
    assert_eq!(progress.target, Some(Pos::East));
    assert_eq!(progress.index, 1);
    assert_eq!(progress.total, 14);
    assert_eq!(progress.captured.len(), 14);
    assert_eq!(progress.captured[0].input.as_deref(), Some("b4"));
    assert_eq!(progress.captured[1].input, None);
    assert!(!progress.complete);
    let json = serde_json::to_value(&progress).unwrap();
    assert_eq!(json["captured"][0]["target"], "south");
}

// The mapper, over a fake `PadSource`.

#[derive(Default)]
struct FakePads {
    devices: HashMap<u32, RawDevice>,
    /// What each opened pad reads, one sample per `read`; the last one repeats.
    samples: HashMap<u32, Vec<RawSample>>,
    opened: Vec<u32>,
    closed: Vec<u32>,
    added: Vec<String>,
    resets: Vec<Vec<String>>,
    refuse: bool,
}

impl FakePads {
    fn with_pad(id: u32) -> Self {
        let mut pads = FakePads::default();
        pads.devices.insert(
            id,
            RawDevice {
                id,
                guid: GUID.into(),
                name: Some("Retro Pad".into()),
            },
        );
        pads.samples.insert(id, vec![buttons(&[])]);
        pads
    }

    fn feed(&mut self, id: u32, samples: Vec<RawSample>) {
        self.samples.insert(id, samples);
    }
}

impl RawPads for FakePads {
    fn open(&mut self, id: u32) -> Option<RawDevice> {
        let device = self.devices.get(&id)?.clone();
        self.opened.push(id);
        self.closed.retain(|c| *c != id);
        Some(device)
    }

    fn read(&mut self, id: u32) -> Option<RawSample> {
        if !self.opened.contains(&id) || self.closed.contains(&id) {
            return None;
        }
        let queue = self.samples.get_mut(&id)?;
        if queue.len() > 1 {
            Some(queue.remove(0))
        } else {
            queue.first().cloned()
        }
    }

    fn close(&mut self, id: u32) {
        self.closed.push(id);
    }

    fn platform(&self) -> String {
        "Windows".into()
    }

    fn add_mapping(&mut self, line: &str) -> Result<(), String> {
        if self.refuse {
            return Err("refused".into());
        }
        self.added.push(line.to_owned());
        Ok(())
    }

    fn reset_mappings(&mut self, lines: &[String]) -> Result<(), String> {
        self.resets.push(lines.to_vec());
        Ok(())
    }
}

fn mapper(dir: &TestDir) -> Mapper {
    Mapper::new(Store::new(
        dir.path("local/local-settings/pad-mappings.json"),
    ))
}

fn saved(guid: &str, line: &str) -> SavedMapping {
    SavedMapping {
        guid: guid.into(),
        name: "Old".into(),
        line: line.into(),
    }
}

/// Runs the mapper over `samples` of pad 7, one tick each, after its first (resting) one.
fn run(mapper: &mut Mapper, pads: &mut FakePads, samples: Vec<RawSample>) {
    let mut all = vec![buttons(&[])];
    all.extend(samples);
    pads.feed(7, all);
    for _ in 0..pads.samples[&7].len() + 1 {
        mapper.tick(pads);
    }
}

#[test]
fn start_opens_the_pad_and_tells_the_first_target() {
    let dir = TestDir::new("pm-start");
    let mut mapper = mapper(&dir);
    let mut pads = FakePads::with_pad(7);
    assert_eq!(
        mapper.start(&mut pads, 9).unwrap_err(),
        ErrorCode::PadMappingNoDevice
    );
    assert!(!mapper.is_capturing());
    let progress = mapper.start(&mut pads, 7).unwrap();
    assert_eq!(progress.target, Some(Pos::South));
    assert_eq!(progress.device.guid, GUID);
    assert!(mapper.is_capturing());
    assert_eq!(mapper.take_notices(), [Notice::Progress(progress)]);
    assert!(mapper.take_notices().is_empty());
}

#[test]
fn a_pressed_button_is_told_as_progress_and_a_save_applies_and_keeps_the_mapping() {
    let dir = TestDir::new("pm-save");
    let mut mapper = mapper(&dir);
    let mut pads = FakePads::with_pad(7);
    mapper.start(&mut pads, 7).unwrap();
    mapper.take_notices();
    run(
        &mut mapper,
        &mut pads,
        vec![buttons(&[3]), buttons(&[]), buttons(&[1]), buttons(&[])],
    );
    let notices = mapper.take_notices();
    assert_eq!(notices.len(), 2);
    let Notice::Progress(last) = notices.last().unwrap() else {
        panic!("{notices:?}");
    };
    assert_eq!(last.index, 2);
    assert_eq!(last.captured[0].input.as_deref(), Some("b3"));

    let all = mapper.save(&mut pads).unwrap();
    let line = format!("{GUID},Retro Pad,a:b3,b:b1,platform:Windows");
    assert_eq!(pads.added, std::slice::from_ref(&line));
    assert_eq!(
        all,
        [SavedMapping {
            guid: GUID.into(),
            name: "Retro Pad".into(),
            line: line.clone(),
        }]
    );
    assert!(!mapper.is_capturing());
    assert_eq!(pads.closed, [7]);
    assert_eq!(
        mapper.take_notices(),
        [
            Notice::Saved(all.clone()),
            Notice::Ended(MappingEnded {
                reason: EndReason::Saved
            })
        ]
    );
    let file = dir.read("local/local-settings/pad-mappings.json");
    assert!(file.contains("\"$schema\": 1"));
    assert!(file.contains(&line));
    // A saved mapping is applied at the next start.
    let mut again = FakePads::with_pad(7);
    assert_eq!(mapper.apply_saved(&mut again).unwrap(), 1);
    assert_eq!(again.added, [line]);
}

#[test]
fn saving_twice_for_one_model_keeps_one_entry_with_the_new_line() {
    let dir = TestDir::new("pm-replace");
    let mut mapper = mapper(&dir);
    let mut pads = FakePads::with_pad(7);
    for button in [3, 5] {
        mapper.start(&mut pads, 7).unwrap();
        run(&mut mapper, &mut pads, vec![buttons(&[button])]);
        mapper.save(&mut pads).unwrap();
    }
    let all = mapper.saved().unwrap();
    assert_eq!(all.len(), 1);
    assert!(all[0].line.contains("a:b5"));
}

#[test]
fn saving_with_nothing_captured_or_without_a_setup_is_refused() {
    let dir = TestDir::new("pm-nothing");
    let mut mapper = mapper(&dir);
    let mut pads = FakePads::with_pad(7);
    assert_eq!(
        mapper.save(&mut pads).unwrap_err(),
        ErrorCode::PadMappingNotRunning
    );
    assert_eq!(
        mapper.step(MappingStep::Skip).unwrap_err(),
        ErrorCode::PadMappingNotRunning
    );
    mapper.start(&mut pads, 7).unwrap();
    assert_eq!(
        mapper.save(&mut pads).unwrap_err(),
        ErrorCode::PadMappingNothingCaptured
    );
    // The setup goes on.
    assert!(mapper.is_capturing());
    assert!(pads.added.is_empty());
}

#[test]
fn a_line_the_system_refuses_is_not_saved() {
    let dir = TestDir::new("pm-refused");
    let mut mapper = mapper(&dir);
    let mut pads = FakePads::with_pad(7);
    mapper.start(&mut pads, 7).unwrap();
    run(&mut mapper, &mut pads, vec![buttons(&[1])]);
    pads.refuse = true;
    assert_eq!(
        mapper.save(&mut pads).unwrap_err(),
        ErrorCode::PadMappingRefused
    );
    assert!(mapper.is_capturing());
    assert!(!dir.path("local/local-settings/pad-mappings.json").exists());
}

#[test]
fn an_unreadable_file_is_never_written_over_nor_applied() {
    let dir = TestDir::new("pm-unreadable");
    let file = "local/local-settings/pad-mappings.json";
    for text in [
        "not json",
        r#"{"$schema":2,"mappings":[]}"#,
        r#"{"mappings":3}"#,
    ] {
        dir.write(file, text);
        let mut mapper = mapper(&dir);
        let mut pads = FakePads::with_pad(7);
        assert!(matches!(
            mapper.apply_saved(&mut pads),
            Err(ErrorCode::PadMappingsReadFailed { .. })
        ));
        assert!(pads.added.is_empty());
        mapper.start(&mut pads, 7).unwrap();
        run(&mut mapper, &mut pads, vec![buttons(&[1])]);
        assert!(matches!(
            mapper.save(&mut pads),
            Err(ErrorCode::PadMappingsReadFailed { .. })
        ));
        // Nothing reached the system either, and the setup is still there.
        assert!(pads.added.is_empty());
        assert!(mapper.is_capturing());
        assert!(matches!(
            mapper.delete(&mut pads, GUID),
            Err(ErrorCode::PadMappingsReadFailed { .. })
        ));
        assert_eq!(dir.read(file), text);
    }
}

#[test]
fn a_file_made_unreadable_after_it_was_read_gives_its_cause() {
    let dir = TestDir::new("pm-denied");
    let file = dir.path("local/local-settings/pad-mappings.json");
    dir.write("local/local-settings/pad-mappings.json", "{}");
    let _denied = crate::atomic::deny_reads(&file);
    let mapper = mapper(&dir);
    assert_eq!(
        mapper.saved().unwrap_err(),
        ErrorCode::PadMappingsReadFailed {
            cause: IoCause::PermissionDenied
        }
    );
}

#[test]
fn a_saved_line_the_system_refuses_does_not_stop_the_others() {
    struct PickyPads(FakePads);
    impl RawPads for PickyPads {
        fn open(&mut self, id: u32) -> Option<RawDevice> {
            self.0.open(id)
        }
        fn read(&mut self, id: u32) -> Option<RawSample> {
            self.0.read(id)
        }
        fn close(&mut self, id: u32) {
            self.0.close(id);
        }
        fn platform(&self) -> String {
            self.0.platform()
        }
        fn add_mapping(&mut self, line: &str) -> Result<(), String> {
            if line.starts_with("bad") {
                Err("bad".into())
            } else {
                self.0.add_mapping(line)
            }
        }
        fn reset_mappings(&mut self, lines: &[String]) -> Result<(), String> {
            self.0.reset_mappings(lines)
        }
    }
    let dir = TestDir::new("pm-picky");
    let store = Store::new(dir.path("local/local-settings/pad-mappings.json"));
    store.save(saved("a1", "bad,x,a:b0")).unwrap();
    store.save(saved("b2", "b2,y,a:b0")).unwrap();
    let mut mapper = Mapper::new(store);
    let mut pads = PickyPads(FakePads::default());
    assert_eq!(mapper.apply_saved(&mut pads).unwrap(), 1);
    assert_eq!(pads.0.added, ["b2,y,a:b0"]);
}

#[test]
fn delete_forgets_the_mapping_and_gives_the_system_only_the_rest() {
    let dir = TestDir::new("pm-delete");
    let store = Store::new(dir.path("local/local-settings/pad-mappings.json"));
    store.save(saved("aa", "aa,x,a:b0")).unwrap();
    store.save(saved("bb", "bb,y,a:b1")).unwrap();
    let mut mapper = Mapper::new(store);
    let mut pads = FakePads::default();
    let rest = mapper.delete(&mut pads, "AA").unwrap();
    assert_eq!(rest, [saved("bb", "bb,y,a:b1")]);
    assert_eq!(pads.resets, [["bb,y,a:b1".to_owned()]]);
    assert_eq!(mapper.take_notices(), [Notice::Saved(rest)]);
    // One that is not there changes nothing.
    assert_eq!(mapper.delete(&mut pads, "zz").unwrap().len(), 1);
}

#[test]
fn an_unplugged_pad_ends_the_setup() {
    let dir = TestDir::new("pm-gone");
    let mut mapper = mapper(&dir);
    let mut pads = FakePads::with_pad(7);
    mapper.start(&mut pads, 7).unwrap();
    mapper.take_notices();
    pads.devices.remove(&7);
    pads.closed.push(7);
    mapper.tick(&mut pads);
    assert!(!mapper.is_capturing());
    assert_eq!(
        mapper.take_notices(),
        [Notice::Ended(MappingEnded {
            reason: EndReason::DeviceGone
        })]
    );
}

#[test]
fn cancel_stops_the_setup_and_asking_again_is_fine() {
    let dir = TestDir::new("pm-cancel");
    let mut mapper = mapper(&dir);
    let mut pads = FakePads::with_pad(7);
    mapper.start(&mut pads, 7).unwrap();
    mapper.take_notices();
    mapper.cancel(&mut pads);
    mapper.cancel(&mut pads);
    assert!(!mapper.is_capturing());
    assert_eq!(pads.closed, [7]);
    assert_eq!(
        mapper.take_notices(),
        [Notice::Ended(MappingEnded {
            reason: EndReason::Cancelled
        })]
    );
}

#[test]
fn step_skips_and_goes_back_and_tells_the_progress() {
    let dir = TestDir::new("pm-step");
    let mut mapper = mapper(&dir);
    let mut pads = FakePads::with_pad(7);
    mapper.start(&mut pads, 7).unwrap();
    assert_eq!(
        mapper.step(MappingStep::Skip).unwrap().target,
        Some(Pos::East)
    );
    assert_eq!(
        mapper.step(MappingStep::Back).unwrap().target,
        Some(Pos::South)
    );
}

#[test]
fn the_pads_with_no_mapping_are_listed_and_told_when_they_change() {
    let dir = TestDir::new("pm-unmapped");
    let mut mapper = mapper(&dir);
    let pad = |id| UnmappedPad {
        id,
        guid: GUID.into(),
        name: None,
        vendor: 1,
        product: 2,
    };
    mapper.unmapped_added(pad(3));
    mapper.unmapped_added(pad(4));
    mapper.unmapped_gone(3);
    mapper.unmapped_gone(3);
    let notices = mapper.take_notices();
    assert_eq!(notices.len(), 3, "{notices:?}");
    assert_eq!(notices[2], Notice::Unmapped(vec![pad(4)]));
    let overview = mapper.overview(true).unwrap();
    assert!(overview.supported);
    assert_eq!(overview.unmapped, [pad(4)]);
    assert!(overview.saved.is_empty());
}

/// Skips targets until `target` is the one asked.
fn skip_to(capture: &mut Capture, target: Pos) {
    while capture.target() != Some(target) {
        capture.skip();
    }
}
