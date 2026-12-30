//! The open game and everything that lives exactly as long as it does (Trello #81).
//!
//! One [`GameSession`] in the app owns the running [`Session`], the real-time readers' handle
//! ([`CurrentShared`]), the key of the game whose files are in use, and the per-game parts that
//! start and stop with it ([`Hooks`]: the native renderer's source, the settings session, the core
//! options that follow the settings, the library's play time). Every way a game starts goes
//! through [`GameSession::open`]; every way it ends goes through [`GameSession::take`] (the close
//! flow, `closing.rs`), [`GameSession::close`] (in place, `RunEvent::Exit` only) or
//! [`GameSession::abandon`] (E11). A new per-game part is one more `Hooks`, in one place.
//!
//! No Tauri here: the app builds the hooks around its `AppHandle` (`lib.rs`), the tests run real
//! sessions on `emudome_core::testing::FakeCore`.

use std::sync::Arc;
use std::time::Duration;

use emudome_core::close_flow::ExitStep;
use emudome_core::core_profile::CoreId;
use emudome_core::settings::core_values::MappedOption;
use emudome_core::{
    Closed, Command, ConsoleId, ErrorCode, ExitSave, ExitWrites, GameKey, Session, Shared,
};
use parking_lot::Mutex;

use crate::CurrentShared;

/// A game that just started: what the per-game parts need to know.
pub struct Opened {
    pub key: GameKey,
    pub core: CoreId,
    pub console: ConsoleId,
    /// A library game: its play time counts.
    pub library: bool,
    /// The core options it opened with (from the settings).
    pub core_options: Vec<MappedOption>,
    pub shared: Arc<Shared>,
}

type OpenedFn = Box<dyn Fn(&Opened) + Send + Sync>;
type ClosedFn = Box<dyn Fn() + Send + Sync>;

/// A check of what one game's session left behind, run once after its thread ended (Azahar's own
/// folder, Trello #97): taken with [`Leaving::take_after_end`] by the close flow's worker and run
/// off every lock. A game let go ([`Leaving::abandon`], [`Leaving::close`] on `RunEvent::Exit`)
/// drops it unrun: its thread may still be writing, or the app is exiting.
pub type AfterEnd = Box<dyn FnOnce() + Send>;

/// A part of the app that lives as long as a game is open: told when one opens, and when it
/// leaves (before its thread is waited for). Opened in the order given, closed in reverse.
pub struct Hooks {
    opened: OpenedFn,
    closed: ClosedFn,
}

impl Hooks {
    pub fn new(
        opened: impl Fn(&Opened) + Send + Sync + 'static,
        closed: impl Fn() + Send + Sync + 'static,
    ) -> Self {
        Self {
            opened: Box::new(opened),
            closed: Box::new(closed),
        }
    }
}

/// The running game.
struct Running {
    session: Session,
    key: GameKey,
    core: CoreId,
    after_end: Option<AfterEnd>,
}

/// The key of the game whose files are in use: set when it opens, cleared once its thread has
/// ended (the Saves screen refuses that game's files until then).
type InUse = Arc<Mutex<Option<GameKey>>>;

/// A game on its way open ([`GameSession::opening`]): held for as long as the open runs, the
/// session holding its files ([`GameSession::in_use`]) from when it starts.
pub struct Opening {
    games: InUse,
    key: GameKey,
}

impl Drop for Opening {
    fn drop(&mut self) {
        free(&self.games, &self.key);
    }
}

pub struct GameSession {
    running: Mutex<Option<Running>>,
    current: CurrentShared,
    in_use: InUse,
    opening: InUse,
    hooks: Vec<Hooks>,
    /// Held for the whole of an in-place close or an abandon: a second one waits for the first,
    /// so the app never quits before the exit writes are done. The emulation thread never takes
    /// it.
    ending: Mutex<()>,
}

impl GameSession {
    pub fn new(current: CurrentShared, hooks: Vec<Hooks>) -> Self {
        Self {
            running: Mutex::new(None),
            current,
            in_use: Arc::default(),
            opening: Arc::default(),
            hooks,
            ending: Mutex::new(()),
        }
    }

    /// The open game's shared state, for the real-time readers (no lock).
    pub fn current(&self) -> &CurrentShared {
        &self.current
    }

