//! The GBA test ROM's sound (`tools/test-rom`) on the real mGBA core: a steady tone, and a click
//! each time the key state changes, read from the audio ring the output would play.
//!
//! Needs the core: `scripts/fetch-cores.ps1`, or `EMUDOME_MGBA=<path of mgba_libretro>`.
//!
//! cargo test -p emudome-core --test audio_rom -- --ignored --nocapture

use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::time::Duration;

use emudome_core::input::{Button, Source};
use emudome_core::{Session, SessionOptions};

fn core_path() -> Option<PathBuf> {
    let candidates = [
        std::env::var("EMUDOME_MGBA").ok().map(PathBuf::from),
        Some(Path::new(env!("CARGO_MANIFEST_DIR")).join("../../cores/mgba_libretro.dll")),
    ];
    candidates.into_iter().flatten().find(|p| p.is_file())
}

/// Lets about `n` frames pass (the frame counter of the shared frame).
fn frames(session: &Session, n: u64) {
    let start = session.shared().frame.lock().seq;
    while session.shared().frame.lock().seq < start + n {
        std::thread::sleep(Duration::from_millis(2));
    }
}

/// What a window of the left channel holds: its root mean square (the mean taken out) and how
/// many times it crosses zero.
struct Window {
    rms: f64,
    crossings: usize,
    len: usize,
}

fn measure(left: &[f64]) -> Window {
    let mean = left.iter().sum::<f64>() / left.len().max(1) as f64;
    let centred: Vec<f64> = left.iter().map(|v| v - mean).collect();
    let rms = (centred.iter().map(|v| v * v).sum::<f64>() / centred.len().max(1) as f64).sqrt();
    let crossings = centred
        .windows(2)
        .filter(|w| (w[0] < 0.0) != (w[1] < 0.0))
        .count();
    Window {
        rms,
        crossings,
        len: centred.len(),
    }
}

#[test]
#[ignore = "needs the real mGBA core (scripts/fetch-cores.ps1 or EMUDOME_MGBA)"]
fn the_rom_plays_a_tone_and_clicks_on_a_key_change() {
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
    let audio = &session.shared().audio;
    let mut reader = audio.reader().expect("the audio reader is free");
    let mut left_of_next_frames = |session: &Session, n: u64| -> Vec<f64> {
        let mut left = Vec::new();
        for _ in 0..n {
            frames(session, 1);
            reader.begin(audio);
            while let Some([l, _]) = reader.pop_frame() {
                left.push(f64::from(l));
            }
        }
        left
    };

    // Start-up: the first key read clicks once. Let it die out, then listen to the tone alone.
    let _ = left_of_next_frames(&session, 30);
    // Read after the core is running: the session sets the ring's rate from the core's own.
    let rate = audio.sample_rate();
    let tone = measure(&left_of_next_frames(&session, 30));
    let hz = tone.crossings as f64 / 2.0 / (tone.len as f64 / rate);
    println!(
        "tone: rms {:.0}, {:.0} Hz over {} samples at {rate} Hz",
        tone.rms, hz, tone.len
    );
    assert!(tone.rms > 200.0, "the tone is silent: rms {}", tone.rms);
    assert!(
        (400.0..=480.0).contains(&hz),
        "the tone should be about 440 Hz, got {hz}"
    );

    // A key change clicks within a few frames: the noise raises the zero crossings far above
    // the tone's and the energy with them.
    for (what, pressed) in [("press", true), ("release", false)] {
        input.set(Source::Keyboard, Button::A, pressed);
        let after = measure(&left_of_next_frames(&session, 3));
        println!(
            "{what}: rms {:.0}, crossings per second {:.0}",
            after.rms,
            after.crossings as f64 / (after.len as f64 / rate)
        );
        assert!(
            after.crossings as f64 / (after.len as f64 / rate) > hz * 2.0 * 1.5,
            "{what}: no click in the samples"
        );
        assert!(
            after.rms > tone.rms * 1.3,
            "{what}: the click adds no energy"
        );
        let _ = left_of_next_frames(&session, 30);
    }

    // And it goes back to the tone alone, so a click is a click and not a lasting noise.
    let tail = measure(&left_of_next_frames(&session, 30));
    assert!(
        (tail.rms / tone.rms - 1.0).abs() < 0.3,
        "the tone changed: {} vs {}",
        tail.rms,
        tone.rms
    );

    drop(reader);
    session.stop();
    let _ = session.wait(Duration::from_secs(10));
    let _ = std::fs::remove_dir_all(&tmp);
}
