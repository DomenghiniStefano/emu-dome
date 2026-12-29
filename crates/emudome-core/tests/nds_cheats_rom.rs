//! Cheats on the real melonDS DS core with the DS test ROM (`tools/test-rom-nds`, Trello #413):
//! two Action Replay type-0 codes that write the L box's x, y in the ROM's `boxes` table (read by
//! the ARM9 every frame), sent the way the shell sends them (`cheats::enabled_codes`, then
//! `Command::SetCheats`), move the box from (8, 8) to (116, 88).
//!
//! melonDS runs the codes when the ARM7 takes the VBlank interrupt, as a real Action Replay
//! does: a program that never takes it (the test ROM before #413) gets no cheat at all.
//!
//! Needs the core: `scripts/fetch-cores.ps1`, or `EMUDOME_MELONDS=<path of melondsds_libretro>`.
//!
//! cargo test -p emudome-core --test nds_cheats_rom -- --ignored --nocapture

use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::time::Duration;

use emudome_core::bios;
use emudome_core::cheats::{self, Cheat};
use emudome_core::core_profile::{CoreId, Renderer};
use emudome_core::screens::ScreenId;
use emudome_core::{Command, Session, SessionOptions};

/// The released box's grey (0x4210) and the black where no box is.
const GREY: [u8; 3] = [132, 132, 132];
const BLACK: [u8; 3] = [0, 0, 0];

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

#[test]
#[ignore = "needs the real melonDS DS core (scripts/fetch-cores.ps1 or EMUDOME_MELONDS)"]
fn an_action_replay_code_moves_the_l_box_of_the_ds_test_rom() {
    let core_file = core_path().expect("melondsds_libretro not found: set EMUDOME_MELONDS");
    let rom =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tools/test-rom-nds/emudome-test.nds");
    let tmp = std::env::temp_dir().join(format!("emudome-nds-cheats-{}", std::process::id()));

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
    frames(&session, 20);

    // L's box at (8, 8), nothing at (116, 88).
    assert!(
        near(top(&session, 20, 20), GREY),
        "the L box starts at 8, 8"
    );
    assert!(
        near(top(&session, 128, 100), BLACK),
        "nothing is drawn at 116, 88 before the cheats"
    );

    // The two cheats of the card, as the user types them: x = 0x74 (116), y = 0x58 (88).
    let codes = cheats::enabled_codes(&[
        Cheat {
            name: "Sposta L".into(),
            code: "02000004 00000074".into(),
            enabled: true,
            format: Default::default(),
        },
        Cheat {
            name: "Sposta L2".into(),
            code: "02000008 00000058".into(),
            enabled: true,
            format: Default::default(),
        },
    ]);
    session.send(Command::SetCheats(codes));
    frames(&session, 10);
    for (x, y) in [(116, 88), (139, 111), (128, 100)] {
        let got = top(&session, x, y);
        assert!(
            near(got, GREY),
            "the L box is drawn at 116, 88: ({x}, {y}) is {got:?}"
        );
    }
    println!("two type-0 codes: the L box moved to 116, 88");

    session.stop();
    let _ = session.wait(Duration::from_secs(10));
    let _ = std::fs::remove_dir_all(&tmp);
}
