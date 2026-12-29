//! The microphone on the real melonDS DS core with the DS test ROM (`tools/test-rom-nds`, Trello
//! #418): the ARM7 reads the touch controller's AUX input, where the DS wires its microphone, and
//! the top screen's bar (x 8..248, y 178..188) grows with the difference between the highest and
//! the lowest sample of a frame. `melonds_mic_input` `blow` and `noise` (with the button mode `always`, so
//! no key is needed) fill the bar, `silence` leaves it empty. With the button mode at the core's
//! default, `hold`, as EmuDome runs it (#419): blowing fills the bar only while the «Microfono»
//! action holds the core's microphone button (RetroPad L3, pressed by the shell:
//! `InputState::set_microphone`), and an L3 from the keyboard or a controller does nothing.
//!
//! Needs the core: `scripts/fetch-cores.ps1`, or `EMUDOME_MELONDS=<path of melondsds_libretro>`.
//! `EMUDOME_SHOT_OUT=<folder>` keeps a PNG of the top screen of each mode there, to look at.
//!
//! cargo test -p emudome-core --test nds_mic_rom -- --ignored --nocapture

use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::time::Duration;

use emudome_core::bios;
use emudome_core::core_profile::{CoreId, Renderer};
use emudome_core::screens::ScreenId;
use emudome_core::{Session, SessionOptions};

/// The bar's track on the top screen: left edge, row in the middle of it, width in pixels.
const BAR_X: u32 = 8;
const BAR_ROW: u32 = 183;
const BAR_W: u32 = 240;
/// The level's colour (azure), as `test.s`.
const AZURE: [u8; 3] = [0, 131, 255];

fn near(got: [u8; 4], want: [u8; 3]) -> bool {
    (0..3).all(|i| got[i].abs_diff(want[i]) <= 12)
}

