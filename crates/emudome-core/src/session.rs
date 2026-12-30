//! A game in progress: emulation thread, frame pacing, commands.
//!
//! The emulation thread runs an [`emu_loop::EmuLoop`] on a [`Core`] (the libretro one,
//! [`libretro`], or a fake in the tests); it serializes, the writes go to the session's I/O
//! worker ([`io`]).

mod emu_loop;
mod io;
mod libretro;

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, SendError, Sender};
use std::sync::Arc;
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use anyhow::{Context, Result};
use libretro_sys::retro_system_av_info;
use parking_lot::Mutex;

pub use emu_loop::{Core, CoreInfo};

use crate::audio::AudioRing;
use crate::close_flow::ExitStep;
use crate::core::{GameFiles, StartError};
use crate::error::ErrorCode;
use crate::frame::Frame;
use crate::input::InputState;
use crate::speed_audio::FastAudio;

/// Emulation speed.
#[derive(Debug, Clone, Copy, PartialEq, serde::Serialize, serde::Deserialize)]
#[serde(tag = "kind", content = "value", rename_all = "lowercase")]
pub enum Speed {
    /// Multiplier of the original speed (1.0 = normal).
    Factor(f32),
    /// As fast as possible.
    Max,
}

impl Speed {
    /// A speed option of the settings (`speed.ffval`, `speed.slow`, `speed.spstart`): `max`, or
    /// a positive factor such as `0.5` or `4`. `None` for anything else.
    pub fn from_option(id: &str) -> Option<Self> {
        if id == "max" {
            return Some(Speed::Max);
        }
        id.parse::<f32>()
            .ok()
            .filter(|f| f.is_finite() && *f > 0.0)
            .map(Speed::Factor)
    }

    fn is_normal(self) -> bool {
        matches!(self, Speed::Factor(f) if (f - 1.0).abs() < f32::EPSILON)
    }
}

/// What closing the game saves besides the in-game save (`.sav`), which is written whatever this
/// says but for [`ExitSave::Nothing`]: an automatic save only as `saves.autoexit` says, the game's
/// quick slot only for «Salva e chiudi»; nothing else.
#[derive(
    Debug, Clone, Copy, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize, ts_rs::TS,
)]
#[serde(rename_all = "camelCase")]
pub enum ExitSave {
    /// One automatic save as `saves.autoexit` says (off by default): every way out but the quick
    /// menu's «Chiudi il gioco».
    #[default]
    Setting,
    /// The game's quick slot, with its thumbnail and record, and no automatic save: «Salva e
    /// chiudi», a save of the user's, so the next open resumes from it.
    QuickSlot,
    /// No state at all, `saves.autoexit` on included: «Chiudi senza salvare». The next open
    /// resumes from the newest save there is.
    Skip,
    /// EmuDome writes nothing, not the in-game save either, `saves.autoexit` on included:
    /// «Riprendere da dove eri?» answered with «Torna alla libreria», before anything was played.
    /// The core still unloads, and a core that keeps files of its own may write them then.
    Nothing,
}

impl ExitSave {
    /// Whether an automatic save is written, given `saves.autoexit`.
    pub fn writes_auto(self, autoexit: bool) -> bool {
        match self {
            ExitSave::Setting => autoexit,
            ExitSave::QuickSlot | ExitSave::Skip | ExitSave::Nothing => false,
        }
    }
}

#[derive(Debug)]
pub enum Command {
    SetSpeed(Speed),
    SetPaused(bool),
    SaveState(u8),
    LoadState(u8),
    /// «Annulla il caricamento» (`saves.undo`): back to the state from before the last load.
    UndoLoad,
    /// «Salvato nello slot N · Annulla»: the slot of the last save gets back what it held.
    UndoSave,
    /// The user moved the game's quick slot (shortcuts, «Rendi rapido»): recorded in its
    /// folder by the I/O worker, clamped to the quick slots ([`crate::quick_slot`]).
    SetQuickSlot(u8),
    /// Changes a core option (`GET_VARIABLE` key and value) while the game runs.
    SetCoreOption {
        key: String,
        value: String,
    },
    Reset,
    /// The game's cheats become these codes, in the core's form ([`crate::cheats::enabled_codes`]):
    /// sent at the start and at every change; empty clears them. Nothing happens on a core
    /// without cheats.
    SetCheats(Vec<String>),
    /// Rewind on (held, or toggled with `a11y.toggle`) or off. With `speed.rew` off, or nothing
    /// recorded yet, the game only stays on its picture until it is released.
    Rewind(bool),
    /// `speed.rew` / `speed.rewlen` changed: seconds to keep, `None` = rewind off.
    SetRewindLength(Option<u32>),
    /// The pause's «Torna indietro» (#381): while paused, the game shows the moment this many
    /// seconds before the pause (0: the pause itself), nothing dropped. Resuming goes on from the
    /// moment shown and drops the newer ones; closing, a flush, a load or a reset first go back
    /// to the pause's own moment.
    Scrub(f64),
    /// `audio.ff` changed: what the audio does at speeds other than 1×.
    SetFastAudio(FastAudio),
    /// `saves.autoq` changed: the automatic save's period from now on, `None` = never. Counted
    /// from the last automatic save (or the start).
    SetAutosave(Option<Duration>),
    /// Saves the frame on screen as a PNG next to the saves ([`crate::screenshot`]). Given the
    /// layout on screen, a two-screen console's is saved as shown ([`crate::screenshot::picture`]);
    /// `None`: the core's frame as it is.
    Screenshot(Option<crate::screenshot::AsShown>),
    /// Writes what closing would, without closing: the in-game save, and the auto quick save
    /// when `saves.autoexit` is on (Android going to the background, where the process may be
    /// killed without another word). The sender, when given, is told once those writes are
    /// done (failed ones included: they are events of their own), so what is on the disk can
    /// go on (the Drive push while the game runs); dropped unanswered if the session ends first.
    Flush(Option<std::sync::mpsc::Sender<()>>),
    /// Ends the session: the in-game save, and the auto quick save as [`ExitSave`] says.
    Stop(ExitSave),
}

/// Events the emulation thread sends to the shell.
#[derive(Debug, Clone, serde::Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Event {
    Started {
        core: String,
        game: String,
        fps: f64,
        width: u32,
        height: u32,
    },
    StateSaved {
        slot: u8,
    },
    /// `resumed` is true only for the load the session makes at its start
    /// ([`SessionOptions::resume`]), false for every load asked later.
    StateLoaded {
        slot: u8,
        resumed: bool,
    },
    /// Sent after `StateLoaded` when the state's record holds the lid it was saved with: the
    /// shell closes or opens the lid to match (a core does not keep it in its states).
    StateLid {
        closed: bool,
    },
    /// The last load was undone.
    LoadUndone,
    /// The last save was undone: `slot` holds what it held before.
    SaveUndone {
        slot: u8,
    },
    /// G13 «Screenshot salvato»: `path` is the PNG written.
    ScreenshotSaved {
        path: String,
    },
    /// Rewind started (`on`) or ended: sent once per change, when the loop's rewind really
    /// switches (a repeated or refused request sends nothing). The interface's HUD shows it.
    Rewinding {
        on: bool,
    },
    Error {
        error: ErrorCode,
    },
    Stopped,
}

/// The first automatic save («Salvataggio automatico», `auto.state`): EmuDome's own, written
/// periodically (`saves.autoq`) and on close only with `saves.autoexit`, in turn with the other
/// members of [`AUTO_SLOTS`].
pub const AUTO_SLOT: u8 = 0;

/// The most automatic saves kept in turn (`saves.autokeep`).
pub const AUTO_KEEP_MAX: u8 = 5;

/// The automatic saves' slots, the rotation's members in order: [`AUTO_SLOT`], then `100 + k`
/// for member k (`auto-k.state`), out of the user's slots' range.
pub const AUTO_SLOTS: [u8; AUTO_KEEP_MAX as usize] = [AUTO_SLOT, 102, 103, 104, 105];

/// Whether `slot` is one of EmuDome's automatic saves, not a slot of the user's.
pub fn is_auto(slot: u8) -> bool {
    AUTO_SLOTS.contains(&slot)
}

