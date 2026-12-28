//! The 3DS input test ROM (`tools/test-rom-3ds`) on the real Azahar core: each key held alone
//! lights its own box on the top screen and no other, the Circle Pad and the C-stick (the two
//! sticks the core reads) move their dots, and a stylus on the bottom screen (the shell's
//! pointer, mapped as the shell maps it) is read at the point touched, leaves a continuous trail
//! and a short tap clears it and leaves one dot.
//!
//! Needs the core: `./scripts/fetch-cores.ps1 -Cores azahar` (Azahar is not shipped: it is for
//! development builds, `cores.lock` `ship_debug`), or `EMUDOME_AZAHAR=<path of azahar_libretro>`.
//! It runs Azahar's software renderer and covers the input, the pointer, the mapping onto the
//! bottom screen and the core; not the Vulkan renderer, the webview or a phone.
//!
//! cargo test -p emudome-core --test n3ds_input_rom -- --ignored --nocapture

use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::time::Duration;

use emudome_core::bios;
use emudome_core::core_profile::{CoreId, Renderer};
use emudome_core::input::{Button, Source, Sticks};
use emudome_core::save_path::{PathLimits, PathUnit};
use emudome_core::screens::{self, ScreenId};
use emudome_core::{Session, SessionOptions};

/// Where each key's box is on the top screen (x, y, 24 x 24) and the colour it takes while held,
/// as `tools/test-rom-3ds/test.s` (RGB565). ZL and ZR are the RetroPad's L2 and R2.
const BOXES: [(Button, &str, u32, u32, u16); 14] = [
    (Button::L2, "ZL", 8, 8, 0x0614),
    (Button::L, "L", 40, 8, 0x051F),
    (Button::R, "R", 336, 8, 0xA11A),
    (Button::R2, "ZR", 368, 8, 0xFB1C),
    (Button::Up, "Up", 60, 148, 0x001F),
    (Button::Down, "Down", 60, 204, 0xF81F),
    (Button::Left, "Left", 32, 176, 0xFC00),
    (Button::Right, "Right", 88, 176, 0xFFFF),
    (Button::Select, "Select", 164, 204, 0x07FF),
    (Button::Start, "Start", 212, 204, 0x07E0),
    (Button::B, "B", 316, 204, 0xFFE0),
    (Button::A, "A", 344, 176, 0xF800),
    (Button::X, "X", 316, 148, 0xFE10),
    (Button::Y, "Y", 288, 176, 0x67F4),
];
const GREY: u16 = 0x4208;

/// The dials: the Circle Pad (white dot) and the C-stick (yellow dot), each centred here on the
/// top screen, with the dot's colour.
const CIRCLE_PAD: (u32, u32, [u8; 3]) = (72, 96, [255, 255, 255]);
const C_STICK: (u32, u32, [u8; 3]) = (328, 96, [255, 255, 0]);

/// The trail's dot, the tap's dot (square sides) and the backdrop where nothing is drawn.
const WHITE: [u8; 3] = [255, 255, 255];
const YELLOW: [u8; 3] = [255, 255, 0];
const BLACK: [u8; 3] = [0, 0, 0];

/// The bottom screen is 320 x 240.
const BOTTOM: (u32, u32) = (320, 240);

fn rgb565(c: u16) -> [u8; 3] {
    let ch = |v: u16, max: u32| u8::try_from(u32::from(v) * 255 / max).unwrap_or(255);
    [
        ch((c >> 11) & 31, 31),
        ch((c >> 5) & 63, 63),
        ch(c & 31, 31),
    ]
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
        std::env::var("EMUDOME_AZAHAR").ok().map(PathBuf::from),
        Some(Path::new(env!("CARGO_MANIFEST_DIR")).join("../../cores/azahar_libretro.dll")),
        Some(Path::new(env!("CARGO_MANIFEST_DIR")).join("../../cores/azahar_libretro.so")),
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
    (y.saturating_sub(reach)..=(y + reach).min(BOTTOM.1 - 1)).any(|py| {
        (x.saturating_sub(reach)..=(x + reach).min(BOTTOM.0 - 1))
            .any(|px| near(bottom(session, px, py), want))
    })
}

/// Where a dial's dot is on the top screen, relative to the dial's centre: the middle of the
/// pixels of the dot's colour within 45 pixels of it (the grey ring and mark are not that colour).
fn dot_offset(session: &Session, (cx, cy, colour): (u32, u32, [u8; 3])) -> Option<(f64, f64)> {
    let (mut sx, mut sy, mut n) = (0.0, 0.0, 0.0);
    for y in cy - 45..=cy + 45 {
        for x in cx - 45..=cx + 45 {
            if near(top(session, x, y), colour) {
                sx += f64::from(x);
                sy += f64::from(y);
                n += 1.0;
            }
        }
    }
    (n > 0.0).then(|| (sx / n - f64::from(cx), sy / n - f64::from(cy)))
}