/// The pixel (x, y) of the top screen.
fn top(session: &Session, x: u32, y: u32) -> [u8; 4] {
    let f = session.shared().frame.lock();
    let s = f
        .screens()
        .into_iter()
        .find(|s| s.id == ScreenId::Top)
        .expect("the frame has a top screen");
    let i = (((s.src.y + y) * f.width + s.src.x + x) * 4) as usize;
    [f.rgba[i], f.rgba[i + 1], f.rgba[i + 2], f.rgba[i + 3]]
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

/// The bar's length in pixels now.
fn bar(session: &Session) -> u32 {
    (0..BAR_W)
        .take_while(|dx| near(top(session, BAR_X + dx, BAR_ROW), AZURE))
        .count() as u32
}

/// The ROM run with `melonds_mic_input = mode` and the microphone button mode `always` (no key
/// needed); the bar over `n` frames: its length in pixels after each one.
fn run(mode: &str, n: u64, shot: &str) -> Vec<u32> {
    let mut seen = Vec::new();
    with_session(mode, Some("always"), shot, |session| {
        seen = bars(session, n);
    });
    seen
}

/// The bar's length after each of the next `n` frames.
fn bars(session: &Session, n: u64) -> Vec<u32> {
    (0..n)
        .map(|_| {
            frames(session, 1);
            bar(session)
        })
        .collect()
}

/// The ROM run with `melonds_mic_input = mode` and `melonds_mic_input_active = button` (`None`:
/// not sent, the core's default `hold`, as the shell runs it); `play` drives it after 30 frames.
fn with_session(mode: &str, button: Option<&str>, shot: &str, play: impl FnOnce(&Session)) {
    let core_file = core_path().expect("melondsds_libretro not found: set EMUDOME_MELONDS");
    let rom =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tools/test-rom-nds/emudome-test.nds");
    let tmp = std::env::temp_dir().join(format!("emudome-nds-mic-{mode}-{}", std::process::id()));

    // As the shell runs a DS game: the core's forced options and split, the core's own BIOS,
    // and what `audio.mic` sends (`settings::core_values::melondsds`).
    let core = CoreId::MelonDsDs;
    let profile = core.profile();
    let mut core_options = profile.forced_pairs(Renderer::Software);
    let plan = bios::plan(core, emudome_core::ConsoleId::Nds, &[], &|_| None);
    core_options.extend(
        plan.options
            .iter()
            .map(|(k, v)| ((*k).to_owned(), (*v).to_owned())),
    );
    core_options.push(("melonds_mic_input".to_owned(), mode.to_owned()));
    if let Some(button) = button {
        core_options.push(("melonds_mic_input_active".to_owned(), button.to_owned()));
    }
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
    frames(&session, 30);
    play(&session);
    if let Ok(out) = std::env::var("EMUDOME_SHOT_OUT") {
        let f = session.shared().frame.lock();
        let s = f
            .screens()
            .into_iter()
            .find(|s| s.id == ScreenId::Top)
            .expect("the frame has a top screen");
        let mut rgba = Vec::new();
        for y in 0..s.src.h {
            let i = (((s.src.y + y) * f.width + s.src.x) * 4) as usize;
            rgba.extend_from_slice(&f.rgba[i..i + (s.src.w * 4) as usize]);
        }
        std::fs::create_dir_all(&out).expect("the folder");
        std::fs::write(
            Path::new(&out).join(shot),
            emudome_core::rgba_png(s.src.w, s.src.h, &rgba).expect("a PNG"),
        )
        .expect("the PNG is written");
    }
    session.stop();
    let _ = session.wait(Duration::from_secs(10));
    let _ = std::fs::remove_dir_all(&tmp);
}

#[test]
#[ignore = "needs the real melonDS DS core (scripts/fetch-cores.ps1 or EMUDOME_MELONDS)"]
fn the_ds_test_rom_shows_the_microphone_level() {
    const FRAMES: u64 = 120;
    // Silence: a constant sample, so the bar stays empty in every frame.
    let silence = run("silence", FRAMES, "mic-silence.png");
    assert!(
        silence.iter().all(|&w| w == 0),
        "silence moved the bar: {silence:?}"
    );
    println!("melonds_mic_input = silence: the bar stays empty over {FRAMES} frames");

    // Blow and noise: the bar is well up in every frame (more than half of its track).
    for mode in ["blow", "noise"] {
        let seen = run(mode, FRAMES, &format!("mic-{mode}.png"));
        let least = seen.iter().copied().min().unwrap_or(0);
        assert!(
            least > BAR_W / 2,
            "{mode}: the bar fell to {least} px of {BAR_W}: {seen:?}"
        );
        println!("melonds_mic_input = {mode}: the bar is up in every frame, at least {least} px of {BAR_W}");
    }
}

#[test]
#[ignore = "needs the real melonDS DS core (scripts/fetch-cores.ps1 or EMUDOME_MELONDS)"]
fn with_the_cores_hold_mode_the_ds_hears_the_blow_only_while_the_microphone_is_held() {
    use emudome_core::input::{Button, Source};
    const FRAMES: u64 = 60;
    // Frames the bar may take to follow the button: the core switches its capture at the frame's
    // input poll, the ROM draws the level of the frame before.
    const SETTLE: u64 = 4;
    with_session("blow", None, "mic-hold.png", |session| {
        let input = &session.shared().input;
        let before = bars(session, FRAMES);
        assert!(
            before.iter().all(|&w| w == 0),
            "blow with no button moved the bar: {before:?}"
        );
        println!("hold, no button: the bar stays empty over {FRAMES} frames");

        // An L3 from the keyboard or a controller never reaches the core.
        input.set(Source::Keyboard, Button::L3, true);
        input.set(Source::Gamepad, Button::L3, true);
        let users = bars(session, FRAMES);
        input.set(Source::Keyboard, Button::L3, false);
        input.set(Source::Gamepad, Button::L3, false);
        assert!(
            users.iter().all(|&w| w == 0),
            "a user's L3 moved the bar: {users:?}"
        );
        println!("hold, L3 from the keyboard and a controller: the bar stays empty");

        assert!(input.set_microphone(true), "melonDS DS has a mic button");
        frames(session, SETTLE);
        let held = bars(session, FRAMES);
        let least = held.iter().copied().min().unwrap_or(0);
        assert!(
            least > BAR_W / 2,
            "the microphone held: the bar fell to {least} px of {BAR_W}: {held:?}"
        );
        println!("hold, microphone held: the bar is up in every frame, at least {least} px");

        assert!(input.set_microphone(false));
        frames(session, SETTLE);
        let after = bars(session, FRAMES);
        assert!(
            after.iter().all(|&w| w == 0),
            "the microphone let go: the bar still moves: {after:?}"
        );
        println!("hold, microphone let go: the bar is empty again");
    });
}