/// Statistics read by the interface (about once a second).
#[derive(Debug, Clone, Default)]
pub struct Stats {
    pub av_info: retro_system_av_info,
    pub speed: Option<Speed>,
    pub paused: bool,
    /// Frames emulated in the last second.
    pub emu_fps: f64,
    /// The speed `emu_fps` was measured at: `None` from a change of speed until the first second
    /// at the new one has run, so a rate is never read against a speed it was not measured at.
    pub fps_speed: Option<Speed>,
    /// Frames emulated since the start: a watchdog sees a core that stopped answering.
    pub frames: u64,
    /// When the auto quick save was last written in this session.
    pub auto_saved_at: Option<std::time::SystemTime>,
    /// Rewind is playing back.
    pub rewinding: bool,
    /// States the rewind buffer holds, and their bytes.
    pub rewind_states: usize,
    pub rewind_bytes: usize,
    /// Seconds of play the rewind buffer goes back (what «Torna indietro» can reach).
    pub rewind_seconds: f64,
    /// The game moved since the user's last quick save or quick load (any slot), or since it
    /// opened if none: a frame ran (rewinding included), the game was reset, or a save or load
    /// was undone. The auto quick save the app writes by itself does not clear it, and a quick
    /// save whose write failed sets it again. The quick menu's «Chiudi il gioco» asks first
    /// while it is set.
    pub unsaved: bool,
}

impl Stats {
    /// The speed the game reaches, as a factor of 1× (`emu_fps` over the core's rate), measured
    /// at the speed it runs at now: `None` before a second at it has run, while paused, or with no
    /// rate from the core (#256: the HUD names it when the game stays well under the one asked).
    pub fn measured_speed(&self) -> Option<f64> {
        let target = self.av_info.timing.fps;
        let current = self.fps_speed.is_some() && self.fps_speed == self.speed;
        (current && !self.paused && target > 0.0).then(|| self.emu_fps / target)
    }
}

/// State shared by emulation, renderer, audio and interface.
#[derive(Default)]
pub struct Shared {
    pub frame: Mutex<Frame>,
    /// The audio queue: lock-free between the emulation thread and the audio output.
    pub audio: AudioRing,
    pub input: InputState,
    /// What the core asked its controller to do (`GET_RUMBLE_INTERFACE`), lock-free: the core's
    /// callback writes it, the controller thread carries it to the pad ([`crate::rumble`]).
    pub rumble: crate::rumble::Rumble,
    pub stats: Mutex<Stats>,
    /// The lid as the shell has it, recorded beside every state ([`crate::lid::LidState`]).
    pub lid: crate::lid::LidState,
    /// «Muto» in the quick menu: the audio output plays silence for this game.
    pub muted: std::sync::atomic::AtomicBool,
    /// The options the core declared (empty until it does), sorted by key.
    pub core_options: Mutex<Vec<CoreOptionInfo>>,
    /// What the core said its states cannot do (`SET_SERIALIZATION_QUIRKS`,
    /// `RETRO_SERIALIZATION_QUIRK_*` bits); 0 until it says.
    pub serialization_quirks: std::sync::atomic::AtomicU64,
    /// The core's memory map (`SET_MEMORY_MAPS`, [`crate::memory_map`]), empty until it sends
    /// one; its addresses are the core's, valid only while this session's core is loaded.
    pub memory_map: Mutex<Vec<crate::memory_map::MemoryRegion>>,
    /// The emulation thread's work per frame in µs (commands, `retro_run`, rewind, saves; not
    /// the pacing sleep), recorded only while `Some`: the headless example's `--timing`.
    pub frame_times: Mutex<Option<Vec<u32>>>,
    /// Woken at each new frame: the native renderer registers here and presents only when
    /// something changed (Trello #79).
    pub frame_wake: Mutex<Option<Arc<crate::video_sink::Wake>>>,
    /// This session's save writes in progress ([`Writing`]): closing waits while one is
    /// ([`Session::close`]).
    pub(crate) writing: AtomicUsize,
    /// The exit writes started by the ending session, in order, until the close flow takes them
    /// ([`Session::take_exit_steps`]).
    pub(crate) exit_steps: Mutex<Vec<ExitStep>>,
    /// The core keeps the game's save itself and writes it as it unloads
    /// ([`Session::saves_on_unload`]).
    pub(crate) saves_on_unload: AtomicBool,
    /// The last write of the in-game save failed: said once until one succeeds.
    pub(crate) sram_failing: AtomicBool,
    /// A write of the in-game save failed: the emulation thread has it written again.
    pub(crate) sram_retry: AtomicBool,
}

/// A save write in progress, counted in [`Shared::writing`] while this lives: its end, an error
/// or a panic included.
pub(crate) struct Writing<'a>(&'a AtomicUsize);

impl<'a> Writing<'a> {
    pub(crate) fn start(gauge: &'a AtomicUsize) -> Self {
        gauge.fetch_add(1, Ordering::SeqCst);
        Self(gauge)
    }
}

impl Drop for Writing<'_> {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::SeqCst);
    }
}

/// One option as the running core declares it (`SET_VARIABLES` / `SET_CORE_OPTIONS*`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CoreOptionInfo {
    pub key: String,
    /// The core's own label, in English (not for the interface: it shows `settings.*` texts).
    pub label: String,
    /// Accepted values, in the core's order (empty = any).
    pub values: Vec<String>,
    pub default: String,
}

/// The quick save a session loads right after the game starts, before the first frame: the
/// start's own load, said as [`Event::StateLoaded`] with `resumed`, undoable like any load.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Resume {
    /// None: the game starts from its in-game save.
    Off,
    /// The newest save of all, automatic or the user's (`saves.resume` = always,
    /// [`crate::saves::newest_slot`]); none when there is no save.
    Newest,
    /// This quick save, picked by the user to start from (the library's «Riprendi», V03 «Apri
    /// il gioco e carica»): it wins over `saves.resume`.
    Slot(u8),
    /// None yet: the interface asks «Riprendere da dove eri?» (`saves.resume` = ask). Until the
    /// first unpause the game is only its start, so no exit or flush writes an automatic save
    /// (one would rotate over the user's progress); the in-game save is written as always.
    Ask,
}

pub struct SessionOptions {
    pub core_path: PathBuf,
    pub game_path: PathBuf,
    /// Where the game's bytes are read from when not by opening `game_path`: an Android document
    /// read through its descriptor, whose `game_path` names it (extension, title) but may not
    /// open again. `None`: `game_path` is opened.
    pub game_file: Option<GameReader>,
    /// Folder of the BIOS and system files (empty is fine: the cores have replacements).
    pub system_dir: PathBuf,
    /// The saves root: the game's own files are in its folder under it ([`GameFiles`]), which is
    /// also the core's save directory.
    pub save_dir: PathBuf,
    /// The game's one identity: names its saves.
    pub game: crate::GameKey,
    /// An automatic save this often while the game runs (`saves.autoq`; None = never).
    pub autosave_every: Option<Duration>,
    /// How many automatic saves are kept in turn (`saves.autokeep`, 1 to [`AUTO_KEEP_MAX`]).
    pub autosave_keep: u8,
    /// An automatic save when the game closes (`saves.autoexit`).
    pub autosave_on_exit: bool,
    /// The game's quick slot at the start ([`crate::quick_slot::restore`]): what «Salva e
    /// chiudi» writes ([`ExitSave::QuickSlot`]) unless the user moves it.
    pub quick_slot: u8,
    /// What the session loads right after the game starts ([`Resume`]).
    pub resume: Resume,
    /// Held until the first unpause, whatever [`SessionOptions::resume`] says: the shell keeps the
    /// game paused behind its opening scene and lets it go once the game is on screen. Until then
    /// no exit, flush or timer writes an automatic save (the game was never seen, and one would
    /// become the newest save over the user's progress); the in-game save is written as always.
    /// [`Resume::Ask`] holds the same way on its own.
    pub hold_until_shown: bool,
    /// EmuDome's version, recorded beside every quick save with the core's
    /// ([`crate::saves::SlotMeta`]).
    pub app_version: String,
    /// Core options the shell chooses (`GET_VARIABLE` key and value, e.g.
    /// `citra_graphics_api` = `Software`). A value the core does not accept falls back to
    /// the core's default; a key not listed answers the core's default.
    pub core_options: Vec<(String, String)>,
    /// Rewind (`speed.rew`): the seconds to keep (`speed.rewlen`), `None` = off.
    pub rewind_seconds: Option<u32>,
    /// Why loading states would crash this game's core
    /// ([`crate::core_profile::state_load_block`]): then every load (quick loads,
    /// the start's [`SessionOptions::resume`], [`Command::UndoLoad`]) and rewind are refused with
    /// `stateLoadUnsupported` and never reach the core, and nothing is recorded for rewind; the
    /// core options it forces win over [`SessionOptions::core_options`]
    /// ([`crate::core_profile::StateLoadBlock::forced_options`]). `None`: loads work.
    pub state_load_block: Option<crate::core_profile::StateLoadBlock>,
    /// How the core lays its screens out in the frame ([`crate::screens::Split`]): whole for
    /// one-screen consoles, [`crate::nds::SPLIT`] for melonDS DS with its forced options.
    pub split: crate::screens::Split,
    /// The user's name for the console, answered to `GET_USERNAME` (`consoles.dsname`; melonDS
    /// DS writes it in the DS firmware). `None`: unanswered, the core guesses (the OS user).
    pub username: Option<String>,
    /// The audio at speeds other than 1× (`audio.ff`).
    pub fast_audio: FastAudio,
    /// Where the frames go and how hardware rendering is answered; default: today's (RGBA8 in
    /// [`Shared::frame`], hardware rendering refused).
    pub video: VideoSetup,
    /// Offer the core libretro's VFS interface ([`crate::vfs`]; the core's profile's
    /// [`crate::core_profile::CoreProfile::vfs`]). A core that takes it reads a
    /// [`SessionOptions::game_file`] through it, never by opening `game_path`.
    pub vfs: bool,
    /// The sensors the shell can feed ([`crate::tilt::sensors_for`] of `pad.gyro`), set before the
    /// core runs: it asks once while loading, and keeps its own fallback after a refusal.
    pub sensors: crate::input::SensorSet,
}

