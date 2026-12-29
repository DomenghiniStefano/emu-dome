//! The DS input test ROM (`tools/test-rom-nds`) on the real melonDS DS core: each key held alone
//! lights its own box on the top screen and no other, the lid chord lights the lid box, and a
//! stylus dragged over the bottom screen (the shell's pointer, mapped as the shell maps it) leaves
//! a continuous trail, a lift leaves a gap, a short tap clears the screen and leaves one dot.
//!
//! Needs the core: `scripts/fetch-cores.ps1`, or `EMUDOME_MELONDS=<path of melondsds_libretro>`.
//! It covers the input, the pointer, the mapping onto the bottom screen and the core; not the
//! webview and not a phone.
//!
//! cargo test -p emudome-core --test nds_input_rom -- --ignored --nocapture

use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::time::Duration;

use emudome_core::bios;
use emudome_core::core_profile::{CoreId, Renderer};
use emudome_core::input::{Button, Source};
use emudome_core::screens::{self, ScreenId};
use emudome_core::{Session, SessionOptions};

/// Where each key's box is on the top screen (x, y, 24 x 24) and the colour it takes while held,
/// as `tools/test-rom-nds/test.s` (15-bit BGR).
const BOXES: [(Button, &str, u32, u32, u16); 12] = [
    (Button::L, "L", 8, 8, 0x7E80),
    (Button::R, "R", 224, 8, 0x5014),
    (Button::Up, "Up", 36, 60, 0x7C00),
    (Button::Down, "Down", 36, 116, 0x7C1F),
    (Button::Left, "Left", 8, 88, 0x01FF),
    (Button::Right, "Right", 64, 88, 0x7FFF),
    (Button::Select, "Select", 92, 150, 0x7FE0),
    (Button::Start, "Start", 140, 150, 0x03E0),
    (Button::B, "B", 200, 116, 0x03FF),
    (Button::A, "A", 228, 88, 0x001F),
    (Button::X, "X", 200, 60, 0x431F),
    (Button::Y, "Y", 172, 88, 0x53EC),
];
/// The lid's box, lit while the lid is closed.
const LID: (&str, u32, u32, u16) = ("lid", 116, 8, 0x03F0);
const GREY: u16 = 0x4210;

/// The trail's dot, the tap's dot (square sides) and the backdrop where nothing is drawn.
const WHITE: [u8; 3] = [255, 255, 255];
const YELLOW: [u8; 3] = [255, 255, 0];
const BACKDROP_UP: [u8; 3] = [0, 0, 255];

fn rgb(c: u16) -> [u8; 3] {
    let ch = |v: u16| u8::try_from(u32::from(v & 31) * 255 / 31).unwrap_or(255);
    [ch(c), ch(c >> 5), ch(c >> 10)]
}

fn near(got: [u8; 4], want: [u8; 3]) -> bool {
    (0..3).all(|i| got[i].abs_diff(want[i]) <= 12)
}

/// The pixel (x, y) of a screen of the frame.
fn pixel(session: &Session, id: ScreenId, x: u32, y: u32) -> [u8; 4] {
    let f = session.shared().frame.lock();
    let s = f
        .screens()
        .into_iter()
        .find(|s| s.id == id)
        .expect("the frame has both screens");
    let i = (((s.src.y + y) * f.width + s.src.x + x) * 4) as usize;
    [f.rgba[i], f.rgba[i + 1], f.rgba[i + 2], f.rgba[i + 3]]
}

fn top(session: &Session, x: u32, y: u32) -> [u8; 4] {
    pixel(session, ScreenId::Top, x, y)
}

fn bottom(session: &Session, x: u32, y: u32) -> [u8; 4] {
    pixel(session, ScreenId::Bottom, x, y)
}

/// Lets about `n` frames pass (the frame counter of the shared frame).
fn frames(session: &Session, n: u64) {
    let start = session.shared().frame.lock().seq;
    while session.shared().frame.lock().seq < start + n {
        std::thread::sleep(Duration::from_millis(5));
    }
}

fn core_path() -> Option<PathBuf> {
    let candidates = [
        std::env::var("EMUDOME_MELONDS").ok().map(PathBuf::from),
        Some(Path::new(env!("CARGO_MANIFEST_DIR")).join("../../cores/melondsds_libretro.dll")),
        Some(Path::new(env!("CARGO_MANIFEST_DIR")).join("../../cores/melondsds_libretro.so")),
    ];
    candidates.into_iter().flatten().find(|p| p.is_file())
}

/// The pointer value the shell sends for pixel (x, y) of the bottom screen.
fn touch_value(session: &Session, x: u32, y: u32) -> (i16, i16) {
    let f = session.shared().frame.lock();
    let screen = f
        .screens()
        .into_iter()
        .find(|s| s.id == ScreenId::Bottom)
        .expect("the frame has a bottom screen");
    screens::pointer_value(screen.src, (f.width, f.height), x, y)
}

