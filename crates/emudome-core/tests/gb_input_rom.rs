//! The Game Boy / Game Boy Color input test ROM (`tools/test-rom/gb`) on the real mGBA core, once
//! forced to the Game Boy model and once to the Game Boy Color: each key held alone lights its own
//! box and no other, the model blocks show the model the core chose, and the frame bar moves.
//!
//! Needs the core: `scripts/fetch-cores.ps1`, or `EMUDOME_MGBA=<path of mgba_libretro>`.
//!
//! cargo test -p emudome-core --test gb_input_rom -- --ignored --nocapture

use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::time::Duration;

use emudome_core::input::{Button, Source};
use emudome_core::{Session, SessionOptions};

/// A key's box: the tile x, y of its top left corner (3 x 3 tiles of 8 px), as
/// `tools/test-rom/gb/test.asm`, and the colour it takes held on a Game Boy Color (5-bit BGR).
const BOXES: [(Button, &str, u32, u32, u16); 8] = [
    (Button::A, "A", 16, 5, 0x001F),
    (Button::B, "B", 12, 8, 0x03FF),
    (Button::Select, "Select", 4, 14, 0x7FE0),
    (Button::Start, "Start", 9, 14, 0x03E0),
    (Button::Right, "Right", 6, 7, 0x7FFF),
    (Button::Left, "Left", 0, 7, 0x01FF),
    (Button::Up, "Up", 3, 4, 0x7C00),
    (Button::Down, "Down", 3, 10, 0x7C1F),
];
/// The ground, a released box and the bar on a Game Boy Color (5-bit BGR).
const CGB_GROUND: u16 = 0x2800;
const CGB_GREY: u16 = 0x4210;
const CGB_WHITE: u16 = 0x7FFF;
/// The shades of the Game Boy model: palette index 0 to 3 as the ROM sets BGP (`%11100100`),
/// as mGBA draws them with its default Game Boy colours (grayscale).
const DMG_WHITE: [u8; 3] = [0xF8, 0xF8, 0xF8];
const DMG_LIGHT: [u8; 3] = [0xA8, 0xA8, 0xA8];
const DMG_DARK: [u8; 3] = [0x58, 0x58, 0x58];
const DMG_BLACK: [u8; 3] = [0x00, 0x00, 0x00];
/// A pixel row inside the bar's tile row (row 17), and a pixel row inside the model blocks' (row 0).
const BAR_Y: u32 = 140;
const MODEL_Y: u32 = 4;
const BAR_LAP: u32 = 160;

fn rgb(c: u16) -> [u8; 3] {
    let ch = |v: u16| u8::try_from(u32::from(v & 31) * 255 / 31).unwrap_or(255);
    [ch(c), ch(c >> 5), ch(c >> 10)]
}

fn near(got: [u8; 4], want: [u8; 3]) -> bool {
    (0..3).all(|i| got[i].abs_diff(want[i]) <= 12)
}

fn pixel(session: &Session, x: u32, y: u32) -> [u8; 4] {
    let f = session.shared().frame.lock();
    assert_eq!(f.width, 160, "a Game Boy frame is 160 pixels wide");
    let i = ((y * f.width + x) * 4) as usize;
    [f.rgba[i], f.rgba[i + 1], f.rgba[i + 2], f.rgba[i + 3]]
}

/// The pixel at the centre of a key's box.
fn centre(session: &Session, tx: u32, ty: u32) -> [u8; 4] {
    pixel(session, tx * 8 + 12, ty * 8 + 12)
}