#[test]
#[ignore = "needs the real Azahar core (scripts/fetch-cores.ps1 -Cores azahar or EMUDOME_AZAHAR)"]
fn the_3ds_test_rom_shows_every_key_the_sticks_and_the_stylus_trail() {
    let core_file = core_path().expect("azahar_libretro not found: set EMUDOME_AZAHAR");
    let rom =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tools/test-rom-3ds/emudome-test.3dsx");
    // Short: Azahar makes its own files up to 93 characters under the game's folder and aborts
    // the process past the system's limit (Trello #94).
    let tmp = std::env::temp_dir().join(format!("ed3-{}", std::process::id()));

    // As the shell runs a 3DS game on the software renderer: the core's forced options and split.
    let core = CoreId::Azahar;
    let profile = core.profile();
    let mut core_options = profile.forced_pairs(Renderer::Software);
    let plan = bios::plan(core, emudome_core::ConsoleId::N3ds, &[], &|_| None);
    core_options.extend(
        plan.options
            .iter()
            .map(|(k, v)| ((*k).to_owned(), (*v).to_owned())),
    );
    let game = emudome_core::library::identify(&rom)
        .expect("the ROM is identified")
        .id;
    let saves = tmp.join("saves");
    profile
        .check_save_dir(
            emudome_core::GameFiles::new(&saves, &game).dir(),
            PathLimits {
                dir: 247,
                file: 259,
                unit: PathUnit::Utf16,
            },
        )
        .expect("the scratch folder is short enough for Azahar's own files");

    let (events, _rx) = mpsc::channel();
    let mut session = Session::start(
        SessionOptions {
            core_path: core_file,
            game_path: rom,
            game_file: None,
            system_dir: bios::files::core_dir(&tmp.join("system"), core.name()),
            save_dir: saves,
            state_load_block: emudome_core::core_profile::state_load_block(
                core,
                Renderer::Software,
                &game,
            ),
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
            split: profile.split,
            username: None,
            fast_audio: Default::default(),
            video: Default::default(),
            // As the shell offers it (the desktop build of Azahar does not ask).
            vfs: emudome_core::core_profile::CoreId::Azahar.profile().vfs,
            sensors: emudome_core::input::SensorSet::NONE,
        },
        events,
    )
    .expect("session starts");
    let input = &session.shared().input;
    frames(&session, 30);

    // ---- the keys on the top screen
    let check_keys = |session: &Session, lit: Option<usize>, what: &str| {
        for (i, (_, name, x, y, colour)) in BOXES.iter().enumerate() {
            let want = if lit == Some(i) { *colour } else { GREY };
            let got = top(session, x + 12, y + 12);
            assert!(
                near(got, rgb565(want)),
                "{what}: box {name} is {got:?}, wanted {:?}",
                rgb565(want)
            );
        }
    };

    check_keys(&session, None, "nothing pressed");
    for (i, (button, name, ..)) in BOXES.iter().enumerate() {
        input.set(Source::Keyboard, *button, true);
        frames(&session, 4);
        check_keys(&session, Some(i), name);
        println!("key {name}: only its box is lit");
        input.set(Source::Keyboard, *button, false);
        frames(&session, 4);
    }
    check_keys(&session, None, "all released");

    // L3 is not tried: it is EmuDome's own modifier, which the shell's router never sends to a
    // core (`hotkeys::Router`), and Azahar maps it to something of its own.

    // ---- the Circle Pad (the left stick) and the C-stick (the right one): at rest the dot is at
    // the centre, and pushed to a side it goes that way (y grows downwards for the core, upwards
    // on the ROM's dial: the shell's «up» is the stick's negative y).
    let rest = |dial| dot_offset(&session, dial).expect("the dot is drawn");
    for (name, dial) in [("Circle Pad", CIRCLE_PAD), ("C-stick", C_STICK)] {
        let (dx, dy) = rest(dial);
        assert!(
            dx.abs() <= 2.0 && dy.abs() <= 2.0,
            "{name} at rest: the dot is at ({dx:.1}, {dy:.1})"
        );
    }
    let push = |left: bool, (x, y): (i16, i16)| {
        let stick = (x, y);
        input.set_sticks(if left {
            Sticks {
                left: stick,
                right: (0, 0),
            }
        } else {
            Sticks {
                left: (0, 0),
                right: stick,
            }
        });
        frames(&session, 6);
    };
    for (name, dial, left) in [
        ("Circle Pad", CIRCLE_PAD, true),
        ("C-stick", C_STICK, false),
    ] {
        for (what, value, want) in [
            ("left", (-32767, 0), (-1.0, 0.0)),
            ("right", (32767, 0), (1.0, 0.0)),
            ("up", (0, -32767), (0.0, -1.0)),
            ("down", (0, 32767), (0.0, 1.0)),
        ] {
            push(left, value);
            let (dx, dy) = rest(dial);
            println!("{name} {what}: the dot moved by ({dx:.1}, {dy:.1}) pixels");
            assert!(
                dx * want.0 >= 20.0 || want.0 == 0.0,
                "{name} {what}: the dot moved by ({dx:.1}, {dy:.1})"
            );
            assert!(
                dy * want.1 >= 20.0 || want.1 == 0.0,
                "{name} {what}: the dot moved by ({dx:.1}, {dy:.1})"
            );
            assert!(
                (want.0 != 0.0 || dx.abs() <= 3.0) && (want.1 != 0.0 || dy.abs() <= 3.0),
                "{name} {what}: the dot left its axis, ({dx:.1}, {dy:.1})"
            );
        }
        push(left, (0, 0));
        let (dx, dy) = rest(dial);
        assert!(
            dx.abs() <= 2.0 && dy.abs() <= 2.0,
            "{name} released: the dot is at ({dx:.1}, {dy:.1})"
        );
    }
    input.set_sticks(Sticks::default());
    frames(&session, 4);

    // ---- the stylus on the bottom screen
    // Nothing drawn yet: the backdrop is black, the 10 x 10 box in the corner blue (pen up).
    assert!(
        near(bottom(&session, 100, 100), BLACK),
        "the bottom screen should be blank at first, got {:?}",
        bottom(&session, 100, 100)
    );
    assert!(
        near(bottom(&session, 4, 4), rgb565(0x001F)),
        "the corner box should say the pen is up, got {:?}",
        bottom(&session, 4, 4)
    );

    // The corner box encodes the point the game reads (red = x / 10, green = y / 4, blue = 16),
    // seen where the trail does not reach.
    for (x, y) in [(100u32, 100u32), (200, 30), (30, 150)] {
        touch(&session, x, y, 8);
        let got = bottom(&session, 3, 3);
        let r5 = (u32::from(got[0]) * 31 + 127) / 255;
        let g6 = (u32::from(got[1]) * 63 + 127) / 255;
        let b5 = (u32::from(got[2]) * 31 + 127) / 255;
        assert!(
            r5.abs_diff(x / 10) <= 1 && g6.abs_diff(y / 4) <= 1 && b5 == 16,
            "touch ({x}, {y}): the game read x / 10 = {r5}, y / 4 = {g6}, blue {b5}; wanted {}, {}, 16",
            x / 10,
            y / 4
        );
        println!("touch ({x}, {y}): the game read the point");
    }
    lift(&session, 6);

    // A short tap clears the screen and leaves one yellow dot (9 x 9) where it was.
    touch(&session, 180, 30, 3);
    lift(&session, 8);
    assert!(
        near(bottom(&session, 100, 100), BLACK),
        "the screen is blank after the tap"
    );
    // The dot is the 9 x 9 square of yellow pixels, its middle where the stylus was (the core
    // reads the touch in its own whole units: one pixel of difference is allowed).
    let yellow: Vec<(u32, u32)> = (0..BOTTOM.1)
        .flat_map(|y| (0..BOTTOM.0).map(move |x| (x, y)))
        .filter(|&(x, y)| near(bottom(&session, x, y), YELLOW))
        .collect();
    let span = |f: fn(&(u32, u32)) -> u32| {
        let all = yellow.iter().map(f);
        (all.clone().min().unwrap_or(0), all.max().unwrap_or(0))
    };
    let ((x0, x1), (y0, y1)) = (span(|p| p.0), span(|p| p.1));
    println!(
        "tap dot: {} yellow pixels, x {x0}..{x1}, y {y0}..{y1}",
        yellow.len()
    );
    assert!(
        yellow.len() == 81 && x1 - x0 == 8 && y1 - y0 == 8,
        "the tap's dot should be one 9 x 9 square, got {} pixels in x {x0}..{x1}, y {y0}..{y1}",
        yellow.len()
    );
    assert!(
        (x0 + 4).abs_diff(180) <= 1 && (y0 + 4).abs_diff(30) <= 1,
        "the dot's middle is ({}, {}), the stylus was at (180, 30)",
        x0 + 4,
        y0 + 4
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