/// The game as an open file ([`SessionOptions::game_file`]).
pub struct GameReader {
    /// The bytes, read at an offset (a duplicate of an Android document's descriptor).
    pub source: std::sync::Arc<dyn crate::vfs::ReadAt>,
    /// Whether `game_path` opens the same file: a core that opens the game by itself
    /// (`need_fullpath`) and did not take the VFS interface is refused without it
    /// ([`crate::StartError::GameNeedsPath`]).
    pub path_opens: bool,
}

/// The session's video seam ([`crate::video_sink`], [`crate::hw_render`]); `None` = the default.
#[derive(Default)]
pub struct VideoSetup {
    /// Makes the sink once the session's [`Shared`] exists (a GPU sink keeps its frame filled).
    pub sink: Option<SinkFactory>,
    pub hw_render: Option<Box<dyn crate::hw_render::HwRenderHandler>>,
}

/// See [`VideoSetup::sink`].
pub type SinkFactory =
    Box<dyn FnOnce(&Arc<Shared>) -> Box<dyn crate::video_sink::VideoSink> + Send>;

/// One quick save slot of a game, for the quick menu (G07).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SlotInfo {
    pub slot: u8,
    /// When the slot was written; None = empty.
    pub saved_at: Option<std::time::SystemTime>,
    /// The thumbnail file, when there is one.
    pub thumb: Option<PathBuf>,
}

/// The slots of a game for the quick menu: its newest automatic save first ([`AUTO_SLOT`],
/// empty, when it has none), slots `1..=count`, then its older automatic saves, newest first.
/// The menu's first tiles stay «Automatico» and the user's slots.
pub fn slot_infos(save_dir: &std::path::Path, game: &crate::GameKey, count: u8) -> Vec<SlotInfo> {
    let files = GameFiles::new(save_dir, game);
    let mut autos: Vec<(u64, u8)> = AUTO_SLOTS
        .into_iter()
        .filter_map(|slot| Some((crate::saves::saved_at(&files, slot)?, slot)))
        .collect();
    autos.sort_by(|a, b| b.cmp(a));
    let newest = autos.first().map_or(AUTO_SLOT, |(_, slot)| *slot);
    std::iter::once(newest)
        .chain(1..=count)
        .chain(autos.into_iter().skip(1).map(|(_, slot)| slot))
        .map(|slot| {
            // The record's time, not the file's: a save pulled from Drive is not newer for it.
            let saved_at = crate::saves::saved_at(&files, slot)
                .map(|ms| std::time::UNIX_EPOCH + Duration::from_millis(ms));
            let thumb = files.thumb(slot);
            SlotInfo {
                slot,
                saved_at,
                thumb: (saved_at.is_some() && thumb.is_file()).then_some(thumb),
            }
        })
        .collect()
}

/// Every file the emulation thread writes goes through here, atomically
/// ([`crate::write_atomic`]). Once the session is dead (let go because it stopped answering,
/// [`Session::abandon`]) nothing is written any more: its files may belong to a newer session.
struct Writer<'a> {
    files: &'a GameFiles,
    dead: &'a AtomicBool,
    /// [`Shared::writing`].
    writing: &'a AtomicUsize,
}

impl Writer<'_> {
    fn alive(&self) -> bool {
        !self.dead.load(Ordering::SeqCst)
    }

    /// Counts a write in progress until dropped ([`Shared::writing`]).
    fn guard(&self) -> Writing<'_> {
        Writing::start(self.writing)
    }

    /// `write_atomic`, counted while in progress.
    fn write(&self, path: &Path, bytes: &[u8]) -> std::io::Result<()> {
        let _writing = self.guard();
        crate::write_atomic(path, bytes)
    }

    /// The in-game save (`.sav`). A failure is logged and returned: the next flush tries again,
    /// and closing the game reports it ([`Session::wait`]).
    fn sram(&self, core: &impl Core) -> Result<(), ErrorCode> {
        match core.sram() {
            Some(ram) => self.sram_bytes(ram),
            None => Ok(()),
        }
    }

    /// [`Self::sram`] from bytes already copied out of the core (the I/O worker).
    fn sram_bytes(&self, ram: &[u8]) -> Result<(), ErrorCode> {
        if !self.alive() {
            return Ok(());
        }
        if let Err(e) = self.write(&self.files.sram, ram) {
            log::warn!("game save not written: {e}");
            return Err(ErrorCode::SaveFileFailed {
                cause: crate::IoCause::of(&e),
            });
        }
        Ok(())
    }

    /// The state of the game into `slot`. `Ok(false)`: not written, the session is dead.
    fn state(&self, core: &impl Core, slot: u8) -> Result<bool> {
        let data = core.serialize()?;
        self.state_bytes(slot, &data)
    }

    /// [`Self::state`] from a state already serialized (the I/O worker).
    fn state_bytes(&self, slot: u8, data: &[u8]) -> Result<bool> {
        if !self.alive() {
            return Ok(false);
        }
        self.write(&self.files.slot(slot), data)
            .context("cannot write the slot")?;
        Ok(true)
    }

    /// The thumbnail of a slot from the frame on screen (failures only logged: a slot without a
    /// picture still loads).
    fn thumb(&self, slot: u8, shared: &Shared) {
        // Encoded from a clone (the pixels' `Arc`): the lock is not held while encoding.
        let frame = shared.frame.lock().clone();
        self.thumb_of(slot, &frame);
    }

    /// [`Self::thumb`] from a frame taken when the save was asked for.
    fn thumb_of(&self, slot: u8, frame: &Frame) {
        let png = frame.to_png();
        match png {
            Ok(bytes) if self.alive() => {
                if let Err(e) = self.write(&self.files.thumb(slot), &bytes) {
                    log::warn!("slot {slot} thumbnail not written: {e}");
                }
            }
            Ok(_) => {}
            Err(e) => log::warn!("slot {slot} thumbnail not encoded: {e}"),
        }
    }
}

/// Closing the game (and [`Command::Flush`]): the in-game save first, the smallest and the one
/// that matters most, then the state `slot` when one is to be written ([`ExitSave`]). Both are
/// tried; the first failure is returned.
fn write_on_exit<C: Core>(
    core: &C,
    writer: &Writer<'_>,
    slot: Option<u8>,
    save_state: impl FnOnce(&C, u8) -> Result<(), ErrorCode>,
) -> Result<(), ErrorCode> {
    let sram = writer.sram(core);
    let state = match slot {
        Some(slot) => save_state(core, slot),
        None => Ok(()),
    };
    sram.and(state)
}

/// The emulation thread's events: dropped once the session is dead, so a game that was let go
/// never speaks over the next one.
#[derive(Clone)]
struct Outbox {
    tx: Sender<Event>,
    dead: Arc<AtomicBool>,
}

impl Outbox {
    fn send(&self, event: Event) -> Result<(), SendError<Event>> {
        if self.dead.load(Ordering::SeqCst) {
            return Ok(());
        }
        self.tx.send(event)
    }
}

/// How long closing a game waits for its thread (item 5 of Trello #69) before the close flow asks
/// «Aspetta / Chiudi comunque», and how long [`Session::close`] waits with no save write in
/// progress (`Shared::writing`) before letting the thread go as stuck: short enough that a stuck
/// core does not hang the window.
pub const CLOSE_TIMEOUT: Duration = Duration::from_secs(10);

