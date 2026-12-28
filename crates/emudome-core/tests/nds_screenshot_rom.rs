//! Screenshots of a DS game «as shown» (Trello #297) on the real melonDS DS core, with the DS test
//! ROM (`tools/test-rom-nds`): the session's `Command::Screenshot` with the default layout writes
//! exactly the core's frame, and with other layouts the two screens composed in them at the
//! console's pixel scale; the pictures are the PNGs the user would find in the game's folder.
//!
//! Needs the core: `scripts/fetch-cores.ps1`, or `EMUDOME_MELONDS=<path of melondsds_libretro>`.
//! `EMUDOME_SHOT_OUT=<folder>` keeps a copy of each PNG there, named after its layout, to look at.
//!
//! cargo test -p emudome-core --test nds_screenshot_rom -- --ignored --nocapture

use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::time::Duration;

use emudome_core::bios;
use emudome_core::core_profile::{CoreId, Renderer};
use emudome_core::screens::{Arrangement, Layout, Rotation};
use emudome_core::screenshot::AsShown;
use emudome_core::{Command, Event, Session, SessionOptions};

fn core_path() -> Option<PathBuf> {
    let candidates = [
        std::env::var("EMUDOME_MELONDS").ok().map(PathBuf::from),
        Some(Path::new(env!("CARGO_MANIFEST_DIR")).join("../../cores/melondsds_libretro.dll")),
        Some(Path::new(env!("CARGO_MANIFEST_DIR")).join("../../cores/melondsds_libretro.so")),
    ];
    candidates.into_iter().flatten().find(|p| p.is_file())
}

fn frames(session: &Session, n: u64) {
    let start = session.shared().frame.lock().seq;
    while session.shared().frame.lock().seq < start + n {
        std::thread::sleep(Duration::from_millis(5));
    }
}

/// The PNG's size and RGBA pixels.
fn decode(path: &Path) -> (u32, u32, Vec<u8>) {
    let file = std::io::BufReader::new(std::fs::File::open(path).expect("the PNG is there"));
    let mut reader = png::Decoder::new(file).read_info().expect("a PNG");
    let mut buf = vec![0; reader.output_buffer_size().expect("a size")];
    let info = reader.next_frame(&mut buf).expect("pixels");
    buf.truncate(info.buffer_size());
    (info.width, info.height, buf)
}

#[test]
#[ignore = "needs the real melonDS DS core (scripts/fetch-cores.ps1 or EMUDOME_MELONDS)"]
fn a_ds_screenshot_is_the_picture_as_shown() {
    let core_file = core_path().expect("melondsds_libretro not found: set EMUDOME_MELONDS");
    let rom =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tools/test-rom-nds/emudome-test.nds");
    let tmp = std::env::temp_dir().join(format!("emudome-nds-shot-rom-{}", std::process::id()));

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

    let (events, rx) = mpsc::channel();
    let session = Session::start(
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
    frames(&session, 20);
    // Still, so the frame the shot takes is the one compared with.
    session.send(Command::SetPaused(true));
    std::thread::sleep(Duration::from_millis(200));

    let (fw, fh, frame) = {
        let f = session.shared().frame.lock();
        (f.width, f.height, f.rgba.as_ref().clone())
    };
    assert_eq!(
        (fw, fh),
        (256, 384),
        "the core's frame: two stacked screens"
    );

    let shoot = |name: &str, view: Option<AsShown>| -> (u32, u32, Vec<u8>) {
        session.send(Command::Screenshot(view));
        let path = loop {
            let event = rx.recv_timeout(Duration::from_secs(10)).expect("an event");
            if let Event::ScreenshotSaved { path } = event {
                break PathBuf::from(path);
            } else if let Event::Error { error } = event {
                panic!("{name}: {error:?}");
            }
        };
        if let Ok(out) = std::env::var("EMUDOME_SHOT_OUT") {
            let out = PathBuf::from(out);
            std::fs::create_dir_all(&out).expect("the output folder");
            std::fs::copy(&path, out.join(format!("{name}.png"))).expect("a copy");
        }
        decode(&path)
    };
    let shown = |layout: Layout| {
        Some(AsShown {
            layout,
            window: None,
        })
    };

    // The default layout: the core's frame itself, to the pixel.
    let (w, h, px) = shoot("default", shown(Layout::default()));
    assert_eq!((w, h), (256, 384));
    assert_eq!(px, frame, "the default layout is the core's frame");
    // No layout (a one-screen console, or none known): the same.
    let (w, h, px) = shoot("core-frame", None);
    assert_eq!((w, h, px), (256, 384, frame.clone()));

    // Side by side with a gap: 8 black columns between, the screens' own pixels either side.
    let side = Layout {
        arrangement: Arrangement::SideBySide,
        gap: 8,
        ..Layout::default()
    };
    let (w, h, px) = shoot("side-by-side-gap8", shown(side));
    assert_eq!((w, h), (256 + 8 + 256, 192));
    let at = |x: usize, y: usize| -> [u8; 4] {
        let i = (y * w as usize + x) * 4;
        [px[i], px[i + 1], px[i + 2], px[i + 3]]
    };
    let core_at = |x: usize, y: usize| -> [u8; 4] {
        let i = (y * 256 + x) * 4;
        [frame[i], frame[i + 1], frame[i + 2], frame[i + 3]]
    };
    for (x, y) in [(0, 0), (17, 40), (100, 100), (255, 191), (200, 5)] {
        assert_eq!(at(x, y), core_at(x, y), "top screen ({x}, {y})");
        assert_eq!(
            at(264 + x, y),
            core_at(x, 192 + y),
            "bottom screen ({x}, {y})"
        );
    }
    assert_eq!(at(260, 90), [0, 0, 0, 255], "the gap");

    // Swapped and turned a quarter: 192 wide of the bottom screen first, 256 high.
    let turned = Layout {
        swap: true,
        rotation: Rotation::Left,
        ..Layout::default()
    };
    let (w, h, _) = shoot("swapped-left", shown(turned));
    assert_eq!((w, h), (384, 256));

    // Big and small.
    let big = Layout {
        arrangement: Arrangement::BigSmall,
        ratio: 75,
        ..Layout::default()
    };
    let (w, h, _) = shoot("big-small", shown(big));
    assert_eq!((w, h), (256 + 85, 192));

    drop(session);
    let _ = std::fs::remove_dir_all(&tmp);
}
