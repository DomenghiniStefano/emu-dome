//! The emulation loop (Trello #81): one [`EmuLoop`] per session, one method per [`Command`], one
//! [`EmuLoop::step`] per frame, every time given from outside. It runs on any [`Core`]: the
//! libretro one ([`super::libretro::Libretro`]) or the fake of the tests
//! ([`crate::testing::FakeCore`]), so undo, rewind and pause, the auto quick save's timing and
//! the pacing resets are tested without a real core.

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant, SystemTime};

use libretro_sys::retro_system_av_info;

use super::io;
use super::{
    write_on_exit, Command, Event, ExitSave, ExitWrites, Outbox, Resume, SessionOptions, Shared,
    Speed, Writer, AUTO_SLOT,
};
use crate::close_flow::ExitStep;
use crate::core::GameFiles;
use crate::core_profile::StateLoadBlock;
use crate::error::ErrorCode;
use crate::frame::Frame;
use crate::rewind::Rewind;
use crate::saves::SlotMeta;
use crate::speed_audio::{FastAudio, SpeedMeter};

/// What the session needs from a core: the libretro calls it makes, and what it tells the core's
/// callbacks (audio, options, input). The callbacks' side does nothing by default.
pub trait Core {
    /// Name, version and timing, read once the game is loaded.
    fn info(&self) -> CoreInfo;
    /// One frame (`retro_run`).
    fn run(&mut self);
    /// `retro_reset`.
    fn reset(&mut self);
    /// The full emulation state (`retro_serialize`).
    fn serialize(&self) -> anyhow::Result<Vec<u8>>;
    /// [`Core::serialize`] into a buffer reused from older states (rewind).
    fn serialize_into(&self, buf: &mut Vec<u8>) -> anyhow::Result<()>;
    /// Back to a state (`retro_unserialize`).
    fn unserialize(&mut self, state: &[u8]) -> anyhow::Result<()>;
    /// The game's save memory (cartridge battery), when it has one.
    fn sram(&self) -> Option<&[u8]>;
    fn sram_mut(&mut self) -> Option<&mut [u8]>;

    /// Freezes the input the next frame reads.
    fn refresh_input(&mut self) {}
    /// The timing the core set since the last call (`SET_SYSTEM_AV_INFO`), if it did.
    fn take_av_change(&mut self) -> Option<retro_system_av_info> {
        None
    }
    /// The emulation speed for the audio (`None`: at Max, not measured yet).
    fn set_audio_speed(&mut self, _speed: Option<f64>) {}
    /// When false, the audio the core makes is dropped (while rewinding).
    fn set_audio_enabled(&mut self, _enabled: bool) {}
    /// What the audio does off 1× (`audio.ff`).
    fn set_fast_audio(&mut self, _policy: FastAudio) {}
    /// A core option changed while the game runs.
    fn set_core_option(&mut self, _key: String, _value: String) {}
    /// The game's cheats become `codes` ([`crate::cheats`]); false when the core has none.
    fn set_cheats(&mut self, _codes: &[String]) -> bool {
        false
    }
    /// The session ended: the core is unloaded, or (`let_go`) left loaded as it is, since a
    /// thread that was let go may still be inside it.
    fn end(self, let_go: bool)
    where
        Self: Sized,
    {
        let _ = let_go;
    }
}

/// What a loaded core says about itself.
#[derive(Debug, Clone, Default)]
pub struct CoreInfo {
    pub name: String,
    pub version: String,
    pub av: retro_system_av_info,
}

/// Whether the loop goes on after a command.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum Flow {
    Continue,
    Stop,
}

/// The in-game save is compared with its last copy this often while the game runs (a GBA's
/// 128 KB in microseconds; a DS's MBs spread over the frames between two checks).
const SRAM_CHECK_EVERY: Duration = Duration::from_millis(250);
/// A change to the in-game save is written once the save has stayed the same this long: the game
/// is done writing it (a game writes its save over several frames, a block at a time).
const SRAM_SETTLE: Duration = Duration::from_secs(1);
/// ...and at the latest this long after it first changed, for a game that never stops writing.
const SRAM_FLUSH_EVERY: Duration = Duration::from_secs(30);
/// Pacing diagnostics (Trello #57) are logged once per window this long.
const PACE_LOG_EVERY: Duration = Duration::from_secs(10);

/// One session's emulation: the core and everything the commands and frames change.
pub(super) struct EmuLoop<C: Core> {
    pub(super) core: C,
    shared: Arc<Shared>,
    events: Outbox,
    files: GameFiles,
    dead: Arc<AtomicBool>,
    /// The writes while the game runs, off this thread, in the order asked.
    io: io::Io,
    slot_meta: SlotMeta,
    autosave_every: Option<Duration>,
    /// How many automatic saves are kept in turn (`saves.autokeep`).
    autosave_keep: u8,
    autosave_on_exit: bool,
    /// Held until the first unpause, for «Riprendere da dove eri?» ([`Resume::Ask`]) or behind the
    /// shell's opening scene ([`SessionOptions::hold_until_shown`]): no automatic save is written
    /// meanwhile, by an exit, a flush or the timer.
    held: bool,
    /// The game's quick slot: what «Salva e chiudi» writes ([`ExitSave::QuickSlot`]).
    quick_slot: u8,
    /// The cheats the core has now (the last [`Command::SetCheats`]), kept so a reset can send
    /// them again without reading the disk: a core may drop its cheats when the game starts over.
    cheats: Vec<String>,
    /// What the `Stop` that ended the loop asked about the auto quick save; [`ExitSave::Setting`]
    /// until one comes (a loop that ends otherwise follows `saves.autoexit`).
    exit_save: ExitSave,
    /// The game's screenshots folder, keyed by its `GameKey` ([`crate::screenshot::game_dir`]).
    screenshots: PathBuf,
    base_fps: f64,
    speed: Speed,
    fast_audio: FastAudio,
    /// The speed at Max, measured for the audio.
    meter: SpeedMeter,
    paused: bool,
    rewind: Rewind,
    rewinding: bool,
    /// The pause's «Torna indietro» under way: the game's own state at the pause and the steps
    /// back shown now ([`Command::Scrub`]).
    scrub: Option<Scrub>,
    next_frame: Instant,
    fps: FpsMeter,
    /// Whether the game advances: automatic saves are not written over good ones while it does not.
    advance: Advance,
    /// The in-game save as last seen, and whether a change of it is not on the disk yet (#401).
    sram: SramWatch,
    last_autosave: Instant,
    pace: PaceLog,
    /// What the last save or load can go back to («Annulla»): only the newest one, until the
    /// next save or load. Always kept; the interface offers the load's only when `saves.undo` is
    /// on.
    undo: Option<Undo>,
    /// Why this core would crash loading a state (Trello #93): every load and rewind refused.
    load_block: Option<StateLoadBlock>,
}

impl<C: Core> EmuLoop<C> {
    /// The loop for a loaded `core`: its version recorded, the I/O worker started, `Started`
    /// sent, and the start's load ([`SessionOptions::resume`]) made.
    pub(super) fn start(
        core: C,
        opts: &SessionOptions,
        shared: Arc<Shared>,
        events: Outbox,
        dead: Arc<AtomicBool>,
        now: Instant,
    ) -> Self {
        let files = GameFiles::new(&opts.save_dir, &opts.game);
        let info = core.info();
        // The core's version: quick saves made by another one might not load (Saves, V02).
        let slot_meta = SlotMeta {
            core: info.name.clone(),
            core_version: info.version.clone(),
            app_version: opts.app_version.clone(),
            saved_at_ms: None,
            lid_closed: None,
            content_id: Some(opts.game.as_str().to_owned()),
        };
        if let Err(e) = crate::saves::note_core_version(
            &opts.save_dir,
            &slot_meta.core,
            &slot_meta.core_version,
        ) {
            log::warn!("core version not recorded: {e}");
        }
        let io = io::Io::start(io::Worker::new(
            files.clone(),
            dead.clone(),
            events.clone(),
            shared.clone(),
            slot_meta.clone(),
        ));
        let av = info.av;
        {
            let mut stats = shared.stats.lock();
            stats.av_info = av;
            stats.speed = Some(Speed::Factor(1.0));
        }
        shared.audio.set_rate(av.timing.sample_rate);
        let rom_name = opts
            .game_path
            .file_stem()
            .map(|s| s.to_string_lossy().into_owned())
            .unwrap_or_default();
        let _ = events.send(Event::Started {
            core: format!("{} {}", info.name, info.version),
            game: rom_name,
            fps: av.timing.fps,
            width: av.geometry.base_width,
            height: av.geometry.base_height,
        });
        let base_fps = if av.timing.fps > 0.0 {
            av.timing.fps
        } else {
            60.0
        };
        // The save as loaded from the `.sav` (`load_sram`): already on the disk.
        let sram = SramWatch::new(core.sram(), now);
        let mut lp = Self {
            core,
            shared,
            events,
            files,
            dead,
            io,
            slot_meta,
            autosave_every: opts.autosave_every,
            autosave_keep: opts.autosave_keep,
            autosave_on_exit: opts.autosave_on_exit,
            held: opts.hold_until_shown || opts.resume == Resume::Ask,
            cheats: Vec::new(),
            quick_slot: crate::quick_slot::clamp(opts.quick_slot),
            exit_save: ExitSave::Setting,
            screenshots: crate::screenshot::game_dir(&opts.save_dir, &opts.game),
            base_fps,
            speed: Speed::Factor(1.0),
            fast_audio: opts.fast_audio,
            meter: SpeedMeter::new(base_fps, now),
            paused: false,
            // Rewind loads states: with loads refused it records nothing.
            rewind: Rewind::with_encoder(
                opts.rewind_seconds
                    .filter(|_| opts.state_load_block.is_none()),
                base_fps,
            ),
            rewinding: false,
            scrub: None,
            next_frame: now,
            fps: FpsMeter::new(now),
            advance: Advance::default(),
            sram,
            last_autosave: now,
            pace: PaceLog::new(now),
            undo: None,
            load_block: opts.state_load_block,
        };
        // The start's load (the newest save of all, or the slot the user picked): read before the
        // first frame, like the load it leads to. One load, said `resumed`. A newest save that does
        // not load (another game's, a broken one) is said, and the next newest is tried: the game
        // resumes from the newest good one. The slot the user picked has no fallback.
        let start_slots = match opts.resume {
            Resume::Off | Resume::Ask => Vec::new(),
            Resume::Newest => crate::saves::slots_newest_first(&lp.files),
            Resume::Slot(slot) => vec![slot],
        };
        if !start_slots.is_empty() && !lp.load_refused() {
            let loaded = start_slots
                .into_iter()
                .find(|&slot| match lp.load_undoable(slot) {
                    Ok(()) => true,
                    Err(error) => {
                        lp.send(Event::Error { error });
                        false
                    }
                });
            if let Some(slot) = loaded {
                lp.send(Event::StateLoaded {
                    slot,
                    resumed: true,
                });
                lp.say_lid_of(slot);
            }
        }
        lp
    }

    /// After a state of `slot` loaded: the lid its record holds, for the shell to put back (a
    /// core keeps no lid in its states). Nothing for a record without one.
    fn say_lid_of(&self, slot: u8) {
        if let Some(closed) = crate::saves::slot_meta(&self.files, slot).and_then(|m| m.lid_closed)
        {
            self.send(Event::StateLid { closed });
        }
    }