/// The most [`Session::close`] waits while a save write is in progress: a disk under load took
/// over 30 s once for a close that takes under 0.1 s idle (measured in #477), so four times that;
/// past it a disk that never answers is let go rather than holding the app's exit forever.
const CLOSE_CEILING: Duration = Duration::from_secs(120);

/// How often [`Session::close`] looks whether a save write is in progress.
const CLOSE_POLL: Duration = Duration::from_millis(100);

/// How closing a session ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Closed {
    /// The thread ended: its exit writes are done.
    Joined,
    /// The thread did not end in time and was let go: the session is dead (it writes nothing
    /// more) and its core is refused until EmuDome restarts ([`core_needs_restart`]).
    Abandoned,
}

/// Cores whose library a thread that was let go may still be inside. The OS hands back the same
/// loaded module for the same file, so a new game on it would share its globals with that thread.
static CORES_NEEDING_RESTART: Mutex<Vec<PathBuf>> = parking_lot::const_mutex(Vec::new());

/// The key of a core file: the OS identifies a loaded module by its full path.
fn core_key(core_path: &Path) -> PathBuf {
    std::fs::canonicalize(core_path).unwrap_or_else(|_| core_path.to_path_buf())
}

/// Whether a game on this core was let go in this run of the app: the core cannot be used again
/// until EmuDome restarts (`coreNeedsRestart`).
pub fn core_needs_restart(core_path: &Path) -> bool {
    CORES_NEEDING_RESTART.lock().contains(&core_key(core_path))
}

/// Whether any game was let go in this run of the app: its thread may still write into the saves
/// (the saves' folder does not move then, `savesMoveNeedsRestart`).
pub fn any_core_let_go() -> bool {
    !CORES_NEEDING_RESTART.lock().is_empty()
}

fn mark_core_needs_restart(core_path: &Path) {
    let key = core_key(core_path);
    let mut cores = CORES_NEEDING_RESTART.lock();
    if !cores.contains(&key) {
        cores.push(key);
    }
}

/// The save a game resumes from: its newest, automatic or the user's ([`crate::saves::newest_slot`]).
pub fn newest_save(save_dir: &std::path::Path, game: &crate::GameKey) -> Option<u8> {
    crate::saves::newest_slot(&GameFiles::new(save_dir, game))
}

/// What the emulation thread reports when it ends: its exit writes all done, or the first one
/// that failed.
pub type ExitWrites = Result<(), ErrorCode>;

pub struct Session {
    tx: Sender<Command>,
    shared: Arc<Shared>,
    thread: Option<JoinHandle<()>>,
    /// Receives the exit writes' outcome as the emulation thread ends; disconnected without it
    /// when the thread panicked (its sender dies with the thread).
    done: Receiver<ExitWrites>,
    /// Set when the session is let go: its thread writes nothing and says nothing any more.
    dead: Arc<AtomicBool>,
    core_path: PathBuf,
}

impl Session {
    /// Starts the emulation thread and waits for the game to load.
    /// Later events arrive on `events`.
    /// Refused when a game on the same core was let go in this run ([`core_needs_restart`]).
    pub fn start(opts: SessionOptions, events: Sender<Event>) -> Result<Self, StartError> {
        Self::spawn(opts, events, libretro::boot)
    }

    /// [`Session::start`] on a core already made (the tests' [`crate::testing::FakeCore`]):
    /// everything else (the thread, the files, the exit writes) is the real session's.
    pub fn start_with<C: Core + Send + 'static>(
        opts: SessionOptions,
        events: Sender<Event>,
        core: C,
    ) -> Result<Self, StartError> {
        Self::spawn(opts, events, move |_, _, _| Ok(core))
    }

    /// Starts the emulation thread, which makes its core with `boot` and waits for it to load.
    fn spawn<C: Core>(
        opts: SessionOptions,
        events: Sender<Event>,
        boot: impl FnOnce(&mut SessionOptions, &Arc<Shared>, &GameFiles) -> Result<C, StartError>
            + Send
            + 'static,
    ) -> Result<Self, StartError> {
        if core_needs_restart(&opts.core_path) {
            return Err(StartError::CoreNeedsRestart);
        }
        // A missing system folder only hides the user's BIOS files, which the BIOS status reports.
        if let Err(e) = std::fs::create_dir_all(&opts.system_dir) {
            log::warn!(
                "system folder {} not created: {e}",
                opts.system_dir.display()
            );
        }
        // The game's folder is the core's save directory: without it a core writes elsewhere
        // (Azahar into its own user folder, shared by every game), so the game does not start.
        let game_dir = GameFiles::new(&opts.save_dir, &opts.game)
            .dir()
            .to_path_buf();
        std::fs::create_dir_all(&game_dir).map_err(|e| StartError::SaveFolderUnavailable {
            folder: game_dir.clone(),
            cause: crate::error::IoCause::of(&e),
            detail: e.to_string(),
        })?;

        let shared = Arc::new(Shared::default());
        // Before anything reads the input: the console decides which buttons and sticks count.
        shared.input.set_console(opts.game.console());
        shared.input.set_sensors_available(opts.sensors);
        let dead = Arc::new(AtomicBool::new(false));
        let core_path = opts.core_path.clone();
        let (tx, rx) = mpsc::channel();
        let (ready_tx, ready_rx) = mpsc::sync_channel::<Result<(), StartError>>(1);
        let (done_tx, done) = mpsc::channel::<ExitWrites>();

        let thread_shared = shared.clone();
        let outbox = Outbox {
            tx: events,
            dead: dead.clone(),
        };
        let thread_dead = dead.clone();
        let thread = std::thread::Builder::new()
            .name("emudome-emu".into())
            .spawn(move || {
                // Sent when the thread ends; a panic drops it unsent and `done` disconnects.
                let written =
                    emu_thread(opts, thread_shared, rx, outbox, ready_tx, thread_dead, boot);
                let _ = done_tx.send(written);
            })
            .map_err(|e| StartError::ThreadFailed {
                detail: e.to_string(),
            })?;

        ready_rx.recv().map_err(|_| StartError::ThreadFailed {
            detail: "the emulation thread exited while starting".into(),
        })??;

        Ok(Self {
            tx,
            shared,
            thread: Some(thread),
            done,
            dead,
            core_path,
        })
    }

    pub fn send(&self, cmd: Command) {
        let _ = self.tx.send(cmd);
    }

    pub fn shared(&self) -> &Arc<Shared> {
        &self.shared
    }

    /// Closes the game: asks the thread to stop and waits for it to end (its exit writes
    /// included) while a save write is in progress (`Shared::writing`), up to `CLOSE_CEILING`
    /// (120 s). A thread with no write in progress for `timeout` is let go as
    /// [`Session::abandon`] does. Known limit: the core's own unload (`retro_unload_game`, where
    /// a core may flush files of its own) is not counted.
    pub fn close(mut self, timeout: Duration) -> Closed {
        self.finish(timeout, CLOSE_CEILING)
    }

    /// Asks the thread to stop: it writes the in-game save and, with `saves.autoexit`, the auto
    /// quick save, then ends. [`Session::wait`] tells when (the close flow, Trello #86).
    pub fn stop(&self) {
        self.stop_with(ExitSave::Setting);
    }

    /// [`Session::stop`] with the auto quick save decided by `exit` instead of `saves.autoexit`
    /// (the quick menu's «Salva e chiudi» / «Chiudi senza salvare»).
    pub fn stop_with(&self, exit: ExitSave) {
        let _ = self.tx.send(Command::Stop(exit));
    }

    /// Waits up to `timeout` for the thread to end after [`Session::stop`]. `Some`: it ended and
    /// was joined, with its exit writes' outcome; `None`: still running, wait again or
    /// [`Session::abandon`]. Never lets the thread go by itself.
    pub fn wait(&mut self, timeout: Duration) -> Option<ExitWrites> {
        let thread = self.thread.as_ref()?;
        let written = match self.done.recv_timeout(timeout) {
            Ok(written) => written,
            Err(RecvTimeoutError::Timeout) => return None,
            Err(RecvTimeoutError::Disconnected) => {
                log::error!(
                    "the emulation thread {:?} ended without its exit writes",
                    thread.thread().name()
                );
                Err(ErrorCode::SaveFileFailed {
                    cause: crate::IoCause::Other,
                })
            }
        };
        if let Some(thread) = self.thread.take() {
            if thread.join().is_err() {
                log::error!("the emulation thread panicked");
            }
        }
        Some(written)
    }

    /// Says that this session's core keeps the game's save in files of its own
    /// ([`crate::core_profile::SaveModel::CoreFiles`]): unloading it is then an exit write too,
    /// named to the close flow.
    pub fn saves_on_unload(&self) {
        self.shared.saves_on_unload.store(true, Ordering::Relaxed);
    }

    /// The exit writes started since the last call, in order: the close flow reads them while
    /// it waits after [`Session::stop`]. A [`Command::Flush`] reports none.
    pub fn take_exit_steps(&self) -> Vec<ExitStep> {
        std::mem::take(&mut *self.shared.exit_steps.lock())
    }

    /// Lets go of an emulation thread that stopped answering (E11) without waiting for it, since
    /// joining a core stuck inside `retro_run` would block forever. The session is dead from now
    /// on: if the thread ever wakes up it writes no file, sends no event and leaves the core
    /// loaded as it is (no `retro_unload_game` / `retro_deinit`); the core is refused until
    /// EmuDome restarts.
    pub fn abandon(mut self) {
        if let Some(thread) = self.thread.take() {
            self.let_go(thread);
            let _ = self.tx.send(Command::Stop(ExitSave::Setting));
        }
    }

    /// Stops the thread and waits for it while a save write is in progress: let go once none was
    /// for `quiet` (stuck), or after `ceiling` in all (a disk that never answers).
    fn finish(&mut self, quiet: Duration, ceiling: Duration) -> Closed {
        let Some(thread) = self.thread.take() else {
            return Closed::Joined;
        };
        let _ = self.tx.send(Command::Stop(ExitSave::Setting));
        let began = Instant::now();
        let mut moved = began;
        loop {
            match self.done.recv_timeout(CLOSE_POLL.min(quiet)) {
                Ok(_) | Err(RecvTimeoutError::Disconnected) => {
                    if thread.join().is_err() {
                        log::error!("the emulation thread panicked");
                    }
                    return Closed::Joined;
                }
                Err(RecvTimeoutError::Timeout) => {
                    if self.shared.writing.load(Ordering::SeqCst) > 0 {
                        moved = Instant::now();
                    }
                    if moved.elapsed() >= quiet || began.elapsed() >= ceiling {
                        log::warn!(
                            "the emulation thread did not stop: {:?} in all, {:?} with no save \
                             write in progress",
                            began.elapsed(),
                            moved.elapsed()
                        );
                        self.let_go(thread);
                        return Closed::Abandoned;
                    }
                }
            }
        }
    }

    /// Marks the session dead and its core as needing a restart, then detaches the thread.
    fn let_go(&self, thread: JoinHandle<()>) {
        self.dead.store(true, Ordering::SeqCst);
        mark_core_needs_restart(&self.core_path);
        log::warn!(
            "emulation thread let go: {:?}; {} refused until restart",
            thread.thread().name(),
            self.core_path.display()
        );
    }
}