    pub fn is_open(&self) -> bool {
        self.running.lock().is_some()
    }

    /// The game whose files are in use: open, or closing until its thread ends.
    pub fn in_use(&self) -> Option<GameKey> {
        self.in_use.lock().clone()
    }

    /// `game` is about to be opened: its files are the core's until the answer is dropped,
    /// and from then on while its session holds them. One open at a time (`AppState::opening`).
    #[must_use]
    pub fn opening(&self, game: &GameKey) -> Opening {
        *self.opening.lock() = Some(game.clone());
        Opening {
            games: self.opening.clone(),
            key: game.clone(),
        }
    }

    /// Whether `game` is opening or its files are in use: no sync of them runs by itself.
    pub fn holds(&self, game: &GameKey) -> bool {
        self.opening.lock().as_ref() == Some(game) || self.in_use.lock().as_ref() == Some(game)
    }

    /// `saveGameOpen` while `game` [`Self::holds`]: nothing else may write its files then.
    pub fn refuse_held(&self, game: &GameKey) -> Result<(), ErrorCode> {
        if self.holds(game) {
            return Err(ErrorCode::SaveGameOpen);
        }
        Ok(())
    }

    /// The game opening, or else the one whose files are in use.
    pub fn held(&self) -> Option<GameKey> {
        let opening = self.opening.lock().clone();
        opening.or_else(|| self.in_use())
    }

    /// A command to the open game; `noGame` without one.
    pub fn send(&self, cmd: Command) -> Result<(), ErrorCode> {
        match self.running.lock().as_ref() {
            Some(r) => {
                r.session.send(cmd);
                Ok(())
            }
            None => Err(ErrorCode::NoGame),
        }
    }

    /// A command to `game` if it is the open game; false otherwise (closed, or another game).
    pub fn send_to(&self, game: &GameKey, cmd: Command) -> bool {
        match self.running.lock().as_ref() {
            Some(r) if &r.key == game => {
                r.session.send(cmd);
                true
            }
            Some(_) | None => false,
        }
    }

    /// A started session becomes the open game: the real-time readers see it, then each part
    /// is told. The previous game must be closed first (the close flow does it). `after_end`
    /// runs once its thread ended ([`AfterEnd`]).
    pub fn open(&self, session: Session, opened: &Opened, after_end: Option<AfterEnd>) {
        let previous = {
            let mut running = self.running.lock();
            let previous = running.take();
            *running = Some(Running {
                session,
                key: opened.key.clone(),
                core: opened.core,
                after_end,
            });
            previous
        };
        if let Some(previous) = previous {
            // Never happens through the commands (opening closes first): closed in place.
            log::error!("a game opened over another one: closing the old one in place");
            drop(previous.session);
        }
        self.current.store(Some(opened.shared.clone()));
        *self.in_use.lock() = Some(opened.key.clone());
        for hooks in &self.hooks {
            (hooks.opened)(opened);
        }
    }

    /// Takes the open game out of the app (the parts told, in reverse order; the real-time
    /// readers let go), its thread still running: the caller stops it and waits for it.
    pub fn take(&self) -> Option<Leaving> {
        for hooks in self.hooks.iter().rev() {
            (hooks.closed)();
        }
        self.current.store(None);
        // Taken out first: the lock is not held while the thread is waited for.
        let running = self.running.lock().take()?;
        Some(Leaving {
            session: running.session,
            key: running.key,
            core: running.core,
            in_use: self.in_use.clone(),
            after_end: running.after_end,
        })
    }

    /// Ends the open game in place (`Session::close`, `timeout` with no save write in progress): only
    /// for `RunEvent::Exit`, which cannot wait (every other way out goes through the close flow).
    /// `Some` with how it ended.
    pub fn close(&self, timeout: Duration) -> Option<(CoreId, Closed)> {
        let _ending = self.ending.lock();
        let leaving = self.take()?;
        let core = leaving.core;
        Some((core, leaving.close(timeout)))
    }

    /// E11, the core stopped answering: lets go of its thread without waiting for it. The session
    /// is dead (it writes nothing more) and its core refused until EmuDome restarts.
    pub fn abandon(&self) -> Option<CoreId> {
        let _ending = self.ending.lock();
        let leaving = self.take()?;
        let core = leaving.core;
        leaving.abandon();
        Some(core)
    }
}