    fn writer(&self) -> Writer<'_> {
        Writer {
            files: &self.files,
            dead: &self.dead,
            writing: &self.shared.writing,
        }
    }

    /// False once the session is let go (abandoned, or a close that timed out).
    pub(super) fn alive(&self) -> bool {
        self.writer().alive()
    }

    pub(super) fn paused(&self) -> bool {
        self.paused
    }

    fn send(&self, event: Event) {
        let _ = self.events.send(event);
    }

    /// True, and `stateLoadUnsupported` sent, when this core would crash loading a state: the
    /// load (or rewind) asked for never reaches it.
    fn load_refused(&self) -> bool {
        let Some(reason) = self.load_block else {
            return false;
        };
        self.send(Event::Error {
            error: ErrorCode::StateLoadUnsupported { reason },
        });
        true
    }

    // ---- Commands ----

    /// Carries out one command at `now`.
    pub(super) fn command(&mut self, cmd: Command, now: Instant) -> Flow {
        match cmd {
            Command::SetSpeed(s) => self.set_speed(s, now),
            Command::SetPaused(p) => {
                if !p {
                    self.end_scrub(true);
                }
                self.set_paused(p, now);
            }
            Command::SaveState(slot) => {
                // What is saved is the moment shown.
                self.end_scrub(true);
                self.save_state(slot);
            }
            Command::LoadState(slot) => {
                self.end_scrub(false);
                self.load_state(slot);
            }
            Command::UndoLoad => {
                self.end_scrub(false);
                self.undo_load();
            }
            Command::UndoSave => self.undo_save(),
            Command::SetQuickSlot(slot) => {
                self.quick_slot = crate::quick_slot::clamp(slot);
                self.io.send(io::Job::QuickSlot(self.quick_slot));
            }
            Command::SetCoreOption { key, value } => self.core.set_core_option(key, value),
            Command::Reset => {
                self.end_scrub(false);
                self.core.reset();
                if !self.cheats.is_empty() {
                    self.send_cheats();
                }
                // The game starts over: what it was shaking is not what it asks again.
                self.shared.rumble.clear();
                self.set_unsaved(true);
            }
            Command::SetCheats(codes) => {
                self.cheats = codes;
                self.send_cheats();
            }
            Command::Rewind(on) => {
                self.end_scrub(true);
                self.set_rewinding(on);
            }
            Command::SetRewindLength(seconds) => self.set_rewind_length(seconds),
            Command::Scrub(seconds) => self.scrub(seconds),
            Command::SetFastAudio(policy) => self.set_fast_audio(policy),
            Command::SetAutosave(every) => self.autosave_every = every,
            Command::Screenshot(view) => self.screenshot(SystemTime::now(), view),
            Command::Flush(done) => {
                self.end_scrub(false);
                self.flush(now, done);
            }
            Command::Stop(exit) => {
                self.end_scrub(false);
                self.exit_save = exit;
                return Flow::Stop;
            }
        }
        Flow::Continue
    }

    /// The motors stay off while the game is paused or rewinding (no frame runs to turn them off
    /// again); what the core asked for is kept and goes on with it.
    fn hold_rumble(&self) {
        self.shared.rumble.hold(self.paused || self.rewinding);
    }

    /// The kept cheats to the core (an empty list clears them); said in the log when the core
    /// takes none and there were some to send.
    fn send_cheats(&mut self) {
        if !self.core.set_cheats(&self.cheats) && !self.cheats.is_empty() {
            log::warn!(
                "{} cheats not applied: the core takes none",
                self.cheats.len()
            );
        }
    }

    /// A pacing restart: the next frame is due now, the FPS window and the diagnostics start over.
    fn restart_pacing(&mut self, now: Instant) {
        self.next_frame = now;
        self.fps.restart(now);
        self.pace = PaceLog::new(now);
    }

    fn set_speed(&mut self, speed: Speed, now: Instant) {
        log::info!("pacing: speed set to {speed:?}");
        self.speed = speed;
        self.meter = SpeedMeter::new(self.base_fps, now);
        self.core.set_audio_speed(audio_speed(speed));
        if !speed.is_normal() && self.fast_audio == FastAudio::Mute {
            self.shared.audio.clear();
        }
        {
            let mut stats = self.shared.stats.lock();
            stats.speed = Some(speed);
            stats.fps_speed = None;
        }
        self.restart_pacing(now);
    }

    fn set_paused(&mut self, paused: bool, now: Instant) {
        if paused {
            // No frame runs while paused, so no check either: a change not written yet goes now.
            self.write_sram_if_changed(now, true);
        } else {
            // On screen, the resume question answered: the game is the user's from here.
            self.held = false;
        }
        self.paused = paused;
        self.hold_rumble();
        {
            // Paused, nothing runs: 0 frames/s, not the last second before it.
            let mut stats = self.shared.stats.lock();
            stats.paused = paused;
            stats.emu_fps = 0.0;
        }
        self.restart_pacing(now);
    }

    /// A quick save: serialized here, written by the worker (which says `stateSaved`). The
    /// worker keeps what the slot held; «Annulla» asks it back.
    fn save_state(&mut self, slot: u8) {
        if self.save_async(slot) {
            self.undo = Some(Undo::Save);
            // The user's save holds the game as it is (the worker sets it again if the write
            // fails).
            self.set_unsaved(false);
        }
    }

    /// [`super::Stats::unsaved`].
    fn set_unsaved(&self, unsaved: bool) {
        self.shared.stats.lock().unsaved = unsaved;
    }

    /// Serializes into `slot` and hands the write to the worker; false (and an error event) when
    /// the core cannot serialize.
    fn save_async(&mut self, slot: u8) -> bool {
        let Some((state, frame, lid_closed)) = self.serialize_now(slot) else {
            return false;
        };
        self.io.send(io::Job::Slot {
            slot,
            state,
            frame,
            lid_closed,
        });
        true
    }

    /// The state, the frame on screen and the lid at that moment, for a save into `slot` (named
    /// in the log and in the error a failure sends).
    fn serialize_now(&mut self, slot: u8) -> Option<(Vec<u8>, crate::frame::Frame, Option<bool>)> {
        let started = Instant::now();
        match self.core.serialize() {
            Ok(state) => {
                // A 3DS state on Vulkan takes a quarter of a second (Trello #98): seen in the log.
                log::info!(
                    "quick save: slot {slot}, state of {} KB taken in {:.1} ms",
                    state.len() / 1024,
                    started.elapsed().as_secs_f64() * 1000.0
                );
                Some((
                    state,
                    self.shared.frame.lock().clone(),
                    self.shared.lid.get(),
                ))
            }
            Err(e) => {
                log::warn!("quick save: slot {slot} not serialized: {e:#}");
                self.send(Event::Error {
                    error: ErrorCode::StateSaveFailed {
                        slot,
                        cause: crate::IoCause::of_any(&e),
                    },
                });
                None
            }
        }
    }

    fn load_state(&mut self, slot: u8) {
        if self.load_refused() {
            return;
        }
        // A save still being written lands first: the load reads the new file.
        self.io.sync();
        let loaded = self.load_undoable(slot);
        if loaded.is_ok() {
            self.io.send(io::Job::ForgetUndo);
            // The game is what the slot holds.
            self.set_unsaved(false);
        }
        let ok = loaded.is_ok();
        self.send(match loaded {
            Ok(()) => Event::StateLoaded {
                slot,
                resumed: false,
            },
            Err(error) => Event::Error { error },
        });
        if ok {
            self.say_lid_of(slot);
        }
    }

    /// [`load_slot`], keeping the state from before it for «Annulla» when it succeeds.
    fn load_undoable(&mut self, slot: u8) -> Result<(), ErrorCode> {
        let before = self.core.serialize().ok();
        load_slot(
            &mut self.core,
            &self.files,
            slot,
            self.slot_meta.content_id.as_deref(),
        )?;
        self.shared.rumble.clear();
        self.undo = before.map(Undo::Load);
        // Another state: the speed it ran at before says nothing about this one.
        self.advance.clear();
        Ok(())
    }

    fn undo_load(&mut self) {
        if self.load_refused() {
            return;
        }
        let event = match self.undo.take() {
            Some(Undo::Load(data)) => match self.core.unserialize(&data) {
                Ok(()) => {
                    self.shared.rumble.clear();
                    self.advance.clear();
                    // Back to the state from before the load: neither saved nor loaded.
                    self.set_unsaved(true);
                    Event::LoadUndone
                }
                Err(e) => {
                    log::warn!("undo load: the core refused the state from before: {e:#}");
                    Event::Error {
                        error: ErrorCode::UndoFailed,
                    }
                }
            },
            kept @ (Some(Undo::Save) | None) => {
                self.undo = kept;
                Event::Error {
                    error: ErrorCode::NothingToUndo,
                }
            }
        };
        self.send(event);
    }

    fn undo_save(&mut self) {
        match self.undo.take() {
            // The worker puts the slot back and says `saveUndone` (or why not).
            Some(Undo::Save) => {
                self.io.send(io::Job::UndoSave);
                // The slot gets back an older state than the game's.
                self.set_unsaved(true);
            }
            kept @ (Some(Undo::Load(_)) | None) => {
                self.undo = kept;
                self.send(Event::Error {
                    error: ErrorCode::NothingToUndo,
                });
            }
        }
    }

    fn set_rewinding(&mut self, on: bool) {
        // Rewinding loads states; letting it go is always fine (it never started).
        if on && self.load_refused() {
            return;
        }
        if on != self.rewinding {
            self.rewinding = on;
            // Silence while going back, and the motors off: the game's state is being replaced.
            self.hold_rumble();
            if on {
                self.shared.rumble.clear();
            }
            self.core.set_audio_enabled(!on);
            self.shared.audio.clear();
            self.shared.stats.lock().rewinding = on;
            // Once per real change; the channel send never blocks.
            self.send(Event::Rewinding { on });
        }
    }

    fn set_rewind_length(&mut self, seconds: Option<u32>) {
        // The states scrubbed over may go: the pause's own moment comes back first.
        self.end_scrub(false);
        // With loads refused rewind stays off whatever `speed.rew` says.
        self.rewind
            .set_seconds(seconds.filter(|_| self.load_block.is_none()));
        self.publish_rewind();
    }

    /// The rewind buffer's states, bytes and seconds into the stats.
    fn publish_rewind(&self) {
        let (states, bytes) = self.rewind.usage();
        let seconds = states.saturating_sub(1) as f64 * self.rewind.seconds_per_state();
        let mut stats = self.shared.stats.lock();
        (stats.rewind_states, stats.rewind_bytes) = (states, bytes);
        stats.rewind_seconds = seconds;
    }

    /// The pause's «Torna indietro»: shows the moment `seconds` before the pause (one frame run
    /// from its state, silent), nothing dropped. Only while paused, with rewind on and loads
    /// allowed; the first one keeps the game's own state to come back to.
    fn scrub(&mut self, seconds: f64) {
        if !self.paused || self.rewinding || self.load_refused() || !self.rewind.enabled() {
            return;
        }
        let per = self.rewind.seconds_per_state();
        if per <= 0.0 || !seconds.is_finite() {
            return;
        }
        let held = self.rewind.usage().0;
        // `as` saturates; the buffer's states bound it anyway.
        let back = ((seconds.max(0.0) / per).round() as usize).min(held.saturating_sub(1));
        if self.scrub.is_none() {
            let mut origin = Vec::new();
            if let Err(e) = self.core.serialize_into(&mut origin) {
                log::warn!("scrub: the game's state not kept, not scrubbing: {e:#}");
                return;
            }
            let frame = self.shared.frame.lock().clone();
            self.scrub = Some(Scrub {
                origin,
                frame,
                back: 0,
            });
        }
        let Some(scrub) = &mut self.scrub else {
            return;
        };
        let mut state = Vec::new();
        let shown = if back == 0 {
            Some(&scrub.origin)
        } else if self.rewind.peek(back, &mut state) {
            Some(&state)
        } else {
            None
        };
        let Some(shown) = shown else {
            log::warn!("scrub: {back} states back not rebuilt");
            return;
        };
        if let Err(e) = self.core.unserialize(shown) {
            log::warn!("scrub: state not loaded: {e:#}");
            return;
        }
        scrub.back = back;
        // One silent frame to show it; the state shown is loaded again exactly when kept.
        self.core.set_audio_enabled(false);
        self.core.refresh_input();
        self.core.run();
        self.core.set_audio_enabled(true);
        self.shared.audio.clear();
    }

    /// Ends the pause's «Torna indietro», if one is under way: `keep` goes on from the moment
    /// shown (the newer states dropped), otherwise (or when that moment cannot be rebuilt) the
    /// game is back at the pause's own state.
    fn end_scrub(&mut self, keep: bool) {
        let Some(scrub) = self.scrub.take() else {
            return;
        };
        let mut state = Vec::new();
        let kept = keep
            && scrub.back > 0
            && self.rewind.go_back(scrub.back)
            && self.rewind.peek(0, &mut state);
        let target = if kept { &state } else { &scrub.origin };
        if let Err(e) = self.core.unserialize(target) {
            log::warn!("scrub: the state to go on from not loaded: {e:#}");
        }
        if kept {
            self.set_unsaved(true);
        } else {
            // The pause's own picture too: the next save takes its thumbnail from it.
            self.show(scrub.frame);
        }
        self.publish_rewind();
    }

    /// Puts `frame` back on screen as a new one (the renderer draws it again).
    fn show(&self, frame: Frame) {
        {
            let mut shown = self.shared.frame.lock();
            let seq = shown.seq.wrapping_add(1);
            *shown = frame;
            shown.seq = seq;
        }
        if let Some(wake) = self.shared.frame_wake.lock().as_ref() {
            wake.notify();
        }
    }

    fn set_fast_audio(&mut self, policy: FastAudio) {
        self.fast_audio = policy;
        self.core.set_fast_audio(policy);
    }

    /// The frame on screen is cloned here (an `Arc`); composing it as shown and encoding the PNG
    /// are the I/O worker's.
    fn screenshot(&mut self, at: SystemTime, view: Option<crate::screenshot::AsShown>) {
        let frame = self.shared.frame.lock().clone();
        self.io.send(io::Job::Screenshot {
            frame,
            view,
            dir: self.screenshots.clone(),
            at,
        });
    }

    /// What closing would write, without closing (Android going to the background, where the
    /// process may be killed after this): waited for, after what is queued.
    fn flush(&mut self, now: Instant, done: Option<std::sync::mpsc::Sender<()>>) {
        self.io.sync();
        let written = self.exit_writes(ExitSave::Setting, |_| {});
        self.sram.written(self.core.sram(), now);
        // A state's failure has sent its own event; the in-game save's is sent here.
        if let Err(error @ ErrorCode::SaveFileFailed { .. }) = written {
            self.sram.retry(now);
            self.shared.sram_failing.store(true, Ordering::SeqCst);
            self.send(Event::Error { error });
        } else {
            self.shared.sram_failing.store(false, Ordering::SeqCst);
        }
        if let Some(done) = done {
            // Nobody waits any more (timed out): nothing to tell.
            let _ = done.send(());
        }
    }

    // ---- Frames ----

    /// One round of the loop after the commands: paused, nothing; otherwise one frame (or one
    /// step back while rewinding) and its bookkeeping at `now`.
    pub(super) fn step(&mut self, now: Instant) {
        if self.paused {
            return;
        }
        // The input this frame reads (the core takes it again at its own `input_poll`).
        self.core.refresh_input();
        if self.rewinding {
            // One state back, then one frame run to show it. With nothing left the game stays on
            // its picture (the frame count still moves: the thread is alive).
            let core = &mut self.core;
            match self.rewind.step_back(|state| core.unserialize(state)) {
                Some(Ok(())) => self.core.run(),
                Some(Err(e)) => log::warn!("rewind: state not loaded: {e:#}"),
                None => {}
            }
        } else {
            self.core.run();
            let core = &self.core;
            self.rewind.record(|buf| core.serialize_into(buf).is_ok());
        }
        {
            let mut stats = self.shared.stats.lock();
            stats.frames += 1;
            // A frame forward or a step back: the game is no longer what was saved or loaded.
            stats.unsaved = true;
        }
        self.publish_rewind();

        // The core changed its timing (`SET_SYSTEM_AV_INFO`, e.g. a mode switch): pacing, the
        // speed meter and rewind follow it from the next frame.
        if let Some(av) = self.core.take_av_change() {
            if let Some(new_fps) = changed_fps(self.base_fps, av.timing.fps) {
                log::info!(
                    "pacing: the core changed its rate from {:.4} to {new_fps:.4}",
                    self.base_fps
                );
                self.base_fps = new_fps;
                self.meter = SpeedMeter::new(new_fps, now);
                self.rewind.set_fps(new_fps);
                self.next_frame = now;
                self.fps.restart(now);
            }
        }

        // An automatic save every `saves.autoq`, only while the game runs, into the rotation
        // (the worker picks the member: no file read on this thread).
        if let Some(every) = self.autosave_every.filter(|_| !self.held) {
            if now.saturating_duration_since(self.last_autosave) >= every {
                // A failure is sent as an event; the next one tries again. A game that is not
                // advancing is not written over the good saves (#402).
                let taken = (!self.stalled())
                    .then(|| self.serialize_now(AUTO_SLOT))
                    .flatten();
                if let Some((state, frame, lid_closed)) = taken {
                    self.io.send(io::Job::Auto {
                        keep: self.autosave_keep,
                        state,
                        frame,
                        lid_closed,
                    });
                }
                self.last_autosave = now;
            }
        }

        // At Max the audio follows the measured speed.
        if self.speed == Speed::Max {
            if let Some(s) = self.meter.frame(now) {
                self.core.set_audio_speed(Some(s));
            }
        }

        if let Some(rate) = self.fps.frame(now) {
            self.advance
                .window(rate, nominal_fps(self.base_fps, self.speed));
            let mut stats = self.shared.stats.lock();
            stats.emu_fps = rate;
            stats.fps_speed = Some(self.speed);
        }

        self.write_sram_if_changed(now, false);
    }

    /// The in-game save, when it changed since the last write and is due ([`SramWatch::check`];
    /// `now_due`: at once, the game pausing): copied here, written by the worker (a failure is
    /// said, and the save written again).
    fn write_sram_if_changed(&mut self, now: Instant, now_due: bool) {
        if self.shared.sram_retry.swap(false, Ordering::SeqCst) {
            self.sram.retry(now);
        }
        if let Some(ram) = self.sram.check(self.core.sram(), now, now_due) {
            self.io.send(io::Job::Sram(ram));
        }
    }

    /// After a frame's work, at `now`: how long to sleep before the next one (at a fixed speed;
    /// at Max, or paused, never). Too far behind (a window dragged) it starts again from `now`
    /// without catching up.
    pub(super) fn pace(&mut self, now: Instant) -> Option<Duration> {
        if self.paused {
            return None;
        }
        let mut sleep = None;
        if let Speed::Factor(f) = self.speed {
            let period = Duration::from_secs_f64(1.0 / (self.base_fps * f64::from(f.max(0.05))));
            self.next_frame += period;
            if self.next_frame > now {
                sleep = Some(self.next_frame - now);
                self.pace.sleeps += 1;
            } else if now - self.next_frame > period * 4 {
                self.next_frame = now;
                self.pace.resets += 1;
            }
        }
        self.pace.frames += 1;
        let window = now.saturating_duration_since(self.pace.since);
        if window >= PACE_LOG_EVERY {
            log::info!(
                "pacing: {:.2} frames/s over {:.1} s (speed {:?}, base {:.4}, {} sleeps, {} resets)",
                f64::from(self.pace.frames) / window.as_secs_f64(),
                window.as_secs_f64(),
                self.speed,
                self.base_fps,
                self.pace.sleeps,
                self.pace.resets,
            );
            self.pace = PaceLog::new(now);
        }
        sleep
    }

    /// The frame's work, recorded while the headless example's `--timing` asks for it.
    pub(super) fn record_work(&self, work: Duration) {
        if let Some(times) = self.shared.frame_times.lock().as_mut() {
            times.push(u32::try_from(work.as_micros()).unwrap_or(u32::MAX));
        }
    }

    // ---- The end ----

    /// The in-game save, and the state `exit` asks for ([`ExitSave`]): one automatic save when
    /// `saves.autoexit` says so, the quick slot for «Salva e chiudi». Written here and waited
    /// for: closing and [`Command::Flush`] only. `starting` is told each write as it starts.
    fn exit_writes(&self, exit: ExitSave, starting: impl Fn(ExitStep)) -> ExitWrites {
        let slot = match exit {
            // Nothing was played: EmuDome writes nothing, the in-game save included.
            ExitSave::Nothing => return Ok(()),
            ExitSave::QuickSlot => Some(self.quick_slot),
            ExitSave::Setting | ExitSave::Skip => (!self.held
                && exit.writes_auto(self.autosave_on_exit)
                && !self.stalled())
            .then(|| {
                crate::saves::exit_auto_slot(
                    &self.files,
                    self.autosave_keep,
                    self.autosave_every,
                    SystemTime::now(),
                )
            }),
        };
        if self.core.sram().is_some() {
            starting(ExitStep::GameSave);
        }
        write_on_exit(&self.core, &self.writer(), slot, |core, slot| {
            starting(if crate::is_auto(slot) {
                ExitStep::AutoSave
            } else {
                ExitStep::QuickSlot
            });
            self.save_state_now(core, slot)
        })
    }

    /// True, and said in the log, when the game is not advancing ([`Advance::stalled`]): no
    /// automatic save then, so a broken state (another ROM's, #402) never rotates over the good
    /// ones. The user's own saves are not held back. Only the log says it, by the owner's choice: a
    /// notice would come back at every automatic save while the game stays stalled.
    fn stalled(&self) -> bool {
        let stalled = self.advance.stalled();
        if stalled {
            log::warn!(
                "automatic save skipped: the game ran below {}% of its speed for most of the last \
                 {} measured seconds",
                (SLOW_SHARE * 100.0).round(),
                self.advance.recent.len()
            );
        }
        stalled
    }

    fn save_state_now(&self, core: &C, slot: u8) -> Result<(), ErrorCode> {
        let writer = self.writer();
        match writer.state(core, slot) {
            Ok(true) => {
                writer.thumb(slot, &self.shared);
                let meta = SlotMeta {
                    lid_closed: self.shared.lid.get(),
                    ..self.slot_meta.clone()
                };
                let recorded = {
                    let _writing = writer.guard();
                    crate::saves::write_slot_meta(&self.files, slot, &meta, SystemTime::now())
                };
                if let Err(e) = recorded {
                    log::warn!("slot {slot} record not written: {e}");
                }
                if crate::is_auto(slot) {
                    self.shared.stats.lock().auto_saved_at = Some(SystemTime::now());
                }
                Ok(())
            }
            Ok(false) => Ok(()),
            Err(e) => {
                log::warn!("state of slot {slot} not written on exit: {e:#}");
                let error = ErrorCode::StateSaveFailed {
                    slot,
                    cause: crate::IoCause::of_any(&e),
                };
                self.send(Event::Error {
                    error: error.clone(),
                });
                Err(error)
            }
        }
    }

    /// The session's end: what the worker still has queued lands first (the exit writes are the
    /// newest), then the exit writes, the core unloaded, `Stopped` sent.
    pub(super) fn finish(mut self) -> ExitWrites {
        // The game is over: the controller's motors go off now, not after the exit writes.
        self.end_rumble();
        let io = std::mem::replace(&mut self.io, io::Io::Finished);
        io.finish();
        let written = self.exit_writes(self.exit_save, |step| {
            self.shared.exit_steps.lock().push(step);
        });
        // A core that keeps the save itself has no save RAM: its write is the unload, after the
        // others.
        if self.exit_save != ExitSave::Nothing
            && self.shared.saves_on_unload.load(Ordering::Relaxed)
        {
            self.shared.exit_steps.lock().push(ExitStep::GameSave);
        }
        let Self { core, events, .. } = self;
        core.end(false);
        let _ = events.send(Event::Stopped);
        written
    }

    /// The session is over: nothing vibrates any more, and a core thread that still calls the
    /// rumble interface finds it held.
    fn end_rumble(&self) {
        self.shared.rumble.hold(true);
        self.shared.rumble.clear();
    }

    /// A session that was let go: another session may be using this core's module now (the core
    /// is refused, but the module's globals are shared), so neither files nor unloading. The
    /// core stays loaded until the process ends; the worker is not waited for (it sees the
    /// session dead and writes nothing more).
    pub(super) fn let_go(self) {
        log::warn!("a let-go emulation thread ended: nothing written, the core left loaded");
        self.end_rumble();
        let Self { core, io, .. } = self;
        core.end(true);
        drop(io);
    }
}