/// The bar's colour: white on a Game Boy Color, black on a Game Boy.
fn bar_width(session: &Session, colour: [u8; 3]) -> u32 {
    (0..BAR_LAP)
        .take_while(|&x| near(pixel(session, x, BAR_Y), colour))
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

/// Runs the ROM on the given mGBA model option and checks every key and the model blocks.
fn run(model: &str, colour: bool) {
    let core = core_path().expect("mgba_libretro not found: set EMUDOME_MGBA");
    let rom = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tools/test-rom/gb/emudome-test.gb");
    let tmp = std::env::temp_dir().join(format!(
        "emudome-gb-input-rom-{}-{}",
        std::process::id(),
        colour
    ));
    let (events, _rx) = mpsc::channel();
    let mut session = Session::start(
        SessionOptions {
            core_path: core,
            game_path: rom,
            game_file: None,
            system_dir: tmp.join("system"),
            save_dir: tmp.join("saves"),
            game: emudome_core::GameKey::parse("gb:1a2b3c4d").expect("key"),
            autosave_every: None,
            autosave_on_exit: false,
            resume_auto: false,
            app_version: "test".into(),
            core_options: vec![("mgba_gb_model".into(), model.into())],
            rewind_seconds: None,
            state_load_block: None,
            split: emudome_core::screens::Split::Whole,
            username: None,
            fast_audio: Default::default(),
            video: Default::default(),
        },
        events,
    )
    .expect("session starts");
    let input = &session.shared().input;
    frames(&session, 5);

    let (ground, released, bar) = if colour {
        (rgb(CGB_GROUND), rgb(CGB_GREY), rgb(CGB_WHITE))
    } else {
        (DMG_WHITE, DMG_LIGHT, DMG_BLACK)
    };
    let held = |colour_555: u16| if colour { rgb(colour_555) } else { DMG_DARK };

    // The model blocks (tiles 8 to 11 of row 0): the four palettes' colours, or light grey.
    for (i, x) in (8u32..12).enumerate() {
        let got = pixel(&session, x * 8 + 4, MODEL_Y);
        let want = if colour {
            held([0x001F, 0x03FF, 0x7FE0, 0x03E0][i])
        } else {
            DMG_LIGHT
        };
        assert!(
            near(got, want),
            "{model}: model block {i} is {got:?}, wanted {want:?}"
        );
    }
    let ground_px = pixel(&session, 2, 40);
    assert!(
        near(ground_px, ground),
        "{model}: ground is {ground_px:?}, wanted {ground:?}"
    );

    let check = |session: &Session, lit: Option<usize>, what: &str| {
        for (i, (_, name, tx, ty, key_colour)) in BOXES.iter().enumerate() {
            let want = if lit == Some(i) {
                held(*key_colour)
            } else {
                released
            };
            let got = centre(session, *tx, *ty);
            assert!(
                near(got, want),
                "{model}: {what}: box {name} is {got:?}, wanted {want:?}"
            );
        }
    };

    check(&session, None, "nothing pressed");
    for (i, (button, name, ..)) in BOXES.iter().enumerate() {
        input.set(Source::Keyboard, *button, true);
        frames(&session, 4);
        check(&session, Some(i), name);
        println!("{model}: key {name}: only its box is lit");
        input.set(Source::Keyboard, *button, false);
        frames(&session, 4);
    }
    check(&session, None, "all released");

    // The bar grows one column per frame: about 10 columns in 10 frames (it may have wrapped).
    let before = bar_width(&session, bar);
    frames(&session, 10);
    let after = bar_width(&session, bar);
    println!("{model}: frame bar: {before} then {after}");
    let moved = (after + BAR_LAP - before) % BAR_LAP;
    assert!(
        (8..=12).contains(&moved),
        "{model}: the frame bar should advance one column per frame, moved {moved} in 10"
    );

    session.stop();
    let _ = session.wait(Duration::from_secs(10));
    let _ = std::fs::remove_dir_all(&tmp);
}

#[test]
#[ignore = "needs the real mGBA core (scripts/fetch-cores.ps1 or EMUDOME_MGBA)"]
fn each_key_lights_only_its_own_box_as_game_boy() {
    run("Game Boy", false);
}

#[test]
#[ignore = "needs the real mGBA core (scripts/fetch-cores.ps1 or EMUDOME_MGBA)"]
fn each_key_lights_only_its_own_box_as_game_boy_color() {
    run("Game Boy Color", true);
}