/// A game taken out of the app whose thread has not ended yet. Ending it ([`Leaving::wait`]
/// answering, [`Leaving::close`], [`Leaving::abandon`]) frees its files.
pub struct Leaving {
    session: Session,
    key: GameKey,
    core: CoreId,
    in_use: InUse,
    after_end: Option<AfterEnd>,
}

impl Leaving {
    pub fn core(&self) -> CoreId {
        self.core
    }

    /// The check to run now that its thread ended ([`Leaving::wait`] answered), once; the caller
    /// runs it outside its locks.
    pub fn take_after_end(&mut self) -> Option<AfterEnd> {
        self.after_end.take()
    }

    /// Asks the thread to stop: it writes the in-game save, and the auto quick save as `exit`
    /// says (`ExitSave::Setting`: with `saves.autoexit`).
    pub fn stop(&self, exit: ExitSave) {
        self.session.stop_with(exit);
    }

    /// The exit writes its thread started since the last call (`Session::take_exit_steps`).
    pub fn take_exit_steps(&self) -> Vec<ExitStep> {
        self.session.take_exit_steps()
    }

    /// Waits up to `timeout` for the thread after [`Leaving::stop`]: `Some` with the exit writes'
    /// outcome once it ended (its files are free), `None` while it runs. Never lets it go.
    pub fn wait(&mut self, timeout: Duration) -> Option<ExitWrites> {
        let written = self.session.wait(timeout)?;
        self.free();
        Some(written)
    }

    /// Stops the thread and waits while a save write is in progress; let go after `timeout` with none
    /// (`Session::close`).
    pub fn close(self, timeout: Duration) -> Closed {
        let Leaving {
            session,
            key,
            in_use,
            ..
        } = self;
        let closed = session.close(timeout);
        free(&in_use, &key);
        closed
    }

    /// Lets the thread go at once (E11, «Close anyway»).
    pub fn abandon(self) {
        let Leaving {
            session,
            key,
            in_use,
            ..
        } = self;
        session.abandon();
        free(&in_use, &key);
    }

    fn free(&self) {
        free(&self.in_use, &self.key);
    }
}

/// The game's files are free again, unless another game took them meanwhile.
fn free(in_use: &InUse, key: &GameKey) {
    let mut in_use = in_use.lock();
    if in_use.as_ref() == Some(key) {
        *in_use = None;
    }
}

#[cfg(test)]
mod tests {
    //! Rule 1 of the audit: the data survives every way a game ends, through `GameSession`, on
    //! real session threads running the fake core.

    use std::path::{Path, PathBuf};
    use std::sync::atomic::{AtomicU32, Ordering};
    use std::sync::Arc;
    use std::time::{Duration, Instant};

    use emudome_core::core_profile::CoreId;
    use emudome_core::testing::{FakeCore, Gate};
    use emudome_core::{
        core_needs_restart, Closed, Command, ConsoleId, ExitSave, ExitWrites, GameFiles, GameKey,
        Session, SessionOptions, Shared, AUTO_SLOT,
    };
    use parking_lot::Mutex;

    use super::{GameSession, Hooks, Leaving, Opened};

    /// The bound on anything a test waits for that happens at once on an idle machine (frames,
    /// a thread ending, its exit writes): generous, so a machine loaded by parallel builds and
    /// tests never fails a test that is right (Trello #129). Nothing here counts within a time
    /// window: each wait is on the fact the test then asserts, and only a regression (a hang)
    /// ever waits it out. The exit writes are flushed to the disk (`write_atomic`): with builds
    /// writing and scanning new binaries next to them a thread took 12 s to end where it takes
    /// under 0.1 s on an idle machine, and more than 30 s once (#477).
    const PATIENCE: Duration = Duration::from_secs(120);

    /// Waits until `done`, at most [`PATIENCE`].
    fn wait_until(what: &str, mut done: impl FnMut() -> bool) {
        let started = Instant::now();
        while !done() {
            assert!(
                started.elapsed() < PATIENCE,
                "{what}: not within {PATIENCE:?}"
            );
            std::thread::sleep(Duration::from_millis(2));
        }
    }

    /// The frames the session ran so far.
    fn frames(shared: &Shared) -> u64 {
        shared.stats.lock().frames
    }

