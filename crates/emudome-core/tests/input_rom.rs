//! The GBA input test ROM (`tools/test-rom`) on the real mGBA core: each key held alone lights
//! its own box and no other, keys a GBA does not have light nothing, and the frame bar moves.
//!
//! Needs the core: `scripts/fetch-cores.ps1`, or `EMUDOME_MGBA=<path of mgba_libretro>`.
//!
//! cargo test -p emudome-core --test input_rom -- --ignored --nocapture

use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::time::Duration;

use emudome_core::input::{Button, Source};
use emudome_core::{Session, SessionOptions};

/// Where each key's box is (x, y, 24 x 24) and the colour it takes, as `tools/test-rom/test.s`.
const BOXES: [(Button, &str, u32, u32, u16); 10] = [
    (Button::L, "L", 8, 8, 0x7E80),
    (Button::R, "R", 208, 8, 0x5014),
    (Button::Up, "Up", 36, 50, 0x7C00),
    (Button::Down, "Down", 36, 106, 0x7C1F),
    (Button::Left, "Left", 10, 78, 0x01FF),
    (Button::Right, "Right", 62, 78, 0x7FFF),
    (Button::Select, "Select", 90, 100, 0x7FE0),
    (Button::Start, "Start", 126, 100, 0x03E0),
    (Button::B, "B", 172, 100, 0x03FF),
    (Button::A, "A", 204, 76, 0x001F),
];
const GREY: u16 = 0x4210;
const BAR_Y: u32 = 150;

fn rgb(c: u16) -> [u8; 3] {
    let ch = |v: u16| u8::try_from(u32::from(v & 31) * 255 / 31).unwrap_or(255);
    [ch(c), ch(c >> 5), ch(c >> 10)]
}

fn near(got: [u8; 4], want: [u8; 3]) -> bool {
    (0..3).all(|i| got[i].abs_diff(want[i]) <= 12)
}

fn pixel(session: &Session, x: u32, y: u32) -> [u8; 4] {
    let f = session.shared().frame.lock();
    let i = ((y * f.width + x) * 4) as usize;
    [f.rgba[i], f.rgba[i + 1], f.rgba[i + 2], f.rgba[i + 3]]
}

/// The pixel at the centre of a key's box.
fn centre(session: &Session, x: u32, y: u32) -> [u8; 4] {
    pixel(session, x + 12, y + 12)
}

fn bar_width(session: &Session) -> u32 {
    (0..240)
        .take_while(|&x| near(pixel(session, x, BAR_Y), rgb(0x7FFF)))
        .count() as u32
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
        std::env::var("EMUDOME_MGBA").ok().map(PathBuf::from),
        Some(Path::new(env!("CARGO_MANIFEST_DIR")).join("../../cores/mgba_libretro.dll")),
    ];
    candidates.into_iter().flatten().find(|p| p.is_file())
}

#[test]
#[ignore = "needs the real mGBA core (scripts/fetch-cores.ps1 or EMUDOME_MGBA)"]
fn each_key_lights_only_its_own_box() {
    let core = core_path().expect("mgba_libretro not found: set EMUDOME_MGBA");
    let rom = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tools/test-rom/emudome-test.gba");
    let tmp = std::env::temp_dir().join(format!("emudome-input-rom-{}", std::process::id()));
    let (events, _rx) = mpsc::channel();
    let mut session = Session::start(
        SessionOptions {
            core_path: core,
            game_path: rom,
            game_file: None,
            system_dir: tmp.join("system"),
            save_dir: tmp.join("saves"),
            game: emudome_core::GameKey::parse("gba:1a2b3c4d").expect("key"),
            autosave_every: None,
            autosave_on_exit: false,
            autosave_keep: 3,
            quick_slot: 1,
            resume: emudome_core::Resume::Off,
            hold_until_shown: false,
            app_version: "test".into(),
            core_options: Vec::new(),
            rewind_seconds: None,
            state_load_block: None,
            split: emudome_core::screens::Split::Whole,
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
    frames(&session, 5);

    let check = |session: &Session, lit: Option<usize>, what: &str| {
        for (i, (_, name, x, y, colour)) in BOXES.iter().enumerate() {
            let want = if lit == Some(i) { *colour } else { GREY };
            let got = centre(session, *x, *y);
            assert!(
                near(got, rgb(want)),
                "{what}: box {name} is {got:?}, wanted {:?}",
                rgb(want)
            );
        }
    };

    check(&session, None, "nothing pressed");
    for (i, (button, name, ..)) in BOXES.iter().enumerate() {
        input.set(Source::Keyboard, *button, true);
        frames(&session, 4);
        check(&session, Some(i), name);
        println!("key {name}: only its box is lit");
        input.set(Source::Keyboard, *button, false);
        frames(&session, 4);
    }
    check(&session, None, "all released");

    // Keys a GBA has not got, and EmuDome's own modifier, light nothing.
    // (Not X, Y, L2, R2: mGBA reads them as turbo A, turbo B, L and R.)
    for button in [Button::L3, Button::R3] {
        input.set(Source::Keyboard, button, true);
        frames(&session, 4);
        check(&session, None, &format!("{button:?} held"));
        input.set(Source::Keyboard, button, false);
    }

    // The bar grows one column per frame: about 10 columns in 10 frames (it may have wrapped).
    let before = bar_width(&session);
    frames(&session, 10);
    let after = bar_width(&session);
    println!("frame bar: {before} then {after}");
    let moved = (after + 240 - before) % 240;
    assert!(
        (8..=12).contains(&moved),
        "the frame bar should advance one column per frame, moved {moved} in 10"
    );

    session.stop();
    let _ = session.wait(Duration::from_secs(10));
    let _ = std::fs::remove_dir_all(&tmp);
}