/// The new frame rate when the core set a usable one that differs from `base` (a zero or broken
/// rate keeps the one in use).
pub(super) fn changed_fps(base: f64, new: f64) -> Option<f64> {
    (new.is_finite() && new > 0.0 && (new - base).abs() > 1e-9).then_some(new)
}

/// The speed the audio is made at: the factor, or None at Max until it is measured.
fn audio_speed(speed: Speed) -> Option<f64> {
    match speed {
        Speed::Factor(f) => Some(f64::from(f)),
        Speed::Max => None,
    }
}

/// The in-game save as last seen, to write it soon after the game changes it and never when it
/// did not (#401): a game writes its save over several frames, so a change is written once the
/// save has stayed the same for [`SRAM_SETTLE`], or [`SRAM_FLUSH_EVERY`] after it first changed.
struct SramWatch {
    seen: Vec<u8>,
    checked: Instant,
    /// The check that last saw a change.
    changed: Instant,
    /// The check before the first change not on the disk yet (the change came after it).
    pending_since: Option<Instant>,
}

impl SramWatch {
    /// `ram` is on the disk as it is.
    fn new(ram: Option<&[u8]>, now: Instant) -> Self {
        Self {
            seen: ram.map(<[u8]>::to_vec).unwrap_or_default(),
            checked: now,
            changed: now,
            pending_since: None,
        }
    }

    /// The save `ram` at `now`, compared at most every [`SRAM_CHECK_EVERY`] (`now_due`: compared
    /// and due at once): its bytes when a change is due to be written.
    fn check(&mut self, ram: Option<&[u8]>, now: Instant, now_due: bool) -> Option<Vec<u8>> {
        if !now_due && now.saturating_duration_since(self.checked) < SRAM_CHECK_EVERY {
            return None;
        }
        if let Some(ram) = ram.filter(|ram| *ram != self.seen.as_slice()) {
            self.seen.clear();
            self.seen.extend_from_slice(ram);
            self.pending_since.get_or_insert(self.checked);
            self.changed = now;
        }
        self.checked = now;
        let since = self.pending_since?;
        let due = now_due
            || now.saturating_duration_since(self.changed) >= SRAM_SETTLE
            || now.saturating_duration_since(since) >= SRAM_FLUSH_EVERY;
        due.then(|| {
            self.pending_since = None;
            self.seen.clone()
        })
    }

    /// The write failed: due again [`SRAM_FLUSH_EVERY`] from `now` (at once when the game
    /// pauses, sooner when it changes the save again).
    fn retry(&mut self, now: Instant) {
        self.pending_since = Some(now);
        self.changed = now + SRAM_FLUSH_EVERY;
    }

    /// `ram` was just written by someone else (a flush): nothing pending.
    fn written(&mut self, ram: Option<&[u8]>, now: Instant) {
        *self = Self::new(ram, now);
    }
}

/// Pacing diagnostics over one window: frames run, sleeps and resets.
struct PaceLog {
    since: Instant,
    frames: u32,
    sleeps: u32,
    resets: u32,
}

impl PaceLog {
    fn new(now: Instant) -> Self {
        Self {
            since: now,
            frames: 0,
            sleeps: 0,
            resets: 0,
        }
    }
}

/// Emulated frames per second, measured over windows of at least one second of running game.
///
/// Paused time is not running time: the window restarts on pause and on resume, otherwise
/// the last value before a pause would stay on show for as long as the game is paused
/// (Trello #57: a frozen `core 60.66` read as a game running 1.5 % fast) and the first
/// window after it would count the pause.
pub(super) struct FpsMeter {
    since: Instant,
    frames: u32,
}

impl FpsMeter {
    const WINDOW: Duration = Duration::from_secs(1);

    pub(super) fn new(now: Instant) -> Self {
        Self {
            since: now,
            frames: 0,
        }
    }

    /// Starts a new window with no frames (a pause, a resume, a speed change).
    pub(super) fn restart(&mut self, now: Instant) {
        *self = Self::new(now);
    }

    /// One frame run at `now`: the rate when a window just closed.
    pub(super) fn frame(&mut self, now: Instant) -> Option<f64> {
        self.frames += 1;
        let elapsed = now.saturating_duration_since(self.since);
        if elapsed < Self::WINDOW {
            return None;
        }
        let fps = f64::from(self.frames) / elapsed.as_secs_f64();
        self.restart(now);
        Some(fps)
    }
}

/// The game runs «slow» below this share of its nominal speed: a broken state (another ROM's,
/// #402) ran at 3-4 frames/s of 60; a heavy game on a weak phone runs well above it.
const SLOW_SHARE: f64 = 0.25;
/// How many one-second windows [`Advance`] keeps: the last half minute of running game.
const ADVANCE_WINDOWS: usize = 30;
/// Fewer windows than this say nothing (a game just started or just loaded, a test's few frames).
const ADVANCE_MIN: usize = 5;

/// Whether the game advances (#402): the last [`ADVANCE_WINDOWS`] measured seconds of running
/// game ([`FpsMeter`]: paused time is not counted), each slow or not. Cleared when a state is
/// loaded: the speed before it says nothing about the new one.
#[derive(Default)]
struct Advance {
    /// One per window, oldest first: true when it ran slow.
    recent: std::collections::VecDeque<bool>,
}