impl Drop for Session {
    /// A session dropped without [`Session::close`] closes the same way, with [`CLOSE_TIMEOUT`]:
    /// it can block up to `CLOSE_CEILING` (120 s) while a save write is in progress.
    fn drop(&mut self) {
        self.finish(CLOSE_TIMEOUT, CLOSE_CEILING);
    }
}

/// The emulation thread: makes its core with `boot`, says whether it loaded, then runs the loop
/// until `Stop` (or until the session is let go). Returns the exit writes' outcome.
fn emu_thread<C: Core>(
    mut opts: SessionOptions,
    shared: Arc<Shared>,
    rx: Receiver<Command>,
    events: Outbox,
    ready: mpsc::SyncSender<Result<(), StartError>>,
    dead: Arc<AtomicBool>,
    boot: impl FnOnce(&mut SessionOptions, &Arc<Shared>, &GameFiles) -> Result<C, StartError>,
) -> ExitWrites {
    let files = GameFiles::new(&opts.save_dir, &opts.game);
    let mut core = match boot(&mut opts, &shared, &files) {
        Ok(core) => core,
        Err(e) => {
            let _ = ready.send(Err(e));
            // Nothing was loaded: nothing to write.
            return Ok(());
        }
    };
    if let Err(e) = emu_loop::load_sram(&mut core, &files) {
        // Unloaded before the refusal is heard; nothing is written.
        core.end(false);
        let _ = ready.send(Err(StartError::SaveReadFailed {
            cause: crate::error::IoCause::of(&e),
            detail: e.to_string(),
        }));
        return Ok(());
    }
    let _ = ready.send(Ok(()));

    let mut lp = emu_loop::EmuLoop::start(core, &opts, shared, events, dead, Instant::now());
    'main: loop {
        // Let go (abandoned or a close that timed out): stop at once, writing nothing.
        if !lp.alive() {
            break;
        }
        // Commands: paused, wait for them; otherwise check without blocking.
        let first = if lp.paused() {
            match rx.recv_timeout(Duration::from_millis(50)) {
                Ok(c) => Some(c),
                Err(RecvTimeoutError::Timeout) => None,
                Err(RecvTimeoutError::Disconnected) => break,
            }
        } else {
            rx.try_recv().ok()
        };
        // The frame's work starts here: the commands it carries out count.
        let work_start = Instant::now();
        for cmd in first
            .into_iter()
            .chain(std::iter::from_fn(|| rx.try_recv().ok()))
        {
            if !lp.alive() || lp.command(cmd, Instant::now()) == emu_loop::Flow::Stop {
                break 'main;
            }
        }
        if lp.paused() {
            continue;
        }
        lp.step(Instant::now());
        lp.record_work(work_start.elapsed());
        // Pacing: at a fixed speed wait for the next frame, at Max do not.
        if let Some(sleep) = lp.pace(Instant::now()) {
            std::thread::sleep(sleep);
        }
    }

    if !lp.alive() {
        lp.let_go();
        return Ok(());
    }
    lp.finish()
}

#[cfg(test)]
mod tests {
    use std::path::{Path, PathBuf};
    use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
    use std::sync::mpsc::{self, Receiver};
    use std::sync::Arc;
    use std::time::{Duration, Instant};

    use super::emu_loop::FpsMeter;
    use super::{
        core_needs_restart, mark_core_needs_restart, newest_save, slot_infos, write_on_exit,
        Closed, Command, ErrorCode, Event, ExitWrites, GameFiles, Outbox, Session, SessionOptions,
        Shared, Writer, Writing, AUTO_SLOT,
    };
    use crate::settings::test_dir::TestDir;
    use crate::testing::FakeCore;

    #[test]
    fn the_measured_speed_is_the_current_speeds_only() {
        use super::{Speed, Stats};
        let mut s = Stats::default();
        s.av_info.timing.fps = 60.0;
        s.speed = Some(Speed::Factor(4.0));
        s.emu_fps = 66.0;
        // Not measured at this speed yet, or at another one.
        assert_eq!(s.measured_speed(), None);
        s.fps_speed = Some(Speed::Factor(1.0));
        assert_eq!(s.measured_speed(), None);
        // Measured at 4×: the game reaches 1.1×.
        s.fps_speed = Some(Speed::Factor(4.0));
        let reached = s.measured_speed().expect("measured at the current speed");
        assert!((reached - 1.1).abs() < 1e-9, "{reached}");
        // Paused, or no rate from the core: none.
        s.paused = true;
        assert_eq!(s.measured_speed(), None);
        s.paused = false;
        s.av_info.timing.fps = 0.0;
        assert_eq!(s.measured_speed(), None);
    }

    /// Runs `n` frames `period` apart from `start`, returning the rates the meter gave.
    fn run(meter: &mut FpsMeter, start: Instant, n: u32, period: Duration) -> Vec<f64> {
        (1..=n)
            .filter_map(|i| meter.frame(start + period * i))
            .collect()
    }

    #[test]
    fn the_fps_meter_gives_the_rate_once_a_second() {
        let period = Duration::from_secs_f64(1.0 / 59.7275);
        let t0 = Instant::now();
        let mut meter = FpsMeter::new(t0);
        let rates = run(&mut meter, t0, 600, period);
        assert_eq!(rates.len(), 10);
        assert!(
            rates.iter().all(|r| (r - 59.7275).abs() < 0.01),
            "{rates:?}"
        );
    }