/// The stylus down at pixel (x, y), for `hold` frames.
fn touch(session: &Session, x: u32, y: u32, hold: u64) {
    session
        .shared()
        .input
        .set_pointer(Some(touch_value(session, x, y)));
    frames(session, hold);
}

fn lift(session: &Session, wait: u64) {
    session.shared().input.set_pointer(None);
    frames(session, wait);
}

/// The stylus dragged from `from` to `to` in `steps` steps of `hold` frames each, and lifted.
fn drag(session: &Session, from: (u32, u32), to: (u32, u32), steps: u32, hold: u64) {
    for i in 0..=steps {
        let at = |a: u32, b: u32| {
            (f64::from(a) + (f64::from(b) - f64::from(a)) * f64::from(i) / f64::from(steps)).round()
                as u32
        };
        touch(session, at(from.0, to.0), at(from.1, to.1), hold);
    }
    lift(session, 6);
}

/// Whether some pixel of the bottom screen within `reach` of (x, y) has colour `want`.
fn drawn_near(session: &Session, x: u32, y: u32, reach: u32, want: [u8; 3]) -> bool {
    (y.saturating_sub(reach)..=(y + reach).min(191)).any(|py| {
        (x.saturating_sub(reach)..=(x + reach).min(255))
            .any(|px| near(bottom(session, px, py), want))
    })
}