impl Advance {
    /// One window measured at `fps` while `nominal` was expected.
    fn window(&mut self, fps: f64, nominal: f64) {
        if self.recent.len() == ADVANCE_WINDOWS {
            self.recent.pop_front();
        }
        self.recent.push_back(fps < nominal * SLOW_SHARE);
    }

    fn clear(&mut self) {
        self.recent.clear();
    }

    /// Enough windows measured and most of them slow.
    fn stalled(&self) -> bool {
        let slow = self.recent.iter().filter(|slow| **slow).count();
        self.recent.len() >= ADVANCE_MIN && slow * 2 > self.recent.len()
    }
}

/// The frames per second the game should run at `speed`: a slower factor lowers it, a faster one
/// or Max does not (a weak device that cannot fast-forward is still advancing).
fn nominal_fps(base: f64, speed: Speed) -> f64 {
    match speed {
        Speed::Factor(f) => base * f64::from(f).min(1.0),
        Speed::Max => base,
    }
}

/// The pause's «Torna indietro» under way.
struct Scrub {
    /// The game's state at the pause: where it goes back to unless the moment shown is kept.
    origin: Vec<u8>,
    /// The picture at the pause.
    frame: Frame,
    /// Steps back in the rewind buffer shown now (0: the pause's own moment).
    back: usize,
}

/// What «Annulla» goes back to: the newest save or load only.
enum Undo {
    /// The game's state from before the last load.
    Load(Vec<u8>),
    /// The last save: the I/O worker holds what its slot held before it.
    Save,
}

/// Reads a slot and hands it to the core, telling an empty slot from a broken one. A slot whose
/// record names another game than `game` (the running one's content id) is refused before the
/// core sees it (#402: mGBA takes another ROM's state, says so only in its log, and runs broken);
/// a record without one (older than the field) loads as before.
fn load_slot(
    core: &mut impl Core,
    files: &GameFiles,
    slot: u8,
    game: Option<&str>,
) -> Result<(), ErrorCode> {
    // An `if` rather than a `match`: io::ErrorKind is non-exhaustive, so a match would need
    // the `_ =>` arm the workspace lints forbid.
    let data = std::fs::read(files.slot(slot)).map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            ErrorCode::SlotEmpty { slot }
        } else {
            log::warn!("slot {slot} not read: {e}");
            ErrorCode::StateLoadFailed {
                slot,
                cause: crate::IoCause::of(&e),
            }
        }
    })?;
    let recorded = crate::saves::slot_meta(files, slot).and_then(|m| m.content_id);
    if let (Some(recorded), Some(game)) = (recorded.as_deref(), game) {
        if recorded != game {
            log::warn!("slot {slot} not loaded: its state is of {recorded}, the game is {game}");
            return Err(ErrorCode::StateOtherGame { slot });
        }
    }
    core.unserialize(&data)
        .map_err(|_| ErrorCode::StateInvalid { slot })
}