    #[test]
    fn a_pause_neither_freezes_nor_dilutes_the_rate() {
        let period = Duration::from_secs_f64(1.0 / 59.7275);
        let t0 = Instant::now();
        // Half a window, then a 30 s pause; the session restarts the meter on resume.
        let resumed = t0 + period * 30 + Duration::from_secs(30);
        let mut meter = FpsMeter::new(t0);
        run(&mut meter, t0, 30, period);
        meter.restart(resumed);
        let rates = run(&mut meter, resumed, 120, period);
        assert_eq!(rates.len(), 2);
        assert!(
            rates.iter().all(|r| (r - 59.7275).abs() < 0.01),
            "{rates:?}"
        );

        // Without the restart, the first window after the pause would count the pause.
        let mut stale = FpsMeter::new(t0);
        run(&mut stale, t0, 30, period);
        let after = run(&mut stale, resumed, 1, period);
        assert!(after.len() == 1 && after[0] < 2.0, "{after:?}");
    }

    #[test]
    fn a_new_timing_from_the_core_changes_the_rate_only_when_usable() {
        use super::emu_loop::changed_fps;
        assert_eq!(changed_fps(59.7275, 30.0), Some(30.0));
        assert_eq!(changed_fps(59.7275, 59.7275), None);
        assert_eq!(changed_fps(59.7275, 0.0), None);
        assert_eq!(changed_fps(59.7275, f64::NAN), None);
    }