#[test]
#[ignore = "needs the real melonDS DS core (scripts/fetch-cores.ps1 or EMUDOME_MELONDS)"]
fn the_ds_test_rom_shows_every_key_and_the_stylus_trail() {
    let core_file = core_path().expect("melondsds_libretro not found: set EMUDOME_MELONDS");
    let rom =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tools/test-rom-nds/emudome-test.nds");
    let tmp = std::env::temp_dir().join(format!("emudome-nds-input-rom-{}", std::process::id()));

    // As the shell runs a DS game: the core's forced options and split, the core's own BIOS.
    let core = CoreId::MelonDsDs;
    let profile = core.profile();
    let mut core_options = profile.forced_pairs(Renderer::Software);
    let plan = bios::plan(core, emudome_core::ConsoleId::Nds, &[], &|_| None);
    core_options.extend(
        plan.options
            .iter()
            .map(|(k, v)| ((*k).to_owned(), (*v).to_owned())),
    );
    let game = emudome_core::library::identify(&rom)
        .expect("the ROM is identified")
        .id;

    let (events, _rx) = mpsc::channel();
    let mut session = Session::start(
        SessionOptions {
            core_path: core_file,
            game_path: rom,
            game_file: None,
            system_dir: bios::files::core_dir(&tmp.join("system"), core.name()),
            save_dir: tmp.join("saves"),
            game,
            autosave_every: None,
            autosave_on_exit: false,
            autosave_keep: 3,
            quick_slot: 1,
            resume: emudome_core::Resume::Off,
            hold_until_shown: false,
            app_version: "test".into(),
            core_options,
            rewind_seconds: None,
            state_load_block: None,
            split: profile.split,
            username: None,
            fast_audio: Default::default(),
            video: Default::default(),
            vfs: false,
            sensors: emudome_core::input::SensorSet::NONE,
        },
        events,
    )
    .expect("session starts");
    let input = &session.shared().input;
    frames(&session, 20);

    // ---- the keys on the top screen
    let check_keys = |session: &Session, lit: Option<usize>, lid_closed: bool, what: &str| {
        for (i, (_, name, x, y, colour)) in BOXES.iter().enumerate() {
            let want = if lit == Some(i) { *colour } else { GREY };
            let got = top(session, x + 12, y + 12);
            assert!(
                near(got, rgb(want)),
                "{what}: box {name} is {got:?}, wanted {:?}",
                rgb(want)
            );
        }
        let (name, x, y, colour) = LID;
        let want = if lid_closed { colour } else { GREY };
        let got = top(session, x + 12, y + 12);
        assert!(
            near(got, rgb(want)),
            "{what}: box {name} is {got:?}, wanted {:?}",
            rgb(want)
        );
    };

    check_keys(&session, None, false, "nothing pressed");
    for (i, (button, name, ..)) in BOXES.iter().enumerate() {
        input.set(Source::Keyboard, *button, true);
        frames(&session, 4);
        check_keys(&session, Some(i), false, name);
        println!("key {name}: only its box is lit");
        input.set(Source::Keyboard, *button, false);
        frames(&session, 4);
    }
    check_keys(&session, None, false, "all released");

    // EmuDome's own modifier lights nothing.
    input.set(Source::Keyboard, Button::L3, true);
    frames(&session, 4);
    check_keys(&session, None, false, "L3 held");
    input.set(Source::Keyboard, Button::L3, false);

    // ---- the lid: the chord (L2 + Y) closes it, the next one opens it
    let chord = |session: &Session| {
        assert!(emudome_core::lid::press_chord(
            session.shared(),
            Button::L2,
            Button::Y,
            &|| true,
            Duration::from_millis(2),
        ));
        frames(session, 6);
    };
    chord(&session);
    check_keys(&session, None, true, "lid closed");
    println!("lid chord: the lid box is lit");
    chord(&session);
    check_keys(&session, None, false, "lid open again");
    println!("lid chord again: the lid box is grey");

    // ---- the stylus on the bottom screen
    // Nothing drawn yet: the backdrop says the pen is up.
    assert!(
        near(bottom(&session, 100, 100), BACKDROP_UP),
        "the bottom screen should be blank at first, got {:?}",
        bottom(&session, 100, 100)
    );

    // The backdrop encodes the point the game reads (red = x / 8, green = y / 8, blue = 16),
    // seen at a corner the trail does not reach.
    for (x, y) in [(100, 100), (200, 30), (30, 150)] {
        touch(&session, x, y, 8);
        let want = [(x / 8) as u16, (y / 8) as u16, 16];
        let got = bottom(&session, 3, 3);
        let want_rgb = rgb(want[0] | (want[1] << 5) | (want[2] << 10));
        assert!(
            near(got, want_rgb),
            "touch ({x}, {y}): the game read {got:?}, wanted {want_rgb:?}"
        );
        println!("touch ({x}, {y}): the game read the point");
    }
    lift(&session, 6);

    // A short tap clears the screen and leaves one yellow dot (9 x 9) where it was.
    touch(&session, 180, 30, 3);
    lift(&session, 8);
    assert!(
        near(bottom(&session, 100, 100), BACKDROP_UP),
        "the screen is blank after the tap"
    );
    for (dx, dy) in [(0, 0), (-4, -4), (4, 4), (-4, 4), (4, -4)] {
        let got = bottom(&session, (180 + dx) as u32, (30 + dy) as u32);
        assert!(near(got, YELLOW), "tap dot at ({dx}, {dy}): {got:?}");
    }
    assert!(
        !drawn_near(&session, 186, 30, 0, YELLOW) && !drawn_near(&session, 174, 30, 0, YELLOW),
        "the tap's dot is 9 pixels wide, no more"
    );
    println!("tap: one dot at the touch point");

    // A drag: 70 steps of about 3 pixels, every one held 3 frames; a stroke the shell cut short
    // would stop early. Every point of the line is inside the trail.
    let (from, to) = ((20, 60), (230, 160));
    drag(&session, from, to, 70, 3);
    let mut holes = Vec::new();
    for i in 0..=420u32 {
        let t = f64::from(i) / 420.0;
        let x = (f64::from(from.0) + f64::from(to.0 - from.0) * t).round() as u32;
        let y = (f64::from(from.1) + f64::from(to.1 - from.1) * t).round() as u32;
        if !drawn_near(&session, x, y, 1, WHITE) {
            holes.push((x, y));
        }
    }
    assert!(
        holes.is_empty(),
        "the trail has {} holes, the first at {:?}",
        holes.len(),
        &holes[..holes.len().min(8)]
    );
    println!("drag (20, 60) to (230, 160): the trail is continuous");
    // It stays: the earlier tap's dot is still there, the screen was not cleared.
    assert!(
        near(bottom(&session, 180, 30), YELLOW),
        "a stroke leaves what is on the screen alone"
    );

    // A stroke the pen leaves and takes up again further on: the lift is a gap in the trail.
    drag(&session, (30, 175), (100, 175), 24, 3);
    drag(&session, (130, 175), (200, 175), 24, 3);
    let row = |x: u32| near(bottom(&session, x, 175), WHITE);
    assert!(
        (28..=102).all(row),
        "the first stroke is not continuous: {:?}",
        (28..=102).filter(|&x| !row(x)).collect::<Vec<_>>()
    );
    assert!(
        (128..=202).all(row),
        "the second stroke is not continuous: {:?}",
        (128..=202).filter(|&x| !row(x)).collect::<Vec<_>>()
    );
    assert!(
        (106..=124).all(|x| !row(x)),
        "the lifted pen drew something in the gap"
    );
    println!("lifted pen: a gap between the two strokes");

    // A tap again clears the whole trail and leaves its own dot.
    touch(&session, 60, 140, 3);
    lift(&session, 8);
    for (x, y) in [(125, 110), (60, 60), (230, 160), (50, 175), (180, 30)] {
        assert!(
            !drawn_near(&session, x, y, 1, WHITE) && !near(bottom(&session, x, y), YELLOW),
            "the tap should have cleared ({x}, {y}): {:?}",
            bottom(&session, x, y)
        );
    }
    assert!(
        near(bottom(&session, 60, 140), YELLOW),
        "the new tap leaves a dot"
    );
    println!("tap: the trail is cleared and one dot is left");

    session.stop();
    let _ = session.wait(Duration::from_secs(10));
    let _ = std::fs::remove_dir_all(&tmp);
}