    /// Stops a game taken out of the app and waits for its thread, at most [`PATIENCE`].
    fn stop_and_wait(leaving: &mut Leaving) -> ExitWrites {
        stop_and_wait_as(leaving, ExitSave::Setting)
    }

    /// [`stop_and_wait`] with the auto quick save decided by `exit`.
    fn stop_and_wait_as(leaving: &mut Leaving, exit: ExitSave) -> ExitWrites {
        leaving.stop(exit);
        leaving
            .wait(PATIENCE)
            .unwrap_or_else(|| panic!("the thread did not end within {PATIENCE:?}"))
    }

    /// Waits until a session that was let go woke up and ended: its core was told `end`.
    fn wait_let_go_ended(fake: &FakeCore) {
        wait_until("the let-go thread ended", || {
            fake.calls.lock().ended.is_some()
        });
        assert_eq!(fake.calls.lock().ended, Some(true), "ended as let go");
    }

    /// A fresh folder under the system temp dir, removed when dropped.
    struct Dir(PathBuf);

    impl Dir {
        fn new(name: &str) -> Self {
            static NEXT: AtomicU32 = AtomicU32::new(0);
            let dir = std::env::temp_dir().join(format!(
                "emudome-app-test-{name}-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            ));
            let _ = std::fs::remove_dir_all(&dir);
            std::fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }
    }

    impl Drop for Dir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn key(hex: &str) -> GameKey {
        GameKey::parse(&format!("gba:{hex}")).unwrap()
    }

    fn options(dir: &Path, game: &GameKey, core: &str, autosave_on_exit: bool) -> SessionOptions {
        SessionOptions {
            core_path: dir.join(core),
            game_path: dir.join("Game.gba"),
            game_file: None,
            system_dir: dir.join("system"),
            save_dir: dir.join("saves"),
            game: game.clone(),
            autosave_every: None,
            autosave_on_exit,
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
            fast_audio: emudome_core::speed_audio::FastAudio::Mute,
            video: Default::default(),
            vfs: false,
            sensors: emudome_core::input::SensorSet::NONE,
        }
    }

    /// What the parts were told, in order.
    type Log = Arc<Mutex<Vec<String>>>;

    fn games(log: &Log) -> GameSession {
        let hooks = ["renderer", "settings", "library"]
            .into_iter()
            .map(|name| {
                let (a, b) = (log.clone(), log.clone());
                Hooks::new(
                    move |g: &Opened| a.lock().push(format!("{name} opened {}", g.key)),
                    move || b.lock().push(format!("{name} closed")),
                )
            })
            .collect();
        GameSession::new(Arc::default(), hooks)
    }

    /// Opens `game` on a fake core (`core` names its file, for `coreNeedsRestart`) and waits
    /// until it ran a few frames.
    fn open(
        games: &GameSession,
        dir: &Path,
        game: &GameKey,
        core: &str,
        fake: FakeCore,
    ) -> Arc<Shared> {
        let opts = options(dir, game, core, true);
        open_with(games, opts, fake, true)
    }

    fn open_with(
        games: &GameSession,
        opts: SessionOptions,
        fake: FakeCore,
        wait_frames: bool,
    ) -> Arc<Shared> {
        open_after(games, opts, fake, wait_frames, None)
    }

    /// The session's shared state is returned, for a test to wait on its frames.
    fn open_after(
        games: &GameSession,
        opts: SessionOptions,
        fake: FakeCore,
        wait_frames: bool,
        after_end: Option<super::AfterEnd>,
    ) -> Arc<Shared> {
        let game = opts.game.clone();
        let (tx, _rx) = std::sync::mpsc::channel();
        let session = Session::start_with(opts, tx, fake).unwrap();
        let shared = session.shared().clone();
        games.open(
            session,
            &Opened {
                key: game,
                core: CoreId::Mgba,
                console: ConsoleId::Gba,
                library: true,
                core_options: Vec::new(),
                shared: shared.clone(),
            },
            after_end,
        );
        if wait_frames {
            wait_until("three frames", || frames(&shared) >= 3);
        }
        shared
    }

    fn counter(path: &Path) -> Option<u64> {
        FakeCore::counter(&std::fs::read(path).ok()?)
    }

    /// The in-game save and the auto quick save were written at the same frame, past the start.
    fn assert_exit_writes(files: &GameFiles) {
        let sram = counter(&files.sram).expect("the in-game save");
        let auto = counter(&files.slot(AUTO_SLOT)).expect("the auto quick save");
        assert!(sram >= 3 && sram == auto, "{sram} {auto}");
    }

    #[test]
    fn closing_through_the_flow_writes_the_saves_and_frees_the_files_after() {
        let dir = Dir::new("gs-flow");
        let log = Log::default();
        let games = games(&log);
        let game = key("01");
        open(&games, &dir.0, &game, "a_libretro.dll", FakeCore::new());
        assert!(games.is_open());
        assert_eq!(games.in_use(), Some(game.clone()));
        assert!(games.current().load().is_some());

        let mut leaving = games.take().unwrap();
        // Out of the app at once; its files stay refused until the thread ends.
        assert!(!games.is_open());
        assert!(games.current().load().is_none());
        assert_eq!(
            games.send(Command::Flush(None)),
            Err(emudome_core::ErrorCode::NoGame)
        );
        assert_eq!(games.in_use(), Some(game.clone()));
        assert_eq!(stop_and_wait(&mut leaving), Ok(()));
        assert_eq!(games.in_use(), None);
        assert_exit_writes(&GameFiles::new(&dir.0.join("saves"), &game));
        assert_eq!(
            *log.lock(),
            [
                "renderer opened gba:01",
                "settings opened gba:01",
                "library opened gba:01",
                "library closed",
                "settings closed",
                "renderer closed",
            ]
        );
    }

    #[test]
    fn the_quick_slot_moved_in_a_game_is_its_own_when_it_opens_again() {
        let dir = Dir::new("gs-quick-slot");
        let games = games(&Log::default());
        let (game, other) = (key("0b"), key("0c"));
        let files = |g: &GameKey| GameFiles::new(&dir.0.join("saves"), g);
        let quick = |g: &GameKey| emudome_core::quick_slot::restore(&files(g));
        // A game never moved opens on the first slot.
        assert_eq!(quick(&game), 1);
        open(&games, &dir.0, &game, "q_libretro.dll", FakeCore::new());
        games.send(Command::SetQuickSlot(7)).unwrap();
        let mut leaving = games.take().unwrap();
        assert_eq!(stop_and_wait(&mut leaving), Ok(()));
        // Written before the thread ended; the other game keeps its own.
        assert_eq!(quick(&game), 7);
        assert_eq!(quick(&other), 1);
    }

    #[test]
    fn the_after_end_check_is_handed_over_once_the_thread_ended() {
        let dir = Dir::new("gs-after-end");
        let log = Log::default();
        let games = games(&log);
        let game = key("0a");
        let ran = Arc::new(std::sync::atomic::AtomicBool::new(false));
        let flag = ran.clone();
        open_after(
            &games,
            options(&dir.0, &game, "k_libretro.dll", true),
            FakeCore::new(),
            true,
            Some(Box::new(move || flag.store(true, Ordering::SeqCst))),
        );
        let mut leaving = games.take().unwrap();
        assert_eq!(stop_and_wait(&mut leaving), Ok(()));
        let check = leaving.take_after_end().expect("the check");
        assert!(leaving.take_after_end().is_none(), "handed over once");
        assert!(!ran.load(Ordering::SeqCst));
        check();
        assert!(ran.load(Ordering::SeqCst));
    }

    #[test]
    fn closing_in_place_on_exit_writes_the_saves() {
        let dir = Dir::new("gs-exit");
        let games = games(&Log::default());
        let game = key("02");
        open(&games, &dir.0, &game, "b_libretro.dll", FakeCore::new());
        assert_eq!(games.close(PATIENCE), Some((CoreId::Mgba, Closed::Joined)));
        assert_eq!(games.in_use(), None);
        assert_exit_writes(&GameFiles::new(&dir.0.join("saves"), &game));
        // Nothing open: nothing to close.
        assert_eq!(games.close(PATIENCE), None);
    }

    #[test]
    fn without_save_on_exit_only_the_in_game_save_is_written() {
        let dir = Dir::new("gs-no-autoexit");
        let games = games(&Log::default());
        let game = key("03");
        open_with(
            &games,
            options(&dir.0, &game, "c_libretro.dll", false),
            FakeCore::new(),
            true,
        );
        assert_eq!(games.close(PATIENCE), Some((CoreId::Mgba, Closed::Joined)));
        let files = GameFiles::new(&dir.0.join("saves"), &game);
        assert!(counter(&files.sram).is_some());
        assert!(!files.slot(AUTO_SLOT).exists());
    }

    /// No numbered quick slot (nor its thumbnail) exists: EmuDome writes them only on the user's
    /// quick save.
    fn assert_no_numbered_slot(files: &GameFiles) {
        for slot in 1..=10 {
            assert!(!files.slot(slot).exists(), "slot {slot}");
            assert!(!files.thumb(slot).exists(), "thumbnail {slot}");
        }
    }

    /// Every file of the game's folder but the in-game save, with its bytes, sorted.
    fn folder_but_sav(files: &GameFiles) -> Vec<(String, Vec<u8>)> {
        let mut all: Vec<(String, Vec<u8>)> = std::fs::read_dir(files.dir())
            .unwrap()
            .map(|e| e.unwrap())
            .filter(|e| e.path() != files.sram)
            .map(|e| {
                (
                    e.file_name().to_string_lossy().into_owned(),
                    std::fs::read(e.path()).unwrap(),
                )
            })
            .collect();
        all.sort();
        all
    }

    #[test]
    fn closing_without_saving_keeps_the_auto_quick_save_and_still_writes_the_in_game_save() {
        let dir = Dir::new("gs-skip");
        let games = games(&Log::default());
        let game = key("0d");
        // `saves.autoexit` is on: «Chiudi senza salvare» beats it.
        let shared = open(&games, &dir.0, &game, "s_libretro.dll", FakeCore::new());
        let files = GameFiles::new(&dir.0.join("saves"), &game);
        // The auto quick save as an earlier moment left it (here a flush).
        assert_eq!(games.send(Command::Flush(None)), Ok(()));
        wait_until("the flush", || files.slot(AUTO_SLOT).exists());
        let kept = counter(&files.slot(AUTO_SLOT)).expect("the auto quick save");
        wait_until("a frame past the flush", || frames(&shared) > kept + 1);
        let before = folder_but_sav(&files);

        let mut leaving = games.take().unwrap();
        assert_eq!(stop_and_wait_as(&mut leaving, ExitSave::Skip), Ok(()));
        // Byte for byte what it was, its thumbnail and record with it...
        assert_eq!(folder_but_sav(&files), before);
        assert_eq!(counter(&files.slot(AUTO_SLOT)), Some(kept));
        // ...while the in-game save is the closing one.
        let sram = counter(&files.sram).expect("the in-game save");
        assert!(sram > kept, "{sram} {kept}");
        assert_no_numbered_slot(&files);
    }

    #[test]
    fn closing_without_saving_with_no_auto_quick_save_writes_none() {
        let dir = Dir::new("gs-skip-none");
        let games = games(&Log::default());
        let game = key("0e");
        open(&games, &dir.0, &game, "t_libretro.dll", FakeCore::new());
        let mut leaving = games.take().unwrap();
        assert_eq!(stop_and_wait_as(&mut leaving, ExitSave::Skip), Ok(()));
        let files = GameFiles::new(&dir.0.join("saves"), &game);
        assert!(counter(&files.sram).is_some());
        assert!(!files.slot(AUTO_SLOT).exists());
        assert_no_numbered_slot(&files);
    }

    #[test]
    fn save_and_close_writes_the_quick_slot_and_no_automatic_save() {
        let dir = Dir::new("gs-write");
        let games = games(&Log::default());
        let game = key("0f");
        open_with(
            &games,
            options(&dir.0, &game, "u_libretro.dll", false),
            FakeCore::new(),
            true,
        );
        let mut leaving = games.take().unwrap();
        assert_eq!(stop_and_wait_as(&mut leaving, ExitSave::QuickSlot), Ok(()));
        let files = GameFiles::new(&dir.0.join("saves"), &game);
        let sram = counter(&files.sram).expect("the in-game save");
        assert_eq!(counter(&files.slot(1)), Some(sram), "the quick slot");
        // The automatic saves stay EmuDome's backup.
        assert!(!files.slot(AUTO_SLOT).exists());
    }

    #[test]
    fn the_plain_close_still_follows_saves_autoexit_and_writes_no_numbered_slot() {
        let dir = Dir::new("gs-setting");
        let games = games(&Log::default());
        let (on, off) = (key("10"), key("11"));
        open(&games, &dir.0, &on, "v_libretro.dll", FakeCore::new());
        let mut leaving = games.take().unwrap();
        assert_eq!(stop_and_wait(&mut leaving), Ok(()));
        open_with(
            &games,
            options(&dir.0, &off, "v_libretro.dll", false),
            FakeCore::new(),
            true,
        );
        let mut leaving = games.take().unwrap();
        assert_eq!(stop_and_wait(&mut leaving), Ok(()));
        let saves = dir.0.join("saves");
        let (on_files, off_files) = (GameFiles::new(&saves, &on), GameFiles::new(&saves, &off));
        assert_exit_writes(&on_files);
        assert!(counter(&off_files.sram).is_some());
        assert!(!off_files.slot(AUTO_SLOT).exists());
        assert_no_numbered_slot(&on_files);
        assert_no_numbered_slot(&off_files);
    }

    #[test]
    fn opening_another_game_closes_the_first_with_its_saves() {
        let dir = Dir::new("gs-switch");
        let games = games(&Log::default());
        let (first, second) = (key("04"), key("05"));
        open(&games, &dir.0, &first, "d_libretro.dll", FakeCore::new());
        // What opening does: the close flow first, then the new game.
        let mut leaving = games.take().unwrap();
        assert_eq!(stop_and_wait(&mut leaving), Ok(()));
        open(&games, &dir.0, &second, "d_libretro.dll", FakeCore::new());
        assert_exit_writes(&GameFiles::new(&dir.0.join("saves"), &first));
        assert_eq!(games.in_use(), Some(second.clone()));
        // The second one's in-game save, written when it closes, reads back as that game's.
        assert_eq!(games.close(PATIENCE), Some((CoreId::Mgba, Closed::Joined)));
        assert_exit_writes(&GameFiles::new(&dir.0.join("saves"), &second));
    }

    #[test]
    fn going_to_the_background_flushes_and_the_game_keeps_running() {
        let dir = Dir::new("gs-flush");
        let games = games(&Log::default());
        let game = key("06");
        let shared = open(&games, &dir.0, &game, "e_libretro.dll", FakeCore::new());
        let files = GameFiles::new(&dir.0.join("saves"), &game);
        assert_eq!(games.send(Command::Flush(None)), Ok(()));
        // The in-game save comes first, then the auto quick save: once that one is there, the
        // flush is done. Written atomically: what is there is complete.
        wait_until("the flush", || files.slot(AUTO_SLOT).exists());
        let flushed = counter(&files.sram).expect("the flushed in-game save");
        assert!(flushed >= 3, "{flushed}");
        assert_eq!(counter(&files.slot(AUTO_SLOT)), Some(flushed));
        assert!(games.is_open());
        // ...and it keeps running (frames past the flushed one), its closing save newer.
        wait_until("a frame after the flush", || frames(&shared) > flushed);
        assert_eq!(games.close(PATIENCE), Some((CoreId::Mgba, Closed::Joined)));
        let closed = counter(&files.sram).expect("the closing in-game save");
        assert!(closed > flushed, "{closed} {flushed}");
    }

    #[test]
    fn abandoning_a_hung_game_writes_nothing_over_its_saves() {
        let dir = Dir::new("gs-abandon");
        let games = games(&Log::default());
        let game = key("07");
        let files = GameFiles::new(&dir.0.join("saves"), &game);
        std::fs::create_dir_all(files.dir()).unwrap();
        std::fs::write(&files.sram, 41u64.to_le_bytes()).unwrap();
        let gate = Gate::new();
        let opts = options(&dir.0, &game, "hung_libretro.dll", true);
        let core_path = opts.core_path.clone();
        let fake = FakeCore::stuck(gate.clone());
        open_with(&games, opts, fake.clone(), false);
        assert!(gate.wait_held(PATIENCE), "the core never ran");
        // The core stays stuck until the gate opens, which only this test does: an abandon that
        // waited for the thread would never answer. On its own thread, so that a regression
        // fails (the gate opened, the thread joined) instead of hanging the test.
        let abandoned = std::thread::scope(|s| {
            let (tx, rx) = std::sync::mpsc::channel();
            let games = &games;
            s.spawn(move || tx.send(games.abandon()));
            let abandoned = rx.recv_timeout(PATIENCE);
            if abandoned.is_err() {
                gate.open();
            }
            abandoned
        });
        assert_eq!(
            abandoned,
            Ok(Some(CoreId::Mgba)),
            "abandon waited for the stuck thread"
        );
        assert_eq!(games.in_use(), None);
        assert!(core_needs_restart(&core_path));
        // The thread wakes up later: it is dead and writes nothing.
        gate.open();
        wait_let_go_ended(&fake);
        assert_eq!(counter(&files.sram), Some(41));
        assert!(!files.slot(AUTO_SLOT).exists());
    }

    /// Trello #248: a core inside one slow frame (Azahar compiling shaders) has a frame counter
    /// that stands still, which the interface may take for a stop (`CoreProfile::stall_ms`); the
    /// session itself never does: nothing is let go, and the game goes on and closes normally.
    #[test]
    fn a_slow_frame_does_not_end_the_session() {
        let dir = Dir::new("gs-slow-frame");
        let games = games(&Log::default());
        let game = key("0a");
        let gate = Gate::new();
        let opts = options(&dir.0, &game, "slow_frame_libretro.dll", true);
        let core_path = opts.core_path.clone();
        let shared = open_with(&games, opts, FakeCore::stuck(gate.clone()), false);
        assert!(gate.wait_held(PATIENCE), "the core never ran");
        let before = frames(&shared);
        std::thread::sleep(Duration::from_millis(300));
        assert_eq!(
            frames(&shared),
            before,
            "the counter moved inside the frame"
        );
        assert!(games.is_open());
        assert!(!core_needs_restart(&core_path));
        // The frame ends: the counter moves again, with the same session.
        gate.open();
        wait_until("a frame after the slow one", || frames(&shared) > before);
        assert_eq!(games.close(PATIENCE), Some((CoreId::Mgba, Closed::Joined)));
        assert!(!core_needs_restart(&core_path));
    }

    #[test]
    fn a_close_that_times_out_lets_the_game_go_and_keeps_the_old_saves() {
        let dir = Dir::new("gs-timeout");
        let games = games(&Log::default());
        let game = key("08");
        let files = GameFiles::new(&dir.0.join("saves"), &game);
        std::fs::create_dir_all(files.dir()).unwrap();
        std::fs::write(&files.sram, 42u64.to_le_bytes()).unwrap();
        let gate = Gate::new();
        let opts = options(&dir.0, &game, "stuck_libretro.dll", true);
        let core_path = opts.core_path.clone();
        let fake = FakeCore::stuck(gate.clone());
        open_with(&games, opts, fake.clone(), false);
        assert!(gate.wait_held(PATIENCE), "the core never ran");
        // Stuck until the gate opens: the close times out whatever the machine's load.
        assert_eq!(
            games.close(Duration::from_millis(200)),
            Some((CoreId::Mgba, Closed::Abandoned))
        );
        assert!(core_needs_restart(&core_path));
        gate.open();
        wait_let_go_ended(&fake);
        assert_eq!(counter(&files.sram), Some(42));
        assert!(!files.slot(AUTO_SLOT).exists());
    }

    #[test]
    fn the_flows_timeout_then_close_anyway_lets_the_game_go() {
        let dir = Dir::new("gs-close-anyway");
        let games = games(&Log::default());
        let game = key("09");
        let gate = Gate::new();
        let opts = options(&dir.0, &game, "slow_libretro.dll", true);
        let core_path = opts.core_path.clone();
        open_with(&games, opts, FakeCore::stuck(gate.clone()), false);
        assert!(gate.wait_held(PATIENCE), "the core never ran");
        let mut leaving = games.take().unwrap();
        leaving.stop(ExitSave::Setting);
        // «Wait» (stuck until the gate opens): still running, not let go.
        assert_eq!(leaving.wait(Duration::from_millis(100)), None);
        assert!(!core_needs_restart(&core_path));
        assert_eq!(games.in_use(), Some(game.clone()));
        // «Close anyway».
        leaving.abandon();
        assert!(core_needs_restart(&core_path));
        assert_eq!(games.in_use(), None);
        gate.open();
    }
}