    #[test]
    fn the_menu_lists_the_newest_automatic_save_first_and_the_older_ones_last() {
        let dir = std::env::temp_dir().join(format!("emudome-slot-infos-{}", std::process::id()));
        let files = GameFiles::new(&dir, &key());
        std::fs::create_dir_all(files.dir()).unwrap();
        for (slot, at) in [(AUTO_SLOT, 100), (102, 300), (103, 200), (2, 50)] {
            std::fs::write(files.slot(slot), [0]).unwrap();
            let meta =
                format!(r#"{{"core":"F","coreVersion":"1","appVersion":"t","savedAtMs":{at}}}"#);
            std::fs::write(files.meta(slot), meta).unwrap();
        }
        let order: Vec<u8> = slot_infos(&dir, &key(), 3).iter().map(|s| s.slot).collect();
        assert_eq!(order, vec![102, 1, 2, 3, 103, AUTO_SLOT]);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn the_auto_quick_save_has_its_own_file() {
        let files = GameFiles::new(Path::new("saves"), &key());
        let dir = Path::new("saves").join("gba").join("9a3e");
        assert_eq!(files.slot(AUTO_SLOT), dir.join("auto.state"));
        assert_eq!(files.slot(1), dir.join("slot1.state"));
        assert_eq!(files.slot(105), dir.join("auto-5.state"));
        assert_eq!(files.meta(102), dir.join("auto-2.json"));
        assert_eq!(files.thumb(3), dir.join("slot3.png"));
        assert_eq!(files.sram, dir.join("game.sav"));
        let empty = slot_infos(Path::new("no-such-dir"), &key(), 3);
        // The (empty) automatic save, then slots 1 to 3.
        assert_eq!(empty.len(), 4);
        assert!(empty
            .iter()
            .all(|s| s.saved_at.is_none() && s.thumb.is_none()));
        assert_eq!(newest_save(Path::new("no-such-dir"), &key()), None);
    }

    // ---- Exit writes, dead sessions, bounded close (Trello #69) ----

    fn key() -> crate::GameKey {
        crate::GameKey::parse("gba:9a3e").unwrap()
    }

    /// A core at frame 7: its in-game save and its state both hold 7.
    fn stub() -> FakeCore {
        let mut core = FakeCore::new();
        for _ in 0..7 {
            crate::session::Core::run(&mut core);
        }
        core
    }

    /// What the fake core's frame 7 looks like on disk.
    fn seven() -> Vec<u8> {
        7u64.to_le_bytes().to_vec()
    }

    fn files_in(dir: &Path) -> Vec<String> {
        let mut names: Vec<String> = std::fs::read_dir(dir)
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        names.sort();
        names
    }

    #[test]
    fn closing_a_game_writes_the_in_game_save_and_the_auto_quick_save() {
        let dir = TestDir::new("session-exit");
        let files = GameFiles::new(&dir.path("saves"), &key());
        let dead = AtomicBool::new(false);
        let writer = Writer {
            files: &files,
            dead: &dead,
            writing: &AtomicUsize::new(0),
        };
        let core = stub();
        let written = write_on_exit(&core, &writer, Some(AUTO_SLOT), |c, _| {
            assert!(writer.state(c, AUTO_SLOT).unwrap());
            Ok(())
        });
        assert_eq!(written, Ok(()));
        assert_eq!(std::fs::read(&files.sram).unwrap(), seven());
        assert_eq!(std::fs::read(files.slot(AUTO_SLOT)).unwrap(), seven());
        assert_eq!(
            files_in(&dir.path("saves/gba/9a3e")),
            vec!["auto.state".to_owned(), "game.sav".to_owned()]
        );
    }

    #[test]
    fn without_save_on_exit_closing_writes_only_the_in_game_save() {
        let dir = TestDir::new("session-exit-no-auto");
        let files = GameFiles::new(&dir.path("saves"), &key());
        let dead = AtomicBool::new(false);
        let writer = Writer {
            files: &files,
            dead: &dead,
            writing: &AtomicUsize::new(0),
        };
        let written = write_on_exit(&stub(), &writer, None, |_, _| {
            panic!("the auto quick save is off")
        });
        assert_eq!(written, Ok(()));
        assert_eq!(
            files_in(&dir.path("saves/gba/9a3e")),
            vec!["game.sav".to_owned()]
        );
    }

    #[test]
    fn a_failed_exit_write_is_reported_and_the_other_one_still_tried() {
        let dir = TestDir::new("session-exit-fails");
        // `saves` is a file: the in-game save cannot be written under it.
        dir.write("saves", "not a folder");
        let files = GameFiles::new(&dir.path("saves"), &key());
        let dead = AtomicBool::new(false);
        let writer = Writer {
            files: &files,
            dead: &dead,
            writing: &AtomicUsize::new(0),
        };
        let mut auto_tried = false;
        let written = write_on_exit(&stub(), &writer, Some(AUTO_SLOT), |_, _| {
            auto_tried = true;
            Ok(())
        });
        assert!(auto_tried, "the auto quick save was skipped");
        assert!(matches!(written, Err(ErrorCode::SaveFileFailed { .. })));

        // The auto quick save failing alone is reported too.
        let ok_dir = TestDir::new("session-exit-auto-fails");
        let files = GameFiles::new(&ok_dir.path("saves"), &key());
        let writer = Writer {
            files: &files,
            dead: &dead,
            writing: &AtomicUsize::new(0),
        };
        let failed = ErrorCode::StateSaveFailed {
            slot: AUTO_SLOT,
            cause: crate::IoCause::Other,
        };
        let written = write_on_exit(
            &stub(),
            &writer,
            Some(AUTO_SLOT),
            |_, _| Err(failed.clone()),
        );
        assert_eq!(written, Err(failed));
        assert_eq!(std::fs::read(&files.sram).unwrap(), seven());
    }

    #[test]
    fn a_dead_session_writes_nothing() {
        let dir = TestDir::new("session-dead");
        dir.write("saves/gba/9a3e/game.sav", "the newer session's save");
        let files = GameFiles::new(&dir.path("saves"), &key());
        let dead = AtomicBool::new(true);
        let writer = Writer {
            files: &files,
            dead: &dead,
            writing: &AtomicUsize::new(0),
        };
        let core = stub();
        let written = write_on_exit(&core, &writer, Some(AUTO_SLOT), |c, _| {
            assert!(!writer.state(c, AUTO_SLOT).unwrap());
            Ok(())
        });
        assert_eq!(written, Ok(()));
        assert!(!writer.state(&core, 1).unwrap());
        assert_eq!(writer.sram(&core), Ok(()));
        let shared = Shared::default();
        shared.frame.lock().width = 1;
        shared.frame.lock().height = 1;
        shared.frame.lock().rgba = Arc::new(vec![0; 4]);
        writer.thumb(1, &shared);
        assert_eq!(
            files_in(&dir.path("saves/gba/9a3e")),
            vec!["game.sav".to_owned()]
        );
        assert_eq!(
            dir.read("saves/gba/9a3e/game.sav"),
            "the newer session's save"
        );
    }

    /// A session around a fake emulation thread running `body` (no core), whose exit writes
    /// succeed.
    fn fake_session(
        core_path: PathBuf,
        body: impl FnOnce(Receiver<Command>, Arc<AtomicBool>) + Send + 'static,
    ) -> Session {
        fake_session_writing(core_path, Arc::default(), move |rx, dead| {
            body(rx, dead);
            Ok(())
        })
    }

    /// A session on `shared` around a fake emulation thread running `body`, which returns its exit
    /// writes' outcome as `emu_thread` does.
    fn fake_session_writing(
        core_path: PathBuf,
        shared: Arc<Shared>,
        body: impl FnOnce(Receiver<Command>, Arc<AtomicBool>) -> ExitWrites + Send + 'static,
    ) -> Session {
        let (tx, rx) = mpsc::channel();
        let (done_tx, done) = mpsc::channel::<ExitWrites>();
        let dead = Arc::new(AtomicBool::new(false));
        let thread_dead = dead.clone();
        let thread = std::thread::spawn(move || {
            let written = body(rx, thread_dead);
            let _ = done_tx.send(written);
        });
        Session {
            tx,
            shared,
            thread: Some(thread),
            done,
            dead,
            core_path,
        }
    }

    #[test]
    fn closing_a_thread_that_stops_waits_for_it() {
        let dir = TestDir::new("session-close-joins");
        let core = dir.path("well_behaved_libretro.dll");
        let (wrote_tx, wrote) = mpsc::channel();
        let session = fake_session(core.clone(), move |rx, _| {
            while !matches!(rx.recv(), Ok(Command::Stop(_)) | Err(_)) {}
            // The exit writes take a while: close waits for them.
            std::thread::sleep(Duration::from_millis(100));
            wrote_tx.send(()).unwrap();
        });
        assert_eq!(session.close(Duration::from_secs(10)), Closed::Joined);
        assert!(
            wrote.try_recv().is_ok(),
            "close returned before the thread ended"
        );
        assert!(!core_needs_restart(&core));
    }

    #[test]
    fn waiting_reports_the_exit_writes_once_the_thread_ends() {
        let dir = TestDir::new("session-wait-reports");
        let mut session =
            fake_session_writing(dir.path("failing_libretro.dll"), Arc::default(), |rx, _| {
                while !matches!(rx.recv(), Ok(Command::Stop(_)) | Err(_)) {}
                Err(ErrorCode::SaveFileFailed {
                    cause: crate::IoCause::Other,
                })
            });
        session.stop();
        assert_eq!(
            session.wait(Duration::from_secs(10)),
            Some(Err(ErrorCode::SaveFileFailed {
                cause: crate::IoCause::Other
            }))
        );
        // Joined: waiting again has nothing left to wait for.
        assert_eq!(session.wait(Duration::from_secs(10)), None);
    }

    #[test]
    fn waiting_past_the_timeout_keeps_the_thread_and_can_wait_again() {
        let dir = TestDir::new("session-wait-again");
        let core = dir.path("slow_libretro.dll");
        let (release_tx, release) = mpsc::channel::<()>();
        let mut session = fake_session(core.clone(), move |rx, dead| {
            while !matches!(rx.recv(), Ok(Command::Stop(_)) | Err(_)) {}
            // A slow disk: the exit writes outlast the first wait.
            let _ = release.recv();
            assert!(!dead.load(Ordering::SeqCst), "the thread was let go");
        });
        session.stop();
        assert_eq!(session.wait(Duration::from_millis(50)), None);
        assert!(!core_needs_restart(&core), "a wait that ran out let go");
        release_tx.send(()).unwrap();
        assert_eq!(session.wait(Duration::from_secs(10)), Some(Ok(())));
    }

    #[test]
    fn a_thread_that_panics_is_reported_as_a_failed_write() {
        let dir = TestDir::new("session-wait-panic");
        let mut session = fake_session(dir.path("panicking_libretro.dll"), |_, _| {
            panic!("the core crashed while writing")
        });
        session.stop();
        assert!(matches!(
            session.wait(Duration::from_secs(10)),
            Some(Err(ErrorCode::SaveFileFailed { .. }))
        ));
    }

    #[test]
    fn a_close_that_times_out_lets_the_thread_go_and_it_writes_nothing() {
        let dir = TestDir::new("session-close-times-out");
        dir.write("saves/gba/9a3e/game.sav", "the newer session's save");
        let core = dir.path("stuck_libretro.dll");
        let other_core = dir.path("other_libretro.dll");
        let save_dir = dir.path("saves");
        let (release_tx, release) = mpsc::channel::<()>();
        let (finished_tx, finished) = mpsc::channel::<bool>();
        let session = fake_session(core.clone(), move |_rx, dead| {
            // Stuck inside `retro_run` until released, deaf to Stop.
            let _ = release.recv();
            let files = GameFiles::new(&save_dir, &key());
            let writer = Writer {
                files: &files,
                dead: &dead,
                writing: &AtomicUsize::new(0),
            };
            let core = stub();
            let _ = write_on_exit(&core, &writer, Some(AUTO_SLOT), |c, _| {
                let _ = writer.state(c, AUTO_SLOT);
                Ok(())
            });

            finished_tx.send(writer.alive()).unwrap();
        });
        let started = Instant::now();
        assert_eq!(session.close(Duration::from_millis(200)), Closed::Abandoned);
        assert!(started.elapsed() < Duration::from_secs(5));
        // The core is refused until restart; other cores are not.
        assert!(core_needs_restart(&core));
        assert!(!core_needs_restart(&other_core));
        // The thread wakes up: it is dead, and writes nothing.
        release_tx.send(()).unwrap();
        assert!(!finished.recv_timeout(Duration::from_secs(5)).unwrap());
        assert_eq!(
            files_in(&dir.path("saves/gba/9a3e")),
            vec!["game.sav".to_owned()]
        );
        assert_eq!(
            dir.read("saves/gba/9a3e/game.sav"),
            "the newer session's save"
        );
    }

    /// A disk under load (#478), scaled down: the timeout as 1 s, one exit write in progress for
    /// 3 s (a slow fsync), then the real write of the save.
    #[test]
    fn a_close_waits_past_the_timeout_while_a_save_write_is_in_progress() {
        let dir = TestDir::new("session-close-slow-disk");
        dir.write("saves/gba/9a3e/game.sav", "the old save");
        let core = dir.path("slow_disk_libretro.dll");
        let save_dir = dir.path("saves");
        let shared = Arc::new(Shared::default());
        let thread_shared = shared.clone();
        let session = fake_session_writing(core.clone(), shared.clone(), move |rx, dead| {
            while !matches!(rx.recv(), Ok(Command::Stop(_)) | Err(_)) {}
            let files = GameFiles::new(&save_dir, &key());
            let writer = Writer {
                files: &files,
                dead: &dead,
                writing: &thread_shared.writing,
            };
            let _slow_fsync = writer.guard();
            std::thread::sleep(Duration::from_secs(3));
            writer.sram_bytes(b"the new save")
        });
        assert_eq!(session.close(Duration::from_secs(1)), Closed::Joined);
        assert!(!core_needs_restart(&core));
        assert_eq!(dir.read("saves/gba/9a3e/game.sav"), "the new save");
        assert_eq!(shared.writing.load(Ordering::SeqCst), 0);
    }

    #[test]
    fn a_write_in_progress_is_counted_until_it_ends_even_by_a_panic() {
        let gauge = AtomicUsize::new(0);
        let held = Writing::start(&gauge);
        assert_eq!(gauge.load(Ordering::SeqCst), 1);
        drop(held);
        assert_eq!(gauge.load(Ordering::SeqCst), 0);
        let panicked = std::panic::catch_unwind(|| {
            let _writing = Writing::start(&gauge);
            panic!("the disk went away");
        });
        assert!(panicked.is_err());
        assert_eq!(gauge.load(Ordering::SeqCst), 0);
    }

    #[test]
    fn a_close_lets_go_a_thread_stuck_with_no_write_in_progress() {
        let dir = TestDir::new("session-close-stuck-no-write");
        let core = dir.path("stuck_after_stop_libretro.dll");
        let (release_tx, release) = mpsc::channel::<()>();
        let (alive_tx, alive) = mpsc::channel::<bool>();
        let session = fake_session_writing(core.clone(), Arc::default(), move |rx, dead| {
            while !matches!(rx.recv(), Ok(Command::Stop(_)) | Err(_)) {}
            // Stuck outside any write (the core).
            let _ = release.recv();
            alive_tx.send(!dead.load(Ordering::SeqCst)).unwrap();
            Ok(())
        });
        let started = Instant::now();
        assert_eq!(session.close(Duration::from_millis(300)), Closed::Abandoned);
        assert!(started.elapsed() < Duration::from_secs(5));
        assert!(core_needs_restart(&core));
        release_tx.send(()).unwrap();
        assert!(!alive.recv_timeout(Duration::from_secs(5)).unwrap());
    }

    #[test]
    fn a_close_lets_go_at_the_ceiling_even_with_a_write_in_progress() {
        let dir = TestDir::new("session-close-ceiling");
        let core = dir.path("hung_disk_libretro.dll");
        let shared = Arc::new(Shared::default());
        let thread_shared = shared.clone();
        let mut session = fake_session_writing(core.clone(), shared, move |_rx, dead| {
            // A write that never ends until the session is let go.
            let _writing = Writing::start(&thread_shared.writing);
            while !dead.load(Ordering::SeqCst) {
                std::thread::sleep(Duration::from_millis(50));
            }
            Ok(())
        });
        let started = Instant::now();
        assert_eq!(
            session.finish(Duration::from_secs(1), Duration::from_millis(300)),
            Closed::Abandoned
        );
        assert!(started.elapsed() >= Duration::from_millis(300));
        assert!(core_needs_restart(&core));
    }

    #[test]
    fn abandoning_marks_the_session_dead_and_refuses_its_core() {
        let dir = TestDir::new("session-abandon");
        let core = dir.path("hung_libretro.dll");
        let (release_tx, release) = mpsc::channel::<()>();
        let (alive_tx, alive) = mpsc::channel::<bool>();
        let session = fake_session(core.clone(), move |_rx, dead| {
            let _ = release.recv();
            alive_tx.send(!dead.load(Ordering::SeqCst)).unwrap();
        });
        let started = Instant::now();
        session.abandon();
        assert!(started.elapsed() < Duration::from_secs(1), "abandon waited");
        assert!(core_needs_restart(&core));
        release_tx.send(()).unwrap();
        assert!(!alive.recv_timeout(Duration::from_secs(5)).unwrap());
    }

    #[test]
    fn a_core_that_needs_a_restart_cannot_start_a_session() {
        let dir = TestDir::new("session-refused");
        let core = dir.path("refused_libretro.dll");
        mark_core_needs_restart(&core);
        let (events, _rx) = mpsc::channel();
        let result = Session::start(
            SessionOptions {
                core_path: core,
                game_path: dir.path("Game.gba"),
                game_file: None,
                system_dir: dir.path("system"),
                save_dir: dir.path("saves"),
                game: key(),
                autosave_every: None,
                autosave_on_exit: true,
                autosave_keep: 3,
                quick_slot: 1,
                resume: crate::session::Resume::Off,
                hold_until_shown: false,
                app_version: "test".into(),
                core_options: Vec::new(),
                rewind_seconds: None,
                state_load_block: None,
                split: crate::screens::Split::Whole,
                username: None,
                fast_audio: crate::speed_audio::FastAudio::Mute,
                video: Default::default(),
                vfs: false,
                sensors: crate::input::SensorSet::NONE,
            },
            events,
        );
        assert!(result.is_err());
        // Refused before anything else: not even the folders were made.
        assert!(!dir.path("saves").exists());
    }

    #[test]
    fn a_session_on_the_fake_core_runs_and_writes_its_saves_when_closed() {
        let dir = TestDir::new("session-fake-core");
        let (events, rx) = mpsc::channel();
        let opts = SessionOptions {
            core_path: dir.path("fake_libretro.dll"),
            game_path: dir.path("Game.gba"),
            game_file: None,
            system_dir: dir.path("system"),
            save_dir: dir.path("saves"),
            game: key(),
            autosave_every: None,
            autosave_on_exit: true,
            autosave_keep: 3,
            quick_slot: 1,
            resume: crate::session::Resume::Off,
            hold_until_shown: false,
            app_version: "test".into(),
            core_options: Vec::new(),
            rewind_seconds: None,
            state_load_block: None,
            split: crate::screens::Split::Whole,
            username: None,
            fast_audio: crate::speed_audio::FastAudio::Mute,
            video: Default::default(),
            vfs: false,
            sensors: crate::input::SensorSet::NONE,
        };
        let session = Session::start_with(opts, events, FakeCore::new()).unwrap();
        let started = Instant::now();
        while session.shared().stats.lock().frames < 3 {
            assert!(started.elapsed() < Duration::from_secs(10), "no frames");
            std::thread::sleep(Duration::from_millis(5));
        }
        assert_eq!(session.close(Duration::from_secs(10)), Closed::Joined);
        let files = GameFiles::new(&dir.path("saves"), &key());
        let sram = FakeCore::counter(&std::fs::read(&files.sram).unwrap()).unwrap();
        let auto = FakeCore::counter(&std::fs::read(files.slot(AUTO_SLOT)).unwrap()).unwrap();
        assert!(sram >= 3 && sram == auto, "{sram} {auto}");
        let events: Vec<Event> = rx.try_iter().collect();
        assert!(matches!(events.first(), Some(Event::Started { .. })));
        assert!(matches!(events.last(), Some(Event::Stopped)));
    }

    #[test]
    fn a_game_whose_save_folder_cannot_be_made_does_not_start() {
        let dir = TestDir::new("session-no-save-folder");
        // A file where the game's console folder should be: its folder cannot be created.
        dir.write("saves/gba", "not a folder");
        let (events, rx) = mpsc::channel();
        let core = FakeCore::new();
        let calls = core.calls.clone();
        let opts = SessionOptions {
            core_path: dir.path("fake_libretro.dll"),
            game_path: dir.path("Game.gba"),
            game_file: None,
            system_dir: dir.path("system"),
            save_dir: dir.path("saves"),
            game: key(),
            autosave_every: None,
            autosave_on_exit: true,
            autosave_keep: 3,
            quick_slot: 1,
            resume: crate::session::Resume::Off,
            hold_until_shown: false,
            app_version: "test".into(),
            core_options: Vec::new(),
            rewind_seconds: None,
            state_load_block: None,
            split: crate::screens::Split::Whole,
            username: None,
            fast_audio: crate::speed_audio::FastAudio::Mute,
            video: Default::default(),
            vfs: false,
            sensors: crate::input::SensorSet::NONE,
        };
        let Err(e) = Session::start_with(opts, events, core) else {
            panic!("the session started without its save folder");
        };
        let folder = GameFiles::new(&dir.path("saves"), &key())
            .dir()
            .to_path_buf();
        assert!(
            matches!(&e, crate::StartError::SaveFolderUnavailable { folder: f, .. } if *f == folder),
            "{e:?}"
        );
        assert!(matches!(
            e.into_code("mgba"),
            ErrorCode::SaveFolderUnavailable { .. }
        ));
        // Refused before the core loaded the game: no thread, no event, no call.
        assert!(rx.try_recv().is_err());
        assert_eq!(*calls.lock(), crate::testing::FakeCalls::default());
    }

    #[test]
    fn a_game_whose_save_cannot_be_read_does_not_start_and_keeps_it() {
        let dir = TestDir::new("session-unreadable-sav");
        // A folder where the `.sav` should be: there, and not readable as a file.
        let sav = GameFiles::new(&dir.path("saves"), &key()).sram;
        std::fs::create_dir_all(&sav).unwrap();
        let (events, _rx) = mpsc::channel();
        let core = FakeCore::new();
        let opts = SessionOptions {
            core_path: dir.path("fake_libretro.dll"),
            game_path: dir.path("Game.gba"),
            game_file: None,
            system_dir: dir.path("system"),
            save_dir: dir.path("saves"),
            game: key(),
            autosave_every: None,
            autosave_on_exit: true,
            autosave_keep: 3,
            quick_slot: 1,
            resume: crate::session::Resume::Off,
            hold_until_shown: false,
            app_version: "test".into(),
            core_options: Vec::new(),
            rewind_seconds: None,
            state_load_block: None,
            split: crate::screens::Split::Whole,
            username: None,
            fast_audio: crate::speed_audio::FastAudio::Mute,
            video: Default::default(),
            vfs: false,
            sensors: crate::input::SensorSet::NONE,
        };
        let Err(e) = Session::start_with(opts, events, core) else {
            panic!("the session started with a save it cannot read");
        };
        assert!(matches!(
            e.into_code("mgba"),
            ErrorCode::SaveReadFailed { .. }
        ));
        assert!(sav.is_dir());
    }

    #[test]
    fn a_dead_sessions_events_are_dropped() {
        let (tx, rx) = mpsc::channel();
        let dead = Arc::new(AtomicBool::new(false));
        let outbox = Outbox {
            tx,
            dead: dead.clone(),
        };
        outbox.send(Event::Stopped).unwrap();
        dead.store(true, Ordering::SeqCst);
        outbox.send(Event::StateSaved { slot: 1 }).unwrap();
        assert!(matches!(rx.try_recv(), Ok(Event::Stopped)));
        assert!(rx.try_recv().is_err());
    }
}