/// Copies the in-game save on disk into a freshly loaded core. No file is a new game; any other
/// failure is an error: the game must not start, or its blank save would be written over the
/// file.
pub(super) fn load_sram(core: &mut impl Core, files: &GameFiles) -> std::io::Result<()> {
    let Some(ram) = core.sram_mut() else {
        return Ok(());
    };
    let data = match std::fs::read(&files.sram) {
        Ok(data) => data,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(e),
    };
    let n = ram.len().min(data.len());
    ram[..n].copy_from_slice(&data[..n]);
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::mpsc::{self, Receiver};
    use std::sync::Arc;
    use std::time::{Duration, Instant};

    use super::{EmuLoop, Flow};
    use crate::close_flow::ExitStep;
    use crate::core::GameFiles;
    use crate::core_profile::StateLoadBlock;
    use crate::error::ErrorCode;
    use crate::session::{
        Command, Event, ExitSave, Outbox, SessionOptions, Shared, Speed, AUTO_SLOT,
    };
    use crate::settings::test_dir::TestDir;
    use crate::speed_audio::FastAudio;
    use crate::testing::FakeCore;

    struct Rig {
        lp: EmuLoop<FakeCore>,
        events: Receiver<Event>,
        files: GameFiles,
        dead: Arc<AtomicBool>,
        t0: Instant,
        _dir: TestDir,
    }

    fn options(dir: &TestDir) -> SessionOptions {
        SessionOptions {
            core_path: dir.path("fake_libretro.dll"),
            game_path: dir.path("Game.gba"),
            game_file: None,
            system_dir: dir.path("system"),
            save_dir: dir.path("saves"),
            game: crate::GameKey::parse("gba:9a3e").unwrap(),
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
            fast_audio: FastAudio::Mute,
            video: Default::default(),
            vfs: false,
            sensors: crate::input::SensorSet::NONE,
        }
    }

    fn rig_with(name: &str, setup: impl FnOnce(&mut SessionOptions, &TestDir)) -> Rig {
        let dir = TestDir::new(name);
        let mut opts = options(&dir);
        setup(&mut opts, &dir);
        let files = GameFiles::new(&opts.save_dir, &opts.game);
        std::fs::create_dir_all(files.dir()).unwrap();
        let (tx, events) = mpsc::channel();
        let dead = Arc::new(AtomicBool::new(false));
        let outbox = Outbox {
            tx,
            dead: dead.clone(),
        };
        let t0 = Instant::now();
        let shared = Arc::new(Shared::default());
        let lp = EmuLoop::start(FakeCore::new(), &opts, shared, outbox, dead.clone(), t0);
        Rig {
            lp,
            events,
            files,
            dead,
            t0,
            _dir: dir,
        }
    }

    fn rig(name: &str) -> Rig {
        rig_with(name, |_, _| {})
    }

    impl Rig {
        /// `n` frames, all at the start time (no period passes).
        fn frames(&mut self, n: u32) {
            for _ in 0..n {
                self.lp.step(self.t0);
            }
        }

        fn at(&self, secs: u64) -> Instant {
            self.t0 + Duration::from_secs(secs)
        }

        fn cmd(&mut self, cmd: Command) -> Flow {
            let now = self.t0;
            self.lp.command(cmd, now)
        }

        fn counter(&self) -> u64 {
            self.lp.core.frames
        }

        /// Every event so far, once the worker's writes are done.
        fn events(&mut self) -> Vec<Event> {
            self.lp.io.sync();
            self.events.try_iter().collect()
        }

        fn on_disk(&self, path: &std::path::Path) -> Option<u64> {
            FakeCore::counter(&std::fs::read(path).ok()?)
        }
    }

    fn is_error(event: &Event, code: &ErrorCode) -> bool {
        matches!(event, Event::Error { error } if error == code)
    }

    #[test]
    fn a_failed_write_of_the_in_game_save_is_said_once_and_made_again() {
        let mut r = rig("loop-sram-retry");
        r.lp.core.hold_sram = true;
        r.lp.core.sram = 5u64.to_le_bytes().to_vec();
        // A folder where the `.sav` goes: the write fails.
        std::fs::create_dir_all(&r.files.sram).unwrap();
        let failed = |events: Vec<Event>| {
            events
                .iter()
                .filter(|e| {
                    matches!(
                        e,
                        Event::Error {
                            error: ErrorCode::SaveFileFailed { .. }
                        }
                    )
                })
                .count()
        };
        r.lp.step(r.at(1));
        r.lp.step(r.at(3));
        assert_eq!(failed(r.events()), 1);
        // The retry fails too: not said again.
        r.lp.step(r.at(4));
        r.lp.step(r.at(35));
        assert_eq!(failed(r.events()), 0);
        std::fs::remove_dir(&r.files.sram).unwrap();
        r.lp.step(r.at(36));
        r.lp.step(r.at(70));
        r.lp.io.sync();
        assert_eq!(r.on_disk(&r.files.sram), Some(5));
    }

    #[test]
    fn a_flush_that_cannot_write_the_in_game_save_says_so_and_writes_it_later() {
        let mut r = rig("loop-sram-flush-fail");
        r.frames(1);
        r.lp.core.hold_sram = true;
        std::fs::create_dir_all(&r.files.sram).unwrap();
        r.cmd(Command::Flush(None));
        assert!(r.events().iter().any(|e| matches!(
            e,
            Event::Error {
                error: ErrorCode::SaveFileFailed { .. }
            }
        )));
        std::fs::remove_dir(&r.files.sram).unwrap();
        r.lp.step(r.at(31));
        r.lp.io.sync();
        assert_eq!(r.on_disk(&r.files.sram), Some(1));
    }

    #[test]
    fn starting_says_started_and_resumes_the_auto_quick_save_when_asked() {
        let mut r = rig_with("loop-resume", |opts, dir| {
            opts.resume = crate::session::Resume::Newest;
            let auto = GameFiles::new(&opts.save_dir, &opts.game).slot(AUTO_SLOT);
            std::fs::create_dir_all(auto.parent().unwrap()).unwrap();
            std::fs::write(&auto, 9u64.to_le_bytes()).unwrap();
            let _ = dir;
        });
        assert_eq!(r.counter(), 9);
        let events = r.events();
        assert!(matches!(events.first(), Some(Event::Started { .. })));
        assert!(matches!(
            events.get(1),
            Some(Event::StateLoaded {
                slot: AUTO_SLOT,
                resumed: true
            })
        ));
        // The resume is undoable like any load.
        r.frames(2);
        r.cmd(Command::UndoLoad);
        assert_eq!(r.counter(), 0);
    }

    #[test]
    fn undoing_a_load_goes_back_once() {
        let mut r = rig("loop-undo-load");
        r.frames(3);
        r.cmd(Command::SaveState(1));
        r.frames(2);
        r.cmd(Command::LoadState(1));
        assert_eq!(r.counter(), 3);
        r.cmd(Command::UndoLoad);
        assert_eq!(r.counter(), 5);
        r.cmd(Command::UndoLoad);
        assert_eq!(r.counter(), 5);
        let events = r.events();
        assert!(events
            .iter()
            .any(|e| matches!(e, Event::StateSaved { slot: 1 })));
        // A load asked after the start is not the start's resume.
        assert!(events.iter().any(|e| matches!(
            e,
            Event::StateLoaded {
                slot: 1,
                resumed: false
            }
        )));
        assert!(events.iter().any(|e| matches!(e, Event::LoadUndone)));
        assert!(events
            .last()
            .is_some_and(|e| is_error(e, &ErrorCode::NothingToUndo)));
    }

    fn lid_events(events: &[Event]) -> Vec<bool> {
        events
            .iter()
            .filter_map(|e| {
                if let Event::StateLid { closed } = e {
                    Some(*closed)
                } else {
                    None
                }
            })
            .collect()
    }

    #[test]
    fn a_state_saved_with_the_lid_closed_brings_it_back_when_it_loads() {
        let mut r = rig("loop-lid-closed");
        r.lp.shared.lid.set(Some(true));
        r.frames(2);
        r.cmd(Command::SaveState(1));
        r.lp.io.sync();
        assert_eq!(
            crate::saves::slot_meta(&r.files, 1).and_then(|m| m.lid_closed),
            Some(true),
            "the record holds the lid"
        );
        // The game went on with the lid open; loading the state asks for it closed again, after
        // the load's own event.
        r.lp.shared.lid.set(Some(false));
        r.frames(2);
        r.cmd(Command::LoadState(1));
        let events = r.events();
        let loaded = events
            .iter()
            .position(|e| matches!(e, Event::StateLoaded { slot: 1, .. }))
            .unwrap();
        assert!(matches!(
            events.get(loaded + 1),
            Some(Event::StateLid { closed: true })
        ));
        assert_eq!(lid_events(&events), [true]);
    }

    #[test]
    fn a_state_saved_with_the_lid_open_asks_for_it_open() {
        let mut r = rig("loop-lid-open");
        r.lp.shared.lid.set(Some(false));
        r.cmd(Command::SaveState(2));
        r.lp.shared.lid.set(Some(true));
        r.cmd(Command::LoadState(2));
        assert_eq!(lid_events(&r.events()), [false]);
    }

    #[test]
    fn a_state_with_no_lid_in_its_record_leaves_the_lid_alone() {
        // A console with no lid records none, and loads without a word about it.
        let mut r = rig("loop-lid-none");
        r.cmd(Command::SaveState(1));
        r.cmd(Command::LoadState(1));
        assert!(lid_events(&r.events()).is_empty());
        assert_eq!(
            crate::saves::slot_meta(&r.files, 1).map(|m| m.lid_closed),
            Some(None)
        );
        // A record from before the lid was kept: the same.
        std::fs::write(
            r.files.meta(1),
            br#"{"core":"Fake","coreVersion":"1","appVersion":"0.1.0"}"#,
        )
        .unwrap();
        r.lp.shared.lid.set(Some(true));
        r.cmd(Command::LoadState(1));
        assert!(lid_events(&r.events()).is_empty());
    }

    #[test]
    fn an_automatic_save_and_the_exit_save_record_the_lid_too() {
        let mut r = rig_with("loop-lid-auto", |opts, _| {
            opts.autosave_every = Some(Duration::from_secs(60));
        });
        r.lp.shared.lid.set(Some(true));
        r.lp.step(r.at(61));
        r.lp.io.sync();
        assert_eq!(
            crate::saves::slot_meta(&r.files, AUTO_SLOT).and_then(|m| m.lid_closed),
            Some(true),
            "the periodic save"
        );
        // «Salva e chiudi» writes on the emulation thread, with the lid at that moment.
        r.lp.shared.lid.set(Some(false));
        let (files, _dir) = stop_as(r, ExitSave::QuickSlot);
        assert_eq!(
            crate::saves::slot_meta(&files, 1).and_then(|m| m.lid_closed),
            Some(false)
        );
    }

    #[test]
    fn undoing_a_save_puts_the_slot_back_until_a_load_replaces_it() {
        let mut r = rig("loop-undo-save");
        r.frames(2);
        r.cmd(Command::SaveState(1));
        r.frames(2);
        r.cmd(Command::SaveState(1));
        r.cmd(Command::UndoSave);
        let events = r.events();
        assert!(matches!(events.last(), Some(Event::SaveUndone { slot: 1 })));
        assert_eq!(r.on_disk(&r.files.slot(1)), Some(2));

        // A load is the newest action: the save's undo is gone.
        r.cmd(Command::SaveState(2));
        r.cmd(Command::LoadState(1));
        r.cmd(Command::UndoSave);
        let events = r.events();
        assert!(events
            .last()
            .is_some_and(|e| is_error(e, &ErrorCode::NothingToUndo)));
        // ...and the load's undo is still there.
        r.cmd(Command::UndoLoad);
        assert_eq!(r.counter(), 4);
    }

    #[test]
    fn loading_an_empty_or_broken_slot_says_which() {
        let mut r = rig("loop-load-errors");
        r.cmd(Command::LoadState(5));
        std::fs::write(r.files.slot(6), b"junk").unwrap();
        r.cmd(Command::LoadState(6));
        let events = r.events();
        assert!(events
            .iter()
            .any(|e| is_error(e, &ErrorCode::SlotEmpty { slot: 5 })));
        assert!(events
            .iter()
            .any(|e| is_error(e, &ErrorCode::StateInvalid { slot: 6 })));
        assert_eq!(r.counter(), 0);
    }

    #[test]
    fn rewind_goes_back_silently_and_a_pause_holds_it() {
        let mut r = rig_with("loop-rewind", |opts, _| opts.rewind_seconds = Some(10));
        // One frame at a time, the encoder keeping up (it skips states when it is behind).
        for _ in 0..20 {
            r.frames(1);
            r.lp.rewind.sync();
        }
        r.cmd(Command::Rewind(true));
        assert_eq!(r.lp.core.calls.lock().audio_enabled, Some(false));
        assert!(r.lp.shared.stats.lock().rewinding);
        r.frames(2);
        let back = r.counter();
        assert!(back < 20, "{back}");

        // Paused while rewinding: nothing moves, no pacing.
        r.cmd(Command::SetPaused(true));
        r.frames(3);
        assert_eq!(r.counter(), back);
        assert_eq!(r.lp.pace(r.t0), None);
        // Resumed, still rewinding: further back.
        r.cmd(Command::SetPaused(false));
        r.frames(2);
        assert!(r.counter() < back, "{} then {}", back, r.counter());

        // Rewind off: the sound comes back and the game goes forward again.
        r.cmd(Command::Rewind(false));
        assert_eq!(r.lp.core.calls.lock().audio_enabled, Some(true));
        let now = r.counter();
        r.frames(1);
        assert_eq!(r.counter(), now + 1);
    }

    /// #296: one start and one stop reach the interface, in order, whatever the requests
    /// repeat (a key and a pad both holding, a toggle asked twice).
    #[test]
    fn rewind_tells_the_interface_once_when_it_starts_and_once_when_it_stops() {
        let mut r = rig_with("loop-rewind-event", |opts, _| {
            opts.rewind_seconds = Some(10)
        });
        r.frames(3);
        let _ = r.events();
        r.cmd(Command::Rewind(false));
        r.cmd(Command::Rewind(true));
        r.cmd(Command::Rewind(true));
        r.frames(1);
        r.cmd(Command::Rewind(false));
        r.cmd(Command::Rewind(false));
        let seen: Vec<bool> = r
            .events()
            .iter()
            .filter_map(|e| {
                if let Event::Rewinding { on } = e {
                    Some(*on)
                } else {
                    None
                }
            })
            .collect();
        assert_eq!(seen, [true, false]);
    }

    /// #381: the pause's «Torna indietro» shows any moment back and forth, keeps the one shown
    /// when the game resumes, and goes back to the pause's own moment on a flush.
    #[test]
    fn scrubbing_in_the_pause_shows_keeps_or_gives_back() {
        let mut r = rig_with("loop-scrub", |opts, _| opts.rewind_seconds = Some(10));
        for _ in 0..40 {
            r.frames(1);
            r.lp.rewind.sync();
        }
        r.lp.publish_rewind();
        assert!(r.lp.shared.stats.lock().rewind_seconds > 0.5);
        // Not paused: nothing.
        r.cmd(Command::Scrub(0.2));
        assert_eq!(r.counter(), 40);

        r.cmd(Command::SetPaused(true));
        r.lp.shared.frame.lock().width = 1;
        r.cmd(Command::Scrub(0.2));
        // The picture the core draws for the moment shown.
        r.lp.shared.frame.lock().width = 2;
        let shown = r.counter();
        assert!(shown < 40, "{shown}");
        assert_eq!(
            r.lp.core.calls.lock().audio_enabled,
            Some(true),
            "the sound is back on"
        );
        // Forward again to the pause's own moment (one frame run to show it), then back.
        r.cmd(Command::Scrub(0.0));
        assert_eq!(r.counter(), 41);
        r.cmd(Command::Scrub(0.2));
        assert_eq!(r.counter(), shown);
        // A flush gives the game back as it was at the pause.
        r.cmd(Command::Flush(None));
        assert_eq!(r.counter(), 40);
        assert_eq!(r.lp.shared.frame.lock().width, 1, "the pause's picture");

        // Scrubbed and resumed: the game goes on from the moment shown, the newer ones gone.
        r.cmd(Command::Scrub(0.2));
        r.cmd(Command::SetPaused(false));
        assert_eq!(r.counter(), shown - 1, "exactly the state shown");
        let mut newest = Vec::new();
        assert!(r.lp.rewind.peek(0, &mut newest));
        assert_eq!(newest, (shown - 1).to_le_bytes());
        assert!(r.lp.shared.stats.lock().unsaved);
        r.frames(1);
        assert_eq!(r.counter(), shown);
    }

    /// Trello #93: a core that would crash loading a state never gets one; saving still works.
    #[test]
    fn with_state_loads_blocked_no_load_or_rewind_reaches_the_core() {
        let refused = ErrorCode::StateLoadUnsupported {
            reason: StateLoadBlock::VulkanNoTitleId,
        };
        let mut r = rig_with("loop-load-blocked", |opts, _| {
            opts.state_load_block = Some(StateLoadBlock::VulkanNoTitleId);
            opts.rewind_seconds = Some(10);
            // An auto quick save to resume from at the start: refused too.
            opts.resume = crate::session::Resume::Newest;
            let auto = GameFiles::new(&opts.save_dir, &opts.game).slot(AUTO_SLOT);
            std::fs::create_dir_all(auto.parent().unwrap()).unwrap();
            std::fs::write(&auto, 9u64.to_le_bytes()).unwrap();
        });
        assert_eq!(r.counter(), 0, "the auto quick save was not loaded");

        // Saving works.
        r.frames(3);
        r.cmd(Command::SaveState(1));
        r.frames(2);
        r.cmd(Command::LoadState(1));
        r.cmd(Command::LoadState(AUTO_SLOT));
        r.cmd(Command::UndoLoad);
        assert_eq!(r.counter(), 5);

        // Rewind: nothing recorded, nothing played back, the sound stays on.
        r.lp.rewind.sync();
        assert_eq!(r.lp.rewind.usage().0, 0);
        r.cmd(Command::SetRewindLength(Some(20)));
        r.frames(2);
        r.lp.rewind.sync();
        assert_eq!(r.lp.rewind.usage().0, 0);
        r.cmd(Command::Rewind(true));
        assert!(!r.lp.shared.stats.lock().rewinding);
        assert_eq!(r.lp.core.calls.lock().audio_enabled, None);
        r.frames(1);
        assert_eq!(r.counter(), 8, "the game went on forward");
        r.cmd(Command::Rewind(false));

        assert_eq!(r.lp.core.calls.lock().unserializes, 0);
        let events = r.events();
        assert_eq!(r.on_disk(&r.files.slot(1)), Some(3));
        let refusals = events.iter().filter(|e| is_error(e, &refused)).count();
        // The resume, two loads, the undo, the rewind; not its release.
        assert_eq!(refusals, 5, "{events:?}");
        assert!(events
            .iter()
            .any(|e| matches!(e, Event::StateSaved { slot: 1 })));
        assert!(!events
            .iter()
            .any(|e| matches!(e, Event::StateLoaded { .. } | Event::LoadUndone)));
    }

    #[test]
    fn the_auto_quick_save_follows_its_period_only_while_the_game_runs() {
        let mut r = rig_with("loop-autosave", |opts, _| {
            opts.autosave_every = Some(Duration::from_secs(60));
        });
        let auto = r.files.slot(AUTO_SLOT);
        r.frames(1);
        r.lp.step(r.at(30));
        r.lp.io.sync();
        assert!(!auto.exists());
        r.lp.step(r.at(61));
        r.lp.io.sync();
        assert_eq!(r.on_disk(&auto), Some(3));
        assert!(r.lp.shared.stats.lock().auto_saved_at.is_some());
        // The auto quick save says nothing (no «Salvato» toast).
        assert!(!r
            .events()
            .iter()
            .any(|e| matches!(e, Event::StateSaved { .. })));

        // Paused, no auto quick save however long it waits.
        std::fs::remove_file(&auto).unwrap();
        r.cmd(Command::SetPaused(true));
        r.lp.step(r.at(500));
        r.lp.io.sync();
        assert!(!auto.exists());
        r.cmd(Command::SetPaused(false));
        r.lp.step(r.at(500));
        r.lp.io.sync();
        assert!(auto.exists());
    }

    #[test]
    fn the_auto_quick_save_period_changes_while_the_game_runs() {
        // Opened with «Mai» (#475): turned on from the quick menu, it saves from then on.
        let mut r = rig_with("loop-autosave-live", |opts, _| opts.autosave_every = None);
        let auto = r.files.slot(AUTO_SLOT);
        r.frames(1);
        r.lp.step(r.at(120));
        r.lp.io.sync();
        assert!(!auto.exists());
        r.cmd(Command::SetAutosave(Some(Duration::from_secs(60))));
        r.lp.step(r.at(121));
        r.lp.io.sync();
        assert!(auto.exists(), "a minute had passed since the start");
        // And off again: none however long it runs.
        std::fs::remove_file(&auto).unwrap();
        r.cmd(Command::SetAutosave(None));
        r.lp.step(r.at(500));
        r.lp.io.sync();
        assert!(!auto.exists());
    }

    #[test]
    fn the_game_save_is_written_every_30_seconds() {
        let mut r = rig("loop-sram");
        r.frames(2);
        r.lp.step(r.at(10));
        r.lp.io.sync();
        assert!(!r.files.sram.exists());
        r.lp.step(r.at(31));
        r.lp.io.sync();
        assert_eq!(r.on_disk(&r.files.sram), Some(4));
    }

    /// Runs frames every 50 ms from `from_ms` to `to_ms` (game time since the rig's start).
    fn run_ms(r: &mut Rig, from_ms: u64, to_ms: u64) {
        for ms in (from_ms..=to_ms).step_by(50) {
            r.lp.step(r.t0 + Duration::from_millis(ms));
        }
        r.lp.io.sync();
    }

    fn sram_on_disk(r: &Rig) -> Option<Vec<u8>> {
        std::fs::read(&r.files.sram).ok()
    }

    #[test]
    fn an_in_game_save_written_in_two_steps_reaches_the_disk_soon_after_each() {
        // #401: a game writes its save a block at a time, seconds apart (a Pokémon game's two
        // slots); each block is on the disk within SRAM_SETTLE + 2 checks, without closing.
        let mut r = rig("loop-sram-steps");
        r.lp.core.hold_sram = true;
        run_ms(&mut r, 0, 2000);
        // Nothing changed: nothing written.
        assert_eq!(sram_on_disk(&r), None);

        r.lp.core.sram = vec![1, 1, 0, 0, 0, 0, 0, 0];
        run_ms(&mut r, 2050, 2100);
        // Still being written (it might go on): not yet.
        assert_eq!(sram_on_disk(&r), None);
        run_ms(&mut r, 2150, 3600);
        assert_eq!(sram_on_disk(&r), Some(vec![1, 1, 0, 0, 0, 0, 0, 0]));

        r.lp.core.sram = vec![1, 1, 0, 0, 2, 2, 0, 0];
        run_ms(&mut r, 3650, 5200);
        assert_eq!(sram_on_disk(&r), Some(vec![1, 1, 0, 0, 2, 2, 0, 0]));
        // The game goes on and its save does not change: no write again.
        std::fs::remove_file(&r.files.sram).unwrap();
        run_ms(&mut r, 5250, 40_000);
        assert_eq!(sram_on_disk(&r), None);
    }

    #[test]
    fn pausing_writes_a_change_to_the_in_game_save_at_once() {
        let mut r = rig("loop-sram-pause");
        r.lp.core.hold_sram = true;
        r.lp.core.sram = vec![3; 8];
        run_ms(&mut r, 0, 100);
        r.cmd(Command::SetPaused(true));
        r.lp.io.sync();
        assert_eq!(sram_on_disk(&r), Some(vec![3; 8]));
    }

    #[test]
    fn a_game_that_never_stops_writing_its_save_is_written_every_30_seconds() {
        let mut r = rig("loop-sram-busy");
        // The fake core's save changes every frame: it never settles.
        run_ms(&mut r, 0, 29_900);
        assert_eq!(sram_on_disk(&r), None);
        run_ms(&mut r, 29_950, 30_300);
        assert!(sram_on_disk(&r).is_some());
    }

    #[test]
    fn a_flush_leaves_nothing_pending_for_the_save_it_wrote() {
        let mut r = rig("loop-sram-flush");
        r.lp.core.hold_sram = true;
        r.lp.core.sram = vec![4; 8];
        run_ms(&mut r, 0, 300);
        // Android going to the background: the save on the disk at once.
        r.cmd(Command::Flush(None));
        assert_eq!(sram_on_disk(&r), Some(vec![4; 8]));
        std::fs::remove_file(&r.files.sram).unwrap();
        run_ms(&mut r, 350, 5000);
        assert_eq!(sram_on_disk(&r), None);
    }

    fn near(sleep: Option<Duration>, ms: f64) -> bool {
        sleep.is_some_and(|d| (d.as_secs_f64() * 1000.0 - ms).abs() < 0.01)
    }

    #[test]
    fn pacing_sleeps_one_period_and_restarts_when_far_behind() {
        let mut r = rig("loop-pacing");
        r.frames(1);
        assert!(near(r.lp.pace(r.t0), 1000.0 / 60.0));
        // A second late (a window dragged): no burst to catch up, the clock starts again.
        let late = r.at(1);
        assert_eq!(r.lp.pace(late), None);
        assert!(near(r.lp.pace(late), 1000.0 / 60.0));
    }

    #[test]
    fn speed_pause_and_a_new_core_rate_restart_the_pacing() {
        let mut r = rig("loop-pacing-resets");
        r.frames(1);
        let _ = r.lp.pace(r.t0);
        let _ = r.lp.pace(r.t0);
        // Twice as fast: half a period, counted from the change.
        let t1 = r.at(5);
        r.lp.command(Command::SetSpeed(Speed::Factor(2.0)), t1);
        assert!(near(r.lp.pace(t1), 1000.0 / 120.0));
        assert_eq!(
            r.lp.core.calls.lock().audio_speed,
            Some(Some(2.0)),
            "the audio follows the speed"
        );
        // At Max nothing waits.
        r.lp.command(Command::SetSpeed(Speed::Max), t1);
        assert_eq!(r.lp.pace(t1), None);
        assert_eq!(r.lp.core.calls.lock().audio_speed, Some(None));
        // A pause and a resume start the clock from the resume.
        let t2 = r.at(9);
        r.lp.command(Command::SetSpeed(Speed::Factor(1.0)), t2);
        r.lp.command(Command::SetPaused(true), t2);
        let t3 = r.at(40);
        r.lp.command(Command::SetPaused(false), t3);
        assert!(near(r.lp.pace(t3), 1000.0 / 60.0));
        assert_eq!(r.lp.shared.stats.lock().emu_fps, 0.0);
        // The core changes its rate: the period follows from the next frame.
        r.lp.core.next_fps = Some(30.0);
        let t4 = r.at(41);
        r.lp.step(t4);
        assert!(near(r.lp.pace(t4), 1000.0 / 30.0));
    }

    #[test]
    fn the_rate_names_the_speed_it_was_measured_at() {
        let mut r = rig("loop-fps-speed");
        let speed = |r: &Rig| r.lp.shared.stats.lock().fps_speed;
        // A second at 1×: its rate is 1×'s.
        r.lp.step(r.at(0));
        r.lp.step(r.at(1));
        assert_eq!(speed(&r), Some(Speed::Factor(1.0)));
        // A change of speed: no rate until a second at the new one has run.
        r.lp.command(Command::SetSpeed(Speed::Factor(4.0)), r.at(1));
        assert_eq!(speed(&r), None);
        r.lp.step(r.at(1));
        assert_eq!(speed(&r), None);
        r.lp.step(r.at(2));
        assert_eq!(speed(&r), Some(Speed::Factor(4.0)));
    }

    #[test]
    fn reset_options_and_audio_reach_the_core() {
        let mut r = rig("loop-core-calls");
        r.frames(3);
        r.cmd(Command::Reset);
        assert_eq!(r.counter(), 0);
        r.cmd(Command::SetCoreOption {
            key: "mgba_skip_bios".into(),
            value: "ON".into(),
        });
        r.cmd(Command::SetFastAudio(FastAudio::KeepPitch));
        let calls = r.lp.core.calls.lock().clone();
        assert_eq!(calls.resets, 1);
        assert_eq!(
            calls.options,
            vec![("mgba_skip_bios".to_owned(), "ON".to_owned())]
        );
        assert_eq!(calls.fast_audio, Some(FastAudio::KeepPitch));
    }

    #[test]
    fn a_flush_writes_what_closing_would_and_the_game_goes_on() {
        let mut r = rig("loop-flush");
        r.frames(4);
        let (done, flushed) = std::sync::mpsc::channel();
        assert_eq!(r.cmd(Command::Flush(Some(done))), Flow::Continue);
        // Told once the writes are on the disk.
        assert_eq!(flushed.try_recv(), Ok(()));
        assert_eq!(r.on_disk(&r.files.sram), Some(4));
        assert_eq!(r.on_disk(&r.files.slot(AUTO_SLOT)), Some(4));
        r.frames(1);
        assert_eq!(r.counter(), 5);
        assert_eq!(r.cmd(Command::Flush(None)), Flow::Continue);
        assert_eq!(r.on_disk(&r.files.sram), Some(5));
    }

    #[test]
    fn stopping_writes_the_exit_saves_and_unloads_the_core() {
        let mut r = rig("loop-finish");
        r.frames(6);
        assert_eq!(r.cmd(Command::Stop(ExitSave::Setting)), Flow::Stop);
        let calls = r.lp.core.calls.clone();
        let Rig {
            lp, events, files, ..
        } = r;
        assert_eq!(lp.finish(), Ok(()));
        assert_eq!(calls.lock().ended, Some(false));
        assert_eq!(
            FakeCore::counter(&std::fs::read(&files.sram).unwrap()),
            Some(6)
        );
        assert_eq!(
            FakeCore::counter(&std::fs::read(files.slot(AUTO_SLOT)).unwrap()),
            Some(6)
        );
        assert!(matches!(events.try_iter().last(), Some(Event::Stopped)));
    }

    /// The motors the core asked for are off while the game is paused or rewinding, back with it,
    /// forgotten at a reset or a load, and off for good once the session ends.
    #[test]
    fn the_motors_are_off_while_paused_rewinding_or_over() {
        use crate::rumble::Levels;
        use libretro_sys::{RETRO_RUMBLE_STRONG, RETRO_RUMBLE_WEAK};

        let mut r = rig_with("loop-rumble", |opts, _| opts.rewind_seconds = Some(5));
        let shared = r.lp.shared.clone();
        let on = Levels {
            strong: 40_000,
            weak: 10_000,
        };
        let ask = |levels: Levels| {
            assert!(shared.rumble.set(0, RETRO_RUMBLE_STRONG, levels.strong));
            assert!(shared.rumble.set(0, RETRO_RUMBLE_WEAK, levels.weak));
        };
        ask(on);
        r.frames(2);
        assert_eq!(shared.rumble.levels(0), on);

        r.cmd(Command::SetPaused(true));
        assert_eq!(shared.rumble.levels(0), Levels::OFF);
        r.cmd(Command::SetPaused(false));
        assert_eq!(
            shared.rumble.levels(0),
            on,
            "the core's ask goes on with the game"
        );

        r.cmd(Command::Rewind(true));
        assert_eq!(shared.rumble.levels(0), Levels::OFF);
        r.cmd(Command::Rewind(false));
        // Going back replaced the game's state: the core says it again if it still vibrates.
        assert_eq!(shared.rumble.levels(0), Levels::OFF);

        ask(on);
        r.cmd(Command::Reset);
        assert_eq!(shared.rumble.levels(0), Levels::OFF);

        ask(on);
        r.cmd(Command::SaveState(1));
        r.frames(1);
        r.cmd(Command::LoadState(1));
        assert_eq!(shared.rumble.levels(0), Levels::OFF);

        ask(on);
        assert_eq!(shared.rumble.levels(0), on);
        assert_eq!(r.cmd(Command::Stop(ExitSave::Setting)), Flow::Stop);
        let Rig { lp, .. } = r;
        assert_eq!(lp.finish(), Ok(()));
        assert_eq!(shared.rumble.levels(0), Levels::OFF);
        // A thread of the core that still calls after the end changes nothing audible.
        ask(on);
        assert_eq!(shared.rumble.levels(0), Levels::OFF);
    }

    /// Every file of the game's folder with its bytes, sorted by name.
    fn folder(files: &GameFiles) -> Vec<(String, Vec<u8>)> {
        let mut all: Vec<(String, Vec<u8>)> = std::fs::read_dir(files.dir())
            .unwrap()
            .map(|e| {
                let e = e.unwrap();
                (
                    e.file_name().to_string_lossy().into_owned(),
                    std::fs::read(e.path()).unwrap(),
                )
            })
            .collect();
        all.sort();
        all
    }

    /// Ends the loop with `Stop(exit)` and the exit writes done; the folder is kept (its guard
    /// returned) for the test to read.
    fn stop_as(mut r: Rig, exit: ExitSave) -> (GameFiles, TestDir) {
        assert_eq!(r.cmd(Command::Stop(exit)), Flow::Stop);
        let Rig {
            lp, files, _dir, ..
        } = r;
        assert_eq!(lp.finish(), Ok(()));
        (files, _dir)
    }

    #[test]
    fn a_core_that_saves_as_it_unloads_has_that_write_named_last() {
        for (name, exit, expected) in [
            (
                "loop-steps-unload",
                ExitSave::Setting,
                vec![ExitStep::GameSave, ExitStep::AutoSave, ExitStep::GameSave],
            ),
            ("loop-steps-unload-nothing", ExitSave::Nothing, Vec::new()),
        ] {
            let mut r = rig(name);
            r.frames(2);
            let shared = r.lp.shared.clone();
            shared.saves_on_unload.store(true, Ordering::Relaxed);
            let _kept = stop_as(r, exit);
            assert_eq!(*shared.exit_steps.lock(), expected, "{name}");
        }
    }

    #[test]
    fn stopping_says_each_exit_write_and_a_flush_says_none() {
        for (name, exit, expected) in [
            (
                "loop-steps-auto",
                ExitSave::Setting,
                vec![ExitStep::GameSave, ExitStep::AutoSave],
            ),
            (
                "loop-steps-quick",
                ExitSave::QuickSlot,
                vec![ExitStep::GameSave, ExitStep::QuickSlot],
            ),
            ("loop-steps-skip", ExitSave::Skip, vec![ExitStep::GameSave]),
            ("loop-steps-nothing", ExitSave::Nothing, Vec::new()),
        ] {
            let mut r = rig(name);
            r.frames(2);
            r.cmd(Command::Flush(None));
            let shared = r.lp.shared.clone();
            assert!(shared.exit_steps.lock().is_empty(), "{name}: a flush");
            let _kept = stop_as(r, exit);
            assert_eq!(*shared.exit_steps.lock(), expected, "{name}");
        }
    }

    #[test]
    fn closing_with_skip_leaves_the_auto_quick_save_untouched_and_writes_the_in_game_save() {
        // `saves.autoexit` is on in the rig: skipping beats it.
        let mut r = rig("loop-exit-skip");
        r.frames(3);
        r.cmd(Command::Flush(None));
        assert_eq!(r.on_disk(&r.files.slot(AUTO_SLOT)), Some(3));
        r.frames(4);
        let before: Vec<_> = folder(&r.files)
            .into_iter()
            .filter(|(name, _)| name != "game.sav")
            .collect();
        let (files, _dir) = stop_as(r, ExitSave::Skip);
        // The auto quick save, whatever else sits beside it, is byte for byte what it was...
        let after: Vec<_> = folder(&files)
            .into_iter()
            .filter(|(name, _)| name != "game.sav")
            .collect();
        assert_eq!(after, before);
        assert_eq!(
            FakeCore::counter(&std::fs::read(files.slot(AUTO_SLOT)).unwrap()),
            Some(3)
        );
        // ...and the in-game save is the one of the close.
        assert_eq!(
            FakeCore::counter(&std::fs::read(&files.sram).unwrap()),
            Some(7)
        );
    }

    #[test]
    fn closing_with_skip_writes_no_auto_quick_save_where_there_was_none() {
        let mut r = rig("loop-exit-skip-none");
        r.frames(5);
        let (files, _dir) = stop_as(r, ExitSave::Skip);
        assert!(!files.slot(AUTO_SLOT).exists());
        assert!(!files.thumb(AUTO_SLOT).exists());
        assert_eq!(
            FakeCore::counter(&std::fs::read(&files.sram).unwrap()),
            Some(5)
        );
    }

    #[test]
    fn closing_with_nothing_leaves_every_file_as_it_was_autoexit_on_included() {
        // `saves.autoexit` is on in the rig: «Torna alla libreria» from the resume question beats it.
        let mut r = rig("loop-exit-nothing");
        r.frames(3);
        r.cmd(Command::Flush(None));
        assert_eq!(r.on_disk(&r.files.slot(AUTO_SLOT)), Some(3));
        r.frames(4);
        let before = folder(&r.files);
        let (files, _dir) = stop_as(r, ExitSave::Nothing);
        // The in-game save too: byte for byte what it was, no automatic save, no slot.
        assert_eq!(folder(&files), before);
        assert_eq!(
            FakeCore::counter(&std::fs::read(&files.sram).unwrap()),
            Some(3)
        );
    }

    /// The rotation's files only (the automatic saves, their pictures and records), byte for byte.
    fn auto_files(files: &GameFiles) -> Vec<(String, Vec<u8>)> {
        folder(files)
            .into_iter()
            .filter(|(name, _)| name.starts_with("auto"))
            .collect()
    }

    #[test]
    fn held_for_the_resume_question_a_flush_and_a_close_write_no_automatic_save() {
        // `saves.autoexit` is on in the rig; the user's progress sits in the automatic save.
        let mut r = rig_with("loop-held-close", |opts, _| {
            opts.resume = crate::session::Resume::Ask;
        });
        std::fs::write(r.files.slot(AUTO_SLOT), b"the user's progress").unwrap();
        let before = auto_files(&r.files);
        r.frames(3);
        r.cmd(Command::SetPaused(true));
        // Android going to the background while the question is up.
        r.cmd(Command::Flush(None));
        assert_eq!(auto_files(&r.files), before);
        // The window closed, or the app quit, still on the question.
        let (files, _dir) = stop_as(r, ExitSave::Setting);
        assert_eq!(auto_files(&files), before);
        // The in-game save is written as always.
        assert_eq!(
            FakeCore::counter(&std::fs::read(&files.sram).unwrap()),
            Some(3)
        );
    }

    #[test]
    fn after_the_first_unpause_a_held_session_saves_as_before() {
        let mut r = rig_with("loop-held-answered", |opts, _| {
            opts.resume = crate::session::Resume::Ask;
        });
        r.frames(2);
        r.cmd(Command::SetPaused(true));
        r.cmd(Command::SetPaused(false));
        r.frames(3);
        r.cmd(Command::Flush(None));
        assert_eq!(r.on_disk(&r.files.slot(AUTO_SLOT)), Some(5));
    }

    #[test]
    fn held_behind_the_opening_scene_a_close_writes_no_automatic_save() {
        // The shell's opening scene (`hold_until_shown`): paused, never seen, then the window
        // closed. `saves.autoexit` is on in the rig.
        let mut r = rig_with("loop-held-scene", |opts, _| {
            opts.hold_until_shown = true;
        });
        std::fs::write(r.files.slot(AUTO_SLOT), b"the user's progress").unwrap();
        let before = auto_files(&r.files);
        r.frames(2);
        r.cmd(Command::SetPaused(true));
        r.cmd(Command::Flush(None));
        assert_eq!(auto_files(&r.files), before);
        let (files, _dir) = stop_as(r, ExitSave::Setting);
        assert_eq!(auto_files(&files), before);
        // The in-game save is written as always.
        assert!(files.sram.is_file());
    }

    #[test]
    fn once_the_shell_lets_the_shown_game_go_it_saves_as_before() {
        let mut r = rig_with("loop-held-shown", |opts, _| {
            opts.hold_until_shown = true;
        });
        r.frames(2);
        r.cmd(Command::SetPaused(true));
        r.cmd(Command::SetPaused(false));
        r.frames(3);
        r.cmd(Command::Flush(None));
        assert_eq!(r.on_disk(&r.files.slot(AUTO_SLOT)), Some(5));
    }

    #[test]
    fn closing_with_nothing_writes_no_file_where_there_was_none() {
        let mut r = rig("loop-exit-nothing-none");
        r.frames(5);
        let (files, _dir) = stop_as(r, ExitSave::Nothing);
        assert!(!files.sram.exists());
        assert!(!files.slot(AUTO_SLOT).exists());
        assert!(!files.thumb(AUTO_SLOT).exists());
    }

    #[test]
    fn a_plain_stop_follows_saves_autoexit() {
        let mut r = rig_with("loop-exit-setting-off", |opts, _| {
            opts.autosave_on_exit = false;
        });
        r.frames(4);
        let (files, _dir) = stop_as(r, ExitSave::Setting);
        assert!(files.sram.is_file());
        assert!(!files.slot(AUTO_SLOT).exists());
    }

    #[test]
    fn only_save_and_close_writes_a_numbered_slot() {
        for (name, exit) in [
            ("loop-exit-slots-skip", ExitSave::Skip),
            ("loop-exit-slots-setting", ExitSave::Setting),
        ] {
            let mut r = rig(name);
            r.frames(4);
            let (files, _dir) = stop_as(r, exit);
            for slot in 1..=10 {
                assert!(!files.slot(slot).exists(), "{name}: slot {slot}");
                assert!(!files.thumb(slot).exists(), "{name}: thumb {slot}");
            }
        }
    }

    #[test]
    fn exit_save_decides_the_auto_quick_save_over_the_setting() {
        assert!(ExitSave::Setting.writes_auto(true));
        assert!(!ExitSave::Setting.writes_auto(false));
        assert!(!ExitSave::QuickSlot.writes_auto(true));
        assert!(!ExitSave::QuickSlot.writes_auto(false));
        assert!(!ExitSave::Skip.writes_auto(true));
        assert!(!ExitSave::Skip.writes_auto(false));
        assert!(!ExitSave::Nothing.writes_auto(true));
        assert!(!ExitSave::Nothing.writes_auto(false));
        assert_eq!(ExitSave::default(), ExitSave::Setting);
    }

    #[test]
    fn exit_save_is_sent_as_camel_case_words() {
        for (exit, word) in [
            (ExitSave::Setting, "setting"),
            (ExitSave::QuickSlot, "quickSlot"),
            (ExitSave::Skip, "skip"),
            (ExitSave::Nothing, "nothing"),
        ] {
            assert_eq!(serde_json::to_value(exit).unwrap(), word);
            assert_eq!(
                serde_json::from_value::<ExitSave>(word.into()).unwrap(),
                exit
            );
        }
    }

    #[test]
    fn a_let_go_loop_writes_nothing_and_leaves_the_core_loaded() {
        let mut r = rig("loop-let-go");
        r.frames(6);
        r.dead.store(true, Ordering::SeqCst);
        assert!(!r.lp.alive());
        let calls = r.lp.core.calls.clone();
        let Rig { lp, files, .. } = r;
        lp.let_go();
        assert_eq!(calls.lock().ended, Some(true));
        assert!(!files.sram.exists());
        assert!(!files.slot(AUTO_SLOT).exists());
    }

    #[test]
    fn the_cheats_go_to_the_core_as_they_are_sent_and_an_empty_list_clears_them() {
        let mut r = rig("loop-cheats");
        let codes = vec!["02000000 00000063".to_owned()];
        assert_eq!(r.cmd(Command::SetCheats(codes.clone())), Flow::Continue);
        assert_eq!(r.lp.core.calls.lock().cheats, Some(codes));
        r.cmd(Command::SetCheats(Vec::new()));
        assert_eq!(r.lp.core.calls.lock().cheats, Some(Vec::new()));
        assert!(r.events().iter().all(|e| !matches!(e, Event::Error { .. })));
    }

    #[test]
    fn a_reset_sends_the_cheats_again_from_the_loops_own_copy() {
        let mut r = rig("loop-cheats-reset");
        // Nothing kept: a reset does not touch the core's cheats.
        r.cmd(Command::Reset);
        assert_eq!(r.lp.core.calls.lock().cheats, None);
        let codes = vec![
            "02000000 00000063".to_owned(),
            "12000004 00000001".to_owned(),
        ];
        r.cmd(Command::SetCheats(codes.clone()));
        // A core that forgets them when the game starts over.
        r.lp.core.calls.lock().cheats = None;
        r.cmd(Command::Reset);
        assert_eq!(r.lp.core.calls.lock().cheats, Some(codes));
        r.cmd(Command::SetCheats(Vec::new()));
        r.lp.core.calls.lock().cheats = None;
        r.cmd(Command::Reset);
        assert_eq!(r.lp.core.calls.lock().cheats, None);
    }

    #[test]
    fn a_games_cheats_file_survives_every_way_its_session_ends_even_when_it_is_unreadable() {
        for (name, readable) in [
            ("loop-cheats-exit", true),
            ("loop-cheats-exit-broken", false),
        ] {
            let mut r = rig(name);
            let path = r.files.cheats();
            let cheats = vec![crate::cheats::Cheat {
                format: crate::cheats::CheatFormat::Auto,
                name: "Soldi".into(),
                code: "02000000 00000063".into(),
                enabled: true,
            }];
            if readable {
                crate::cheats::write(&r.files, &cheats).unwrap();
            } else {
                std::fs::write(&path, b"{ broken").unwrap();
            }
            let before = std::fs::read(&path).unwrap();
            let codes = crate::cheats::restore(&r.files);
            assert_eq!(codes.len(), usize::from(readable), "{name}");
            r.cmd(Command::SetCheats(codes));
            r.frames(3);
            // The ways a game writes on its way out: a state, a flush (Android's background), a
            // reset, the stop that ends the session.
            r.cmd(Command::SaveState(2));
            r.cmd(Command::Flush(None));
            r.cmd(Command::Reset);
            r.cmd(Command::SetCheats(Vec::new()));
            r.cmd(Command::Stop(ExitSave::Setting));
            let Rig { lp, files, .. } = r;
            assert_eq!(lp.finish(), Ok(()), "{name}");
            assert_eq!(std::fs::read(&path).unwrap(), before, "{name}");
            if readable {
                assert!(matches!(
                    crate::cheats::read(&files),
                    crate::cheats::Found::Cheats(c) if c == cheats
                ));
            }
        }
    }

    #[test]
    fn the_quick_slot_is_recorded_clamped_and_restored_when_the_game_opens_again() {
        let mut r = rig("loop-quick-slot");
        assert_eq!(crate::quick_slot::restore(&r.files), 1);
        r.cmd(Command::SetQuickSlot(4));
        assert!(r.events().iter().all(|e| !matches!(e, Event::Error { .. })));
        assert_eq!(
            crate::quick_slot::read(&r.files),
            crate::quick_slot::Found::Slot(4)
        );
        // Out of range: the nearest quick slot.
        r.cmd(Command::SetQuickSlot(0));
        r.events();
        assert_eq!(crate::quick_slot::restore(&r.files), 1);
        r.cmd(Command::SetQuickSlot(77));
        r.cmd(Command::Stop(ExitSave::Setting));
        let Rig { lp, files, .. } = r;
        assert_eq!(lp.finish(), Ok(()));
        // The next open reads what the last session wrote.
        assert_eq!(crate::quick_slot::restore(&files), crate::quick_slot::LAST);
    }

    #[test]
    fn an_unreadable_quick_slot_is_left_as_it_is_until_the_user_moves_it() {
        let mut r = rig("loop-quick-slot-broken");
        let path = r.files.quick_slot();
        std::fs::write(&path, b"{ broken").unwrap();
        assert_eq!(crate::quick_slot::restore(&r.files), 1);
        r.frames(3);
        r.cmd(Command::SaveState(2));
        r.cmd(Command::Flush(None));
        r.events();
        assert_eq!(std::fs::read(&path).unwrap(), b"{ broken");
        // A change the user makes is the one thing that writes it again.
        r.cmd(Command::SetQuickSlot(3));
        r.events();
        assert_eq!(crate::quick_slot::restore(&r.files), 3);
    }

    fn unsaved(r: &Rig) -> bool {
        r.lp.shared.stats.lock().unsaved
    }

    /// «Chiudere senza salvare?»: the game moved since the user's last quick save or load.
    #[test]
    fn unsaved_follows_the_frames_and_the_users_saves_and_loads() {
        let mut r = rig_with("loop-unsaved", |opts, _| {
            opts.autosave_every = Some(Duration::from_secs(60));
            opts.rewind_seconds = Some(10);
        });
        assert!(!unsaved(&r), "nothing ran yet");
        // Paused, nothing runs: still nothing to save.
        r.cmd(Command::SetPaused(true));
        r.frames(3);
        assert!(!unsaved(&r));
        r.cmd(Command::SetPaused(false));
        r.frames(1);
        assert!(unsaved(&r), "a frame ran");

        r.cmd(Command::SaveState(2));
        assert!(!unsaved(&r), "the user saved");
        r.events();
        assert!(!unsaved(&r), "the write landed");
        r.frames(1);
        assert!(unsaved(&r));

        // The auto quick save the app writes does not count.
        r.lp.step(r.at(61));
        r.lp.io.sync();
        assert!(r.files.slot(AUTO_SLOT).exists());
        assert!(unsaved(&r));

        r.cmd(Command::LoadState(2));
        assert!(!unsaved(&r), "the user loaded");
        r.cmd(Command::UndoLoad);
        assert!(unsaved(&r), "the load was undone");

        r.cmd(Command::SaveState(3));
        assert!(!unsaved(&r));
        r.cmd(Command::UndoSave);
        assert!(unsaved(&r), "the save was undone");

        // Nothing to undo leaves it as it is.
        r.cmd(Command::SaveState(3));
        r.cmd(Command::UndoLoad);
        assert!(!unsaved(&r));

        // Rewinding changes the game too.
        for _ in 0..5 {
            r.frames(1);
            r.lp.rewind.sync();
        }
        r.cmd(Command::SaveState(3));
        r.cmd(Command::Rewind(true));
        r.frames(1);
        assert!(unsaved(&r), "rewound");
        r.cmd(Command::Rewind(false));

        r.cmd(Command::SaveState(3));
        r.cmd(Command::Reset);
        assert!(unsaved(&r), "reset");
    }

    #[test]
    fn a_quick_save_that_fails_leaves_the_game_unsaved() {
        let mut r = rig("loop-unsaved-failed");
        r.frames(2);
        // A folder where the slot's file goes: the write cannot land.
        std::fs::create_dir_all(r.files.slot(4)).unwrap();
        r.cmd(Command::SaveState(4));
        let events = r.events();
        assert!(events.iter().any(|e| matches!(
            e,
            Event::Error {
                error: ErrorCode::StateSaveFailed { slot: 4, .. }
            }
        )));
        assert!(unsaved(&r));
        // A core that cannot serialize never cleared it.
        r.lp.core.no_states = true;
        r.cmd(Command::SaveState(5));
        assert!(unsaved(&r));
    }

    #[test]
    fn a_let_go_session_does_not_record_the_quick_slot() {
        let mut r = rig("loop-quick-slot-let-go");
        r.dead.store(true, Ordering::SeqCst);
        r.cmd(Command::SetQuickSlot(6));
        r.events();
        assert!(!r.files.quick_slot().exists());
    }

    // ---- The saves model (#197): automatic saves in turn, none on a close unless asked ----

    /// The automatic saves on disk, by slot, with the counter each holds.
    fn autos(files: &GameFiles) -> Vec<(u8, Option<u64>)> {
        crate::AUTO_SLOTS
            .into_iter()
            .filter_map(|slot| {
                let bytes = std::fs::read(files.slot(slot)).ok()?;
                Some((slot, FakeCore::counter(&bytes)))
            })
            .collect()
    }

    #[test]
    fn periodic_saves_rotate_over_keep_members() {
        let mut r = rig_with("loop-rotate", |opts, _| {
            opts.autosave_every = Some(Duration::from_secs(60));
            opts.autosave_keep = 2;
        });
        r.lp.step(r.at(61));
        r.lp.io.sync();
        assert_eq!(autos(&r.files), vec![(0, Some(1))]);
        r.lp.step(r.at(122));
        r.lp.io.sync();
        assert_eq!(autos(&r.files), vec![(0, Some(1)), (102, Some(2))]);
        // Two kept: the third goes over the oldest.
        r.lp.step(r.at(183));
        r.lp.io.sync();
        assert_eq!(autos(&r.files), vec![(0, Some(3)), (102, Some(2))]);
    }

    #[test]
    fn a_close_writes_no_automatic_save_with_autoexit_off() {
        let mut r = rig_with("loop-close-off", |opts, _| opts.autosave_on_exit = false);
        r.frames(3);
        let (files, _dir) = stop_as(r, ExitSave::Setting);
        assert_eq!(autos(&files), vec![]);
        assert_eq!(
            FakeCore::counter(&std::fs::read(&files.sram).unwrap()),
            Some(3)
        );
    }

    #[test]
    fn a_flush_writes_no_automatic_save_with_autoexit_off() {
        let mut r = rig_with("loop-flush-off", |opts, _| opts.autosave_on_exit = false);
        r.frames(2);
        r.cmd(Command::Flush(None));
        assert_eq!(autos(&r.files), vec![]);
        assert_eq!(r.on_disk(&r.files.sram), Some(2));
    }

    #[test]
    fn a_close_with_autoexit_on_writes_one_member() {
        let mut r = rig("loop-close-on");
        r.frames(3);
        r.cmd(Command::Flush(None));
        assert_eq!(autos(&r.files), vec![(0, Some(3))]);
        r.frames(4);
        let (files, _dir) = stop_as(r, ExitSave::Setting);
        // The earlier one stays as the backup.
        assert_eq!(autos(&files), vec![(0, Some(3)), (102, Some(7))]);
    }

    #[test]
    fn save_and_close_writes_the_quick_slot() {
        let mut r = rig_with("loop-close-quick", |opts, _| opts.quick_slot = 2);
        r.cmd(Command::SetQuickSlot(4));
        r.frames(3);
        let (files, _dir) = stop_as(r, ExitSave::QuickSlot);
        assert_eq!(
            FakeCore::counter(&std::fs::read(files.slot(4)).unwrap()),
            Some(3)
        );
        // The fake core draws no frame, so no thumbnail: its record says the save is the user's.
        assert!(files.meta(4).exists());
        assert!(!files.slot(2).exists());
        assert_eq!(autos(&files), vec![]);
    }

    #[test]
    fn resume_loads_the_newest_of_all() {
        let mut r = rig_with("loop-resume-newest", |opts, _| {
            opts.resume = crate::session::Resume::Newest;
            let files = GameFiles::new(&opts.save_dir, &opts.game);
            std::fs::create_dir_all(files.dir()).unwrap();
            let save = |slot: u8, counter: u64, at_ms: u64| {
                std::fs::write(files.slot(slot), counter.to_le_bytes()).unwrap();
                let meta = format!(
                    r#"{{"core":"Fake","coreVersion":"1","appVersion":"t","savedAtMs":{at_ms}}}"#
                );
                std::fs::write(files.meta(slot), meta).unwrap();
            };
            save(AUTO_SLOT, 9, 100);
            save(2, 5, 300);
            save(103, 7, 200);
        });
        assert_eq!(r.counter(), 5);
        assert!(r.events().iter().any(|e| matches!(
            e,
            Event::StateLoaded {
                slot: 2,
                resumed: true
            }
        )));
    }

    /// #257: the library's «Riprendi» (V03) starts from the slot it names as the start's one load,
    /// said `resumed`, whatever the newest save is; its undo goes back to the game's start.
    #[test]
    fn a_picked_slot_is_the_starts_one_load() {
        let mut r = rig_with("loop-resume-slot", |opts, _| {
            opts.resume = crate::session::Resume::Slot(1);
            let files = GameFiles::new(&opts.save_dir, &opts.game);
            std::fs::create_dir_all(files.dir()).unwrap();
            let save = |slot: u8, counter: u64, at_ms: u64| {
                std::fs::write(files.slot(slot), counter.to_le_bytes()).unwrap();
                let meta = format!(
                    r#"{{"core":"Fake","coreVersion":"1","appVersion":"t","savedAtMs":{at_ms}}}"#
                );
                std::fs::write(files.meta(slot), meta).unwrap();
            };
            save(1, 4, 100);
            save(AUTO_SLOT, 9, 300);
        });
        assert_eq!(r.counter(), 4);
        let loads: Vec<_> = r
            .events()
            .into_iter()
            .filter(|e| matches!(e, Event::StateLoaded { .. }))
            .collect();
        assert!(matches!(
            loads.as_slice(),
            [Event::StateLoaded {
                slot: 1,
                resumed: true
            }]
        ));
        r.frames(2);
        r.cmd(Command::UndoLoad);
        assert_eq!(r.counter(), 0);
    }

    #[test]
    fn a_picked_slot_with_no_file_says_why_and_the_game_starts() {
        let mut r = rig_with("loop-resume-slot-missing", |opts, _| {
            opts.resume = crate::session::Resume::Slot(3);
        });
        assert_eq!(r.counter(), 0);
        let events = r.events();
        assert!(!events
            .iter()
            .any(|e| matches!(e, Event::StateLoaded { .. })));
        assert!(events
            .iter()
            .any(|e| is_error(e, &ErrorCode::SlotEmpty { slot: 3 })));
    }

    // ---- #402: a state of another game, and a game that does not advance ----

    /// Writes slot `slot` holding `counter`, its record naming `content_id` (None: a record from
    /// before the field).
    fn state_of(files: &GameFiles, slot: u8, counter: u64, content_id: Option<&str>) {
        std::fs::create_dir_all(files.dir()).unwrap();
        std::fs::write(files.slot(slot), counter.to_le_bytes()).unwrap();
        let id = content_id
            .map(|id| format!(r#","contentId":"{id}""#))
            .unwrap_or_default();
        let meta = format!(
            r#"{{"core":"Fake","coreVersion":"1","appVersion":"t","savedAtMs":{counter}{id}}}"#
        );
        std::fs::write(files.meta(slot), meta).unwrap();
    }

    #[test]
    fn a_state_of_another_game_is_refused_and_the_game_goes_on_untouched() {
        let mut r = rig("loop-other-game");
        // The rig's game is gba:9a3e.
        state_of(&r.files, 1, 40, Some("gba:9a3e"));
        state_of(&r.files, 2, 50, Some("gba:ffff"));
        state_of(&r.files, 3, 60, None);
        r.frames(3);
        r.cmd(Command::LoadState(2));
        assert_eq!(r.counter(), 3);
        assert_eq!(r.lp.core.calls.lock().unserializes, 0);
        let events = r.events();
        assert!(events
            .iter()
            .any(|e| is_error(e, &ErrorCode::StateOtherGame { slot: 2 })));
        assert!(!events
            .iter()
            .any(|e| matches!(e, Event::StateLoaded { .. })));
        // Nothing to undo: no load happened. The game keeps running.
        r.cmd(Command::UndoLoad);
        assert!(r
            .events()
            .iter()
            .any(|e| is_error(e, &ErrorCode::NothingToUndo)));
        r.frames(1);
        assert_eq!(r.counter(), 4);

        // Its own game's state loads; a record from before the field too.
        r.cmd(Command::LoadState(1));
        assert_eq!(r.counter(), 40);
        r.cmd(Command::LoadState(3));
        assert_eq!(r.counter(), 60);
    }

    #[test]
    fn a_save_records_the_game_and_loads_back_like_one_synced_from_another_device() {
        let mut r = rig("loop-own-game");
        r.frames(3);
        r.cmd(Command::SaveState(1));
        r.events();
        let meta = crate::saves::slot_meta(&r.files, 1).unwrap();
        assert_eq!(meta.content_id.as_deref(), Some("gba:9a3e"));
        r.frames(2);
        r.cmd(Command::LoadState(1));
        assert_eq!(r.counter(), 3);
        // Another device, another EmuDome version, the same ROM: the same content id.
        std::fs::write(r.files.slot(2), 8u64.to_le_bytes()).unwrap();
        std::fs::write(
            r.files.meta(2),
            br#"{"core":"Fake","coreVersion":"0.9","appVersion":"0.0.1","savedAtMs":1,"contentId":"gba:9a3e","lidClosed":false}"#,
        )
        .unwrap();
        r.cmd(Command::LoadState(2));
        assert_eq!(r.counter(), 8);
    }

    #[test]
    fn the_start_refuses_a_newest_save_of_another_game_and_resumes_from_the_newest_good_one() {
        let mut r = rig_with("loop-resume-other-game", |opts, _| {
            opts.resume = crate::session::Resume::Newest;
            let files = GameFiles::new(&opts.save_dir, &opts.game);
            state_of(&files, AUTO_SLOT, 9, Some("gba:9a3e"));
            state_of(&files, 6, 70, Some("gba:ffff"));
        });
        assert_eq!(r.counter(), 9);
        let events = r.events();
        assert!(events
            .iter()
            .any(|e| is_error(e, &ErrorCode::StateOtherGame { slot: 6 })));
        let loaded: Vec<_> = events
            .iter()
            .filter_map(|e| {
                if let Event::StateLoaded { slot, resumed } = e {
                    Some((*slot, *resumed))
                } else {
                    None
                }
            })
            .collect();
        assert_eq!(loaded, vec![(AUTO_SLOT, true)]);
    }

    #[test]
    fn the_slot_the_user_picked_has_no_fallback() {
        let mut r = rig_with("loop-resume-slot-other-game", |opts, _| {
            opts.resume = crate::session::Resume::Slot(6);
            let files = GameFiles::new(&opts.save_dir, &opts.game);
            state_of(&files, AUTO_SLOT, 9, Some("gba:9a3e"));
            state_of(&files, 6, 70, Some("gba:ffff"));
        });
        assert_eq!(r.counter(), 0);
        let events = r.events();
        assert!(events
            .iter()
            .any(|e| is_error(e, &ErrorCode::StateOtherGame { slot: 6 })));
        assert!(!events
            .iter()
            .any(|e| matches!(e, Event::StateLoaded { .. })));
    }

    impl Rig {
        /// Frames at `fps` from second `from` to second `to` of the rig's clock.
        fn run(&mut self, from: f64, to: f64, fps: f64) {
            let n = ((to - from) * fps) as u32;
            for i in 0..n {
                let at = self.t0 + Duration::from_secs_f64(from + f64::from(i) / fps);
                self.lp.step(at);
            }
            self.lp.io.sync();
        }
    }

    #[test]
    fn a_game_that_does_not_advance_writes_no_automatic_save_over_the_good_ones() {
        let mut r = rig_with("loop-stalled", |opts, _| {
            opts.autosave_every = Some(Duration::from_secs(60));
            opts.autosave_keep = 2;
        });
        // A minute at full speed: one automatic save.
        r.run(0.0, 61.0, 60.0);
        let good = autos(&r.files);
        assert_eq!(good.len(), 1);
        // A broken state: 3 frames/s for three minutes. No periodic save lands.
        r.run(61.0, 241.0, 3.0);
        assert_eq!(autos(&r.files), good);
        // Nor does the close's (`saves.autoexit` on in the rig), nor a flush's.
        r.cmd(Command::Flush(None));
        assert_eq!(autos(&r.files), good);
        let (files, _dir) = stop_as(r, ExitSave::Setting);
        assert_eq!(autos(&files), good);
    }

    #[test]
    fn a_game_at_full_speed_still_rotates_and_a_load_clears_the_slow_record() {
        let mut r = rig_with("loop-advancing", |opts, _| {
            opts.autosave_every = Some(Duration::from_secs(60));
            opts.autosave_keep = 2;
        });
        r.run(0.0, 30.0, 3.0);
        assert!(r.lp.advance.stalled());
        // A load: the slow seconds before it say nothing about the state now running.
        r.cmd(Command::SaveState(1));
        r.cmd(Command::LoadState(1));
        assert!(!r.lp.advance.stalled());
        r.run(30.0, 125.0, 60.0);
        let autos = autos(&r.files);
        assert_eq!(
            autos.iter().map(|(slot, _)| *slot).collect::<Vec<_>>(),
            vec![0, 102]
        );
        // The rotation's own rule: none of the members was skipped.
        assert!(autos.iter().all(|(_, counter)| counter.is_some()));
    }

    #[test]
    fn slow_means_below_a_quarter_of_the_speed_asked_for_most_of_the_last_seconds() {
        let mut a = super::Advance::default();
        for _ in 0..4 {
            a.window(3.0, 60.0);
        }
        // Too few seconds to tell.
        assert!(!a.stalled());
        a.window(3.0, 60.0);
        assert!(a.stalled());
        // Half a minute at full speed outweighs them.
        for _ in 0..super::ADVANCE_WINDOWS {
            a.window(60.0, 60.0);
        }
        assert!(!a.stalled());
        // Slow motion asks for less; fast forward or Max not more than 1×.
        assert_eq!(super::nominal_fps(60.0, Speed::Factor(0.25)), 15.0);
        assert_eq!(super::nominal_fps(60.0, Speed::Factor(4.0)), 60.0);
        assert_eq!(super::nominal_fps(60.0, Speed::Max), 60.0);
        // A heavy game at 20 frames/s of 60 is advancing.
        let mut heavy = super::Advance::default();
        for _ in 0..super::ADVANCE_WINDOWS {
            heavy.window(20.0, 60.0);
        }
        assert!(!heavy.stalled());
    }
}
