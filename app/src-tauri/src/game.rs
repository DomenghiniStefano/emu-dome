//! Opening and ending a game: which core runs a file, the session started with the game's
//! settings and handed to the `GameSession` (`game_session.rs`), `close_game` / `abandon_game`.

use std::path::{Path, PathBuf};
use std::sync::mpsc::RecvTimeoutError;

use emudome_core::core_profile::{state_load_block, CoreId, Renderer, SaveModel, StateLoadBlock};
use emudome_core::n3ds::fallback::FallbackWatch;
use emudome_core::save_path::{PathLimits, PathUnit};
use emudome_core::saves::SlotKind;
use emudome_core::settings::{keys, ConsoleId, Scope};
use emudome_core::vfs::ReadAt;
use emudome_core::{
    Command, ErrorCode, Event, ExitSave, GameKey, GameReader, IoCause, Resume, Session,
    SessionOptions, Speed, StartError, VideoSetup,
};
use emudome_platform::CoreLookupError;
use serde::Serialize;
use tauri::{Emitter, Manager};
use ts_rs::TS;

use crate::game_session::{AfterEnd, Opened};
use crate::health::{Part, SharedHealth};
use crate::pads::PadsState;
use crate::video::{ApiChange, GraphicsApi, Reopened};
use crate::{bios, closing, cloud, library, migration, saves, settings, AppState};

#[derive(Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/")]
pub(crate) struct GameInfo {
    /// The game's one identity (its saves, its «Solo questo gioco» settings).
    id: GameKey,
    title: String,
    console: String,
    console_id: ConsoleId,
    core: String,
    /// `saves.resume` is «ask», the game has a save and the open named no slot: the interface
    /// asks.
    resumable: bool,
    /// The game's newest save, automatic or the user's: what «Riprendi» loads (the resume
    /// question, E11's), null when there is none.
    newest_save: Option<u8>,
    /// What `newest_save` is (automatic, the quick slot, another one); null with it.
    newest_save_kind: Option<SlotKind>,
    /// `saves.autoexit`: closing writes the auto quick save (G14 lists the step).
    autosave_on_exit: bool,
    /// The game's own quick slot (#110), current from its start: the last one chosen for it,
    /// else the first.
    quick_slot: u8,
    /// Why loading states is off for this game on the renderer it runs with (Trello #93), else
    /// null: the interface shows every load (Carica, the resume question's «Riprendi») disabled
    /// with this reason, and the session refuses them, rewind included.
    state_load_block: Option<StateLoadBlock>,
    /// The speed it starts at (`speed.spstart`).
    speed: Speed,
    /// E11: how long, in ms, the frame counter may stand still while the game should run before
    /// the interface calls the core stopped. The core's own (`CoreProfile::stall_ms`).
    stall_ms: u32,
}

/// An Android document's bytes for the session: a duplicate of its descriptor, read at an offset
/// (`emudome_platform::read_at`, `pread`), from any of the core's threads.
struct DocumentBytes(std::fs::File);

impl ReadAt for DocumentBytes {
    fn read_at(&self, buf: &mut [u8], offset: u64) -> std::io::Result<usize> {
        emudome_platform::read_at(&self.0, buf, offset)
    }

    fn size(&self) -> std::io::Result<u64> {
        self.0.metadata().map(|m| m.len())
    }
}

/// Which core to use for a file, and its console, by its extension.
fn core_for(path: &Path) -> Result<(CoreId, ConsoleId), ErrorCode> {
    use emudome_core::library::{console_of_extension, console_phase_pending};
    let ext = path
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    let Some(console) = console_of_extension(&ext) else {
        return Err(ErrorCode::UnsupportedFormat { ext });
    };
    if let Some(phase) = console_phase_pending(console) {
        return Err(ErrorCode::ConsoleNotYet {
            console: console.id().into(),
            phase,
        });
    }
    // A kind of file the console's core does not run (a 3DS `.cia`).
    if !emudome_core::library::opens(&ext) {
        return Err(ErrorCode::UnsupportedFormat { ext });
    }
    Ok((CoreId::for_console(console), console))
}

/// E10: an encrypted 3DS game is refused before the core sees it (also a library game whose file
/// was replaced since it was added). Identification only: one header flag is read (a document
/// through its descriptor).
fn refuse_encrypted(
    console: ConsoleId,
    game_path: &Path,
    document: Option<&emudome_platform::ContentFile>,
) -> Result<(), ErrorCode> {
    use emudome_core::n3ds::rom::{check_file, check_open_file, Encryption};
    let encryption = || match document {
        None => check_file(game_path),
        Some(doc) => doc.reader().map_or(Encryption::Unknown, |mut f| {
            check_open_file(game_path, &mut f)
        }),
    };
    match console {
        ConsoleId::N3ds if encryption() == Encryption::Encrypted => Err(ErrorCode::GameEncrypted),
        ConsoleId::Gb | ConsoleId::Gbc | ConsoleId::Gba | ConsoleId::Nds | ConsoleId::N3ds => {
            Ok(())
        }
    }
}

/// Trello #94: a game whose save folder is too deep for the files its core creates there
/// (Azahar's emulated NAND) is refused before the core loads, which would abort EmuDome. Checked
/// before the open game closes, so a refused open leaves it running.
fn refuse_deep_save_dir(core: CoreId, saves_root: &Path, game: &GameKey) -> Result<(), ErrorCode> {
    let files = emudome_core::GameFiles::new(saves_root, game);
    core.profile()
        .check_save_dir(files.dir(), path_limits())
        .map_err(|e| {
            log::warn!(
                "{}: save folder too deep: {e} (long paths: policy {:?}, this process {})",
                core.name(),
                emudome_platform::long_paths_policy(),
                emudome_platform::long_paths_enabled()
            );
            ErrorCode::from(e)
        })
}

/// Trello #97: a core that cannot reach the game's folder may write into its own user folder,
/// shared by every game (Azahar). Its folders are looked at now, before the session, and again
/// once its thread ended ([`AfterEnd`]); a write there is reported once on `emu://health`
/// (`coreSavedOutsideGame`). Read only: nothing is created, written or deleted there.
fn watch_core_user_folder(app: &tauri::AppHandle, core: CoreId) -> Option<AfterEnd> {
    let folders = match core {
        CoreId::Azahar => emudome_platform::azahar_user_dirs(),
        // Neither writes outside the folders it is given.
        CoreId::Mgba | CoreId::MelonDsDs => return None,
    };
    let watch = FallbackWatch::before(folders);
    let app = app.clone();
    Some(Box::new(move || {
        if let Some(folder) = watch.written() {
            log::warn!(
                "{} wrote into its own folder {} instead of the game's",
                core.name(),
                folder.display()
            );
            app.state::<SharedHealth>().set(
                Part::CoreUserFolder,
                Some(ErrorCode::CoreSavedOutsideGame {
                    core: core.name().into(),
                    folder: folder.display().to_string(),
                }),
            );
        }
    }))
}

/// This process's path limits (`emudome_platform`), in the core's terms (also the saves' move,
/// `saves_folder.rs`).
pub(crate) fn path_limits() -> PathLimits {
    let l = emudome_platform::path_limits();
    PathLimits {
        dir: l.dir,
        file: l.file,
        unit: if l.utf16 {
            PathUnit::Utf16
        } else {
            PathUnit::Byte
        },
    }
}

/// The extensions «Apri un file» offers: every console whose games open today.
#[tauri::command]
pub(crate) fn open_extensions() -> Vec<&'static str> {
    emudome_core::library::open_extensions()
}

/// «Apri un file»: the game file the user picks; `filter` names the extensions EmuDome opens in
/// the desktop's dialog. Android: the system's document picker (`ACTION_OPEN_DOCUMENT`, its read
/// permission persisted), which offers every file (ROMs have no registered MIME types): the
/// extension of the document's name is checked here as opening checks it (`unsupportedFormat`,
/// `consoleNotYet`). `None` = cancelled. Off the event loop: it waits for the user.
#[tauri::command]
pub(crate) async fn pick_game_file(
    app: tauri::AppHandle,
    filter: String,
) -> Result<Option<String>, ErrorCode> {
    crate::blocking(app, move |app| pick_game_file_now(app, &filter)).await?
}

fn pick_game_file_now(app: &tauri::AppHandle, filter: &str) -> Result<Option<String>, ErrorCode> {
    if !emudome_platform::DOCUMENT_PICKERS {
        let extensions = emudome_core::library::open_extensions();
        return Ok(emudome_platform::pick_file(app, filter, &extensions)
            .map(|p| p.to_string_lossy().into_owned()));
    }
    let picked = emudome_platform::pick_document().unwrap_or_else(|e| {
        log::warn!("file picker: {e:?}");
        None
    });
    let Some(picked) = picked else {
        return Ok(None);
    };
    // A document without a name is checked when it opens (its link is named `game`).
    if let Some(name) = &picked.name {
        core_for(Path::new(name)).inspect_err(|e| {
            log::info!("picked file refused: {name}: {e:?}");
        })?;
    }
    Ok(Some(picked.uri))
}

/// The title of a game file outside the library, before it opens (G01, G02): the file name
/// without its extension, for a document (Android) its display name as the provider tells it,
/// never its URI. `None` when a document's name cannot be read.
#[tauri::command]
pub(crate) async fn game_file_title(
    app: tauri::AppHandle,
    path: String,
) -> Result<Option<String>, ErrorCode> {
    crate::blocking(app, move |_| {
        let name = if emudome_platform::is_content_uri(&path) {
            let name = emudome_platform::document_name(&path)
                .or_else(|| emudome_platform::document_name_from_uri(&path));
            log::info!("document {path}: display name {name:?}");
            name?
        } else {
            path
        };
        file_title(&name)
    })
    .await
}

/// A file name without folder and extension; `None` when nothing is left.
fn file_title(name: &str) -> Option<String> {
    let stem = Path::new(name)
        .file_stem()?
        .to_string_lossy()
        .trim()
        .to_owned();
    (!stem.is_empty()).then_some(stem)
}

/// Opens a game file. Every game is its content's key, never its path: a file of the library
/// opens as that library game; any other file is identified first (from the library's hash
/// cache when it knows the file unchanged, else by hashing it, holding no lock), and when its
/// content is a library game's (a copy elsewhere) it opens as that game too.
/// Off the event loop: it reads and hashes the ROM, loads the core, may wait for the open game's
/// close.
#[tauri::command]
pub(crate) async fn open_game(app: tauri::AppHandle, path: String) -> Result<GameInfo, ErrorCode> {
    crate::blocking(app, move |app| open_game_now(app, path)).await?
}

fn open_game_now(app: &tauri::AppHandle, path: String) -> Result<GameInfo, ErrorCode> {
    let state = app.state::<AppState>();
    if let Some((key, title)) = library::game_at(app, &path) {
        return open_library_game(app, &state, &key, GameFile::open(app, &path)?, title, None);
    }
    let file = GameFile::open(app, &path)?;
    // An extension EmuDome does not run is refused before any hashing.
    core_for(file.path())?;
    // The content decides, whether the file came as a path or as a document (Trello #14): the
    // same game has the same key both ways.
    let identity = library::identify_game_file(app, &file)?;
    if let Some(title) = library::title_of(app, &identity.id) {
        return open_library_game(app, &state, &identity.id, file, title, None);
    }
    open_path(
        app,
        &state,
        file,
        identity.id,
        Some(identity.title),
        false,
        None,
    )
}

/// Opens a library game: its play time counts until it closes. `slot`: the quick save to start
/// from (the library's «Riprendi», V03), loaded by the session as its start's load.
pub(crate) fn open_library_game(
    app: &tauri::AppHandle,
    state: &AppState,
    key: &GameKey,
    file: GameFile,
    title: String,
    slot: Option<u8>,
) -> Result<GameInfo, ErrorCode> {
    open_path(app, state, file, key.clone(), Some(title), true, slot)
}

/// What a game loads at its start, and whether the interface asks first: a slot the open names
/// wins (the user already chose, so nothing is asked and nothing else is loaded); else
/// `saves.resume` («always»: the newest save; «ask»: the question, when there is a save).
fn start_load(resume_setting: &str, picked: Option<u8>, newest: Option<u8>) -> (Resume, bool) {
    match picked {
        Some(slot) => (Resume::Slot(slot), false),
        None if resume_setting == "always" => (Resume::Newest, false),
        // Asked: the session is held, no automatic save until the answer ([`Resume::Ask`]).
        None if resume_setting == "ask" && newest.is_some() => (Resume::Ask, true),
        None => (Resume::Off, false),
    }
}

/// Whether unloading `core` writes the game's save, the core keeping it in files of its own.
fn saves_on_unload(core: CoreId) -> bool {
    core.profile().save_model == SaveModel::CoreFiles
}

/// What the newest save (`GameInfo::newest_save`) is to its game; `None` with no save.
fn newest_save_kind(newest: Option<u8>, quick_slot: u8) -> Option<SlotKind> {
    newest.map(|slot| SlotKind::of(slot, quick_slot))
}

/// A game file as the core reads it: a filesystem path, or a `content://` document (Android's
/// picker, «Open with») opened by the platform without copying it, read through a path that
/// stays valid while this value lives (`emudome_platform::open_content`). The session keeps it
/// until its thread ended ([`keep_until_end`]).
pub(crate) struct GameFile {
    /// As the interface or the library has it: a path, or a `content://` URI.
    given: String,
    /// The path the core is given; for a document, named after it (it may not open: read the
    /// document through `document`).
    path: PathBuf,
    document: Option<emudome_platform::ContentFile>,
}

impl GameFile {
    /// `given` as the interface or the library has it: a path, or a `content://` URI.
    pub(crate) fn open(app: &tauri::AppHandle, given: &str) -> Result<Self, ErrorCode> {
        Self::open_within(app, given, None)
    }

    /// [`GameFile::open`] that stops waiting for a document's provider after `deadline` (`None`:
    /// as long as it takes, as starting a game does); for reads the user is not waiting on, the
    /// library's icons (`emudome_platform::open_content_within`).
    pub(crate) fn open_within(
        app: &tauri::AppHandle,
        given: &str,
        deadline: Option<std::time::Duration>,
    ) -> Result<Self, ErrorCode> {
        if !emudome_platform::is_content_uri(given) {
            return Ok(Self {
                given: given.to_owned(),
                path: PathBuf::from(given),
                document: None,
            });
        }
        let cache = app.path().app_cache_dir().map_err(|e| {
            log::warn!("{given}: no cache folder: {e}");
            document_unreadable(given, None, IoCause::Other)
        })?;
        let document = emudome_platform::open_content_within(given, &cache, deadline)
            .map_err(|e| content_error(given, e))?;
        log::info!("{given}: document {:?}", document.name());
        Ok(Self {
            given: given.to_owned(),
            path: document.path().to_path_buf(),
            document: Some(document),
        })
    }

    /// Named after the game (its extension decides the console); opens it only for a path.
    pub(crate) fn path(&self) -> &Path {
        &self.path
    }

    /// The path or URI it was opened from (a document's cache key in the library).
    pub(crate) fn given(&self) -> &str {
        &self.given
    }

    /// The document, when the game came as one.
    pub(crate) fn document(&self) -> Option<&emudome_platform::ContentFile> {
        self.document.as_ref()
    }

    /// The file for reading, at its start: a document through its descriptor (its path may not
    /// open, Android 17), a path opened. A failure is [`GameFile::unreadable`].
    pub(crate) fn reader(&self) -> Result<std::fs::File, ErrorCode> {
        let file = match &self.document {
            Some(d) => d.reader(),
            None => std::fs::File::open(&self.path),
        };
        file.map_err(|e| self.unreadable(&e))
    }

    /// What the user calls this file and where it is: a document's display name and URI, a
    /// path's file name and the path.
    pub(crate) fn shown(&self) -> (String, String) {
        match &self.document {
            Some(d) => (document_label(&self.given, d.name()), self.given.clone()),
            None => (
                self.path
                    .file_name()
                    .map_or_else(|| self.given.clone(), |n| n.to_string_lossy().into_owned()),
                self.given.clone(),
            ),
        }
    }

    /// This file cannot be read (`e`, logged): its name and where it is as the user knows them
    /// (a document's display name and URI, never the link EmuDome reads it through).
    pub(crate) fn unreadable(&self, e: &std::io::Error) -> ErrorCode {
        log::warn!("{}: cannot be read: {e}", self.given);
        self.label().unreadable(IoCause::of(e))
    }

    /// What the user knows this file by, kept for the errors once the file is handed over.
    fn label(&self) -> FileLabel {
        FileLabel {
            path: self.path.clone(),
            document: self.document.as_ref().map(|d| DocumentLabel {
                uri: self.given.clone(),
                name: d.name().map(str::to_owned),
            }),
        }
    }
}

/// A game file as the user knows it: a path, or a document's URI and display name.
struct FileLabel {
    path: PathBuf,
    document: Option<DocumentLabel>,
}

struct DocumentLabel {
    uri: String,
    name: Option<String>,
}

impl FileLabel {
    fn unreadable(&self, cause: IoCause) -> ErrorCode {
        match &self.document {
            None => ErrorCode::rom_unreadable(&self.path, cause),
            Some(d) => document_unreadable(&d.uri, d.name.as_deref(), cause),
        }
    }

    /// A start that failed, told with this file's name and place: the core read a document
    /// through a link named after it, whose path means nothing to the user.
    fn start_error(&self, e: StartError, core: &str) -> ErrorCode {
        match e {
            StartError::RomUnreadable { cause, .. } => self.unreadable(cause),
            StartError::CoreNeedsRestart
            | StartError::CoreUnloadable { .. }
            | StartError::CoreIncompatible { .. }
            | StartError::CoreRefusedGame
            | StartError::ThreadFailed { .. }
            | StartError::SaveFolderUnavailable { .. }
            | StartError::SaveReadFailed { .. }
            | StartError::GameNeedsPath => e.into_code(core),
        }
    }
}

/// A document (`uri`) that cannot be read (`cause`): its display name (`name`, else asked of the
/// provider, else the URI's last part) and its URI, which is what the user can recognise.
fn document_unreadable(uri: &str, name: Option<&str>, cause: IoCause) -> ErrorCode {
    ErrorCode::RomUnreadable {
        file: document_label(uri, name),
        path: uri.to_owned(),
        cause,
    }
}

/// What to call a document: its display name, else the provider's, else the URI's last part.
fn document_label(uri: &str, name: Option<&str>) -> String {
    name.map(str::to_owned)
        .or_else(|| emudome_platform::document_name(uri))
        .unwrap_or_else(|| uri_file_name(uri))
}

/// The file name a `content://` URI ends with, decoded (`…/document/primary%3AGames%2FKirby.gba`
/// is `Kirby.gba`); the URI itself when nothing is left.
fn uri_file_name(uri: &str) -> String {
    let last = uri.trim_end_matches('/').rsplit('/').next().unwrap_or(uri);
    let decoded = emudome_platform::percent_decode(last);
    let name = decoded.rsplit([':', '/']).next().unwrap_or_default();
    if name.is_empty() {
        uri.to_owned()
    } else {
        name.to_owned()
    }
}

/// A document that could not be opened, for the interface: the file and why, as values; the
/// provider's own text goes to the log.
fn content_error(uri: &str, e: emudome_platform::ContentError) -> ErrorCode {
    use emudome_platform::ContentError;
    match e {
        ContentError::Unreadable { kind, detail } => {
            log::warn!("{uri}: the document cannot be opened ({kind:?}): {detail}");
            document_unreadable(uri, None, IoCause::from(kind))
        }
        ContentError::NotLocal => ErrorCode::DocumentNotLocal {
            file: document_label(uri, None),
        },
        ContentError::Unsupported => {
            log::warn!("{uri}: documents open on Android only");
            document_unreadable(uri, None, IoCause::Other)
        }
    }
}

/// The session's end-of-thread check, extended to keep `document` open until then: a core may
/// read its game again while it runs (a 3DS game is streamed from its file).
fn keep_until_end(
    after_end: Option<AfterEnd>,
    document: Option<emudome_platform::ContentFile>,
) -> Option<AfterEnd> {
    let Some(document) = document else {
        return after_end;
    };
    Some(Box::new(move || {
        if let Some(check) = after_end {
            check();
        }
        drop(document);
    }))
}

/// `first`, then `second`, once the session's thread ended.
fn then(first: Option<AfterEnd>, second: Option<AfterEnd>) -> Option<AfterEnd> {
    match (first, second) {
        (Some(a), Some(b)) => Some(Box::new(move || {
            a();
            b();
        })),
        (a, None) => a,
        (None, b) => b,
    }
}

/// The options the core starts with: the settings' (console options), then the ones the shell
/// always forces (`CoreProfile::forced_options`, the renderer's among them), then the system
/// files' (`emudome_core::bios`: what the files in place allow), each winning over the ones
/// before.
fn core_options(
    core: CoreId,
    renderer: Renderer,
    flow: &settings::GameFlow,
) -> Vec<(String, String)> {
    let mut options = emudome_core::settings::core_values::pairs(&flow.core_options);
    options.extend(core.profile().forced_pairs(renderer));
    options.extend(
        flow.bios
            .options
            .iter()
            .map(|(k, v)| ((*k).to_owned(), (*v).to_owned())),
    );
    options
}

/// The renderer a game runs with, and the session's video: Vulkan on the app's device for a
/// core that can draw with it (3DS), else software. A core that would draw on the GPU and found
/// no Vulkan device is reported (`hwRenderFallback`) and runs in software.
fn game_video(app: &tauri::AppHandle, state: &AppState, core: CoreId) -> (Renderer, VideoSetup) {
    let hw = core.profile().hw_render;
    if hw.renderer(true) != Renderer::Vulkan {
        return (Renderer::Software, VideoSetup::default());
    }
    let health = app.state::<SharedHealth>();
    match state.gpu.vulkan_lease() {
        Ok(lease) => {
            health.set(Part::HwRender, None);
            (Renderer::Vulkan, crate::hw_render::video_setup(lease))
        }
        Err(e) => {
            log::warn!(
                "{}: no Vulkan device ({e:#}), software renderer",
                core.name()
            );
            health.set(Part::HwRender, Some(ErrorCode::HwRenderFallback));
            (Renderer::Software, VideoSetup::default())
        }
    }
}

/// `video.api` (frames a11-004, a11-007, a11-008: «Vale dal prossimo avvio di un gioco»): before
/// a game starts, the GPU is opened again on the API the setting names when it was opened for
/// another one. Only between games: the previous one has closed, so no core renders on the device
/// (a game let go while it hung still may: the GPU then stays, and the next start tries again).
/// The outcome goes to `emu://health` as at startup (`graphicsApiUnavailable`).
fn graphics_api_for_next_game(app: &tauri::AppHandle, state: &AppState) {
    let global = keys::Reader::new(settings::resolver(app, &Scope::Global));
    let wanted = GraphicsApi::from_id(&global.text(keys::VIDEO_API));
    if state.gpu.api_change(wanted) != ApiChange::Reopen {
        return;
    }
    // Through the renderer when there is one: its surface and painter are made on the GPU.
    let reopened = match state.renderer.as_ref().map(|r| r.reopen(wanted)) {
        None => state.gpu.reopen(wanted),
        Some(Ok(reopened)) => reopened,
        // Its thread gone: nothing holds the GPU any more, the service is opened again directly.
        Some(Err(RecvTimeoutError::Disconnected)) => state.gpu.reopen(wanted),
        // Stuck (in the driver): it may still hold the surface, so the GPU is left to it (it
        // opens the GPU again when it gets there) and the game opens meanwhile.
        Some(Err(RecvTimeoutError::Timeout)) => {
            log::warn!(
                "video.api {}: the video thread did not answer in time",
                wanted.id()
            );
            return;
        }
    };
    if let Reopened::Done(problem) = reopened {
        app.state::<SharedHealth>().set(Part::GraphicsApi, problem);
    }
}

/// Closes the open game, then opens `file` as the game `game` (its console, saves and
/// settings). `title` comes from the library or the ROM (else the file name); `library`: a
/// library game, whose play time counts; `slot`: the quick save to start from ([`start_load`]).
/// A document stays open until the session's thread ended.
fn open_path(
    app: &tauri::AppHandle,
    state: &AppState,
    file: GameFile,
    game: GameKey,
    title: Option<String>,
    library: bool,
    slot: Option<u8>,
) -> Result<GameInfo, ErrorCode> {
    let label = file.label();
    let GameFile {
        path: game_path,
        document,
        ..
    } = file;
    // The one-time move of old save names ends before any game reads its saves.
    migration::wait(app);
    let (core, console) = core_for(&game_path)?;
    refuse_encrypted(console, &game_path, document.as_ref())?;
    // A document is read through its descriptor (Android 17 may refuse its path): a duplicate
    // of it, read at an offset, so no position is shared with anything else reading it (a core
    // that takes the VFS reads the game through it, #321).
    let game_file = match &document {
        None => None,
        Some(doc) => Some(GameReader {
            source: std::sync::Arc::new(DocumentBytes(doc.reader().map_err(|e| {
                log::warn!("{}: cannot be read: {e}", game_path.display());
                label.unreadable(IoCause::of(&e))
            })?)),
            path_opens: doc.reopenable(),
        }),
    };
    let file = emudome_platform::core_file_name(core.name());
    let core_path = emudome_platform::find_core(core.name(), state.resource_dir.as_deref())
        .map_err(|e| match e {
            CoreLookupError::NotFound => ErrorCode::CoreNotFound { file },
            CoreLookupError::Mismatch { .. } => ErrorCode::CoreDamaged { file },
            // Not in this build for this platform (3DS on Android, #127): not a broken install.
            CoreLookupError::NotShipped => ErrorCode::CoreUnavailable {
                console: game.console().id().into(),
            },
        })?;
    // A game on this core was let go (E11, or a close that timed out): its thread may still be
    // inside the core's module. Checked before closing the open game, which stays open.
    if emudome_core::core_needs_restart(&core_path) {
        return Err(ErrorCode::CoreNeedsRestart {
            core: core.name().into(),
        });
    }
    // The saves must be there to be read and written: not while they move, nor while their
    // folder is not there (a disk unplugged: plug it in again, or choose the folder again in
    // «Cartella dei salvataggi») or the file that says where they are cannot be read. A chosen
    // folder is never made here (`saves_folder.rs`).
    let saves_root = state.saves_ready()?;
    refuse_deep_save_dir(core, &saves_root, &game)?;

    // One open at a time; the previous game closes first, through the close flow (its
    // progress on `emu://closing`, the user's choice if it takes too long).
    let _opening = state.opening.lock();
    closing::close_game(app, state, ExitSave::Setting)?;
    // `video.api` changed since the GPU was opened: opened again now, between the two games.
    graphics_api_for_next_game(app, state);

    // The content decides (a `.gb` file can be a Game Boy Color cartridge).
    let console_id = game.console();
    // From here the game's files are the core's: no sync of them runs beside it, and one under
    // way is stopped (`before_launch`). Dropped on return, the session holding them by then.
    let _files = state.games.opening(&game);
    // Drive (#31): the game's newer saves come down first (G03), before anything reads them.
    cloud::before_launch(app, &game);
    let flow = settings::game_flow(app, core, console_id, &game);
    // Asked again with the open held: no move runs now, and the folder may have gone meanwhile.
    let save_dir = state.saves_ready()?;
    // E04 (a broken in-game save is set aside and the open refused) and the launch backup.
    saves::before_open(app, &save_dir, &game)?;
    let newest_save = emudome_core::newest_save(&save_dir, &game);
    let (resume, resumable) = start_load(&flow.resume, slot, newest_save);
    // The game's own quick slot (#110), read here, off the emulation thread, after the pull.
    let game_files = emudome_core::GameFiles::new(&save_dir, &game);
    let quick_slot = emudome_core::quick_slot::restore(&game_files);
    // Its cheats (#287), read here too; sent once the session runs.
    let cheats = emudome_core::cheats::restore(&game_files);
    let (renderer, video) = game_video(app, state, core);
    // Trello #93: on this renderer the core would crash loading a state of this game.
    let state_load_block = state_load_block(core, renderer, &game);
    // After the previous game closed: its writes are in the "before".
    // Then, once its exit writes are done, its push to Drive (#31), in the background.
    let after_end = then(
        keep_until_end(watch_core_user_folder(app, core), document),
        cloud::after_exit(app, &game),
    );

    let (tx, rx) = std::sync::mpsc::channel::<Event>();
    let session = Session::start(
        SessionOptions {
            core_path,
            game_path: game_path.clone(),
            game_file,
            system_dir: bios::system_dir(app, core, state.data_dir.join("system")),
            save_dir,
            game: game.clone(),
            autosave_every: flow.autosave_every,
            autosave_keep: flow.autosave_keep,
            autosave_on_exit: flow.autosave_on_exit,
            quick_slot,
            resume,
            // The interface pauses it behind its opening scene and lets it go once on screen
            // (`useGameLaunch`, `useGameSession.begin`): never seen, never an automatic save.
            hold_until_shown: true,
            app_version: app.package_info().version.to_string(),
            core_options: core_options(core, renderer, &flow),
            rewind_seconds: flow.rewind_seconds,
            state_load_block,
            // The content decides the console, the core its frame's screens.
            split: core.profile().split,
            username: flow.username.clone(),
            fast_audio: flow.fast_audio,
            video,
            vfs: core.profile().vfs,
            sensors: flow.sensors,
        },
        tx,
    )
    .map_err(|e| {
        log::warn!("{} did not start: {e}", core.name());
        label.start_error(e, core.name())
    })?;

    if saves_on_unload(core) {
        session.saves_on_unload();
    }
    // `speed.spstart`: queued before the first frame runs.
    if flow.start_speed != NORMAL_SPEED {
        session.send(Command::SetSpeed(flow.start_speed));
    }
    // The cheats too: before the first frame, on the loaded game.
    if !cheats.is_empty() {
        session.send(Command::SetCheats(cheats));
    }

    let shared = session.shared().clone();
    if let Some(tone) = state.bench.as_ref().and_then(|b| b.tone()) {
        shared.audio.set_test_tone(Some(tone));
    }
    // The shortcuts reach the game only once it is open: they use its quick slot from the start.
    app.state::<PadsState>().set_slot(quick_slot);
    state.games.open(
        session,
        &Opened {
            key: game.clone(),
            core,
            console: console_id,
            library,
            core_options: flow.core_options,
            shared,
        },
        after_end,
    );
    // The core's events go to the interface. Read only once the game is open and its parts have
    // started (they queue meanwhile): the lid a resumed state records is put back through the
    // screens' session, which exists from then on.
    let app_events = app.clone();
    std::thread::spawn(move || {
        for ev in rx {
            if let Event::StateLid { closed } = ev {
                crate::screens::restore_lid(&app_events, closed);
            }
            let _ = app_events.emit(crate::events::SESSION, ev);
        }
    });
    bios::emit_fallbacks(app, &flow.bios.fallbacks);

    Ok(GameInfo {
        id: game,
        title: title.unwrap_or_else(|| {
            game_path
                .file_stem()
                .map(|s| s.to_string_lossy().into_owned())
                .unwrap_or_default()
        }),
        console: console_id.short_name().into(),
        console_id,
        core: core.name().into(),
        resumable,
        newest_save,
        newest_save_kind: newest_save_kind(newest_save, quick_slot),
        autosave_on_exit: flow.autosave_on_exit,
        quick_slot,
        state_load_block,
        speed: flow.start_speed,
        stall_ms: core.profile().stall_ms,
    })
}

/// The speed a game runs at unless `speed.spstart` says otherwise.
const NORMAL_SPEED: Speed = Speed::Factor(1.0);

/// Closes the open game (back to the library) through the close flow; returns once it is
/// closed. Off the event loop: it waits for the exit writes and the user's choice. `exit_save`
/// is the quick menu's answer to «Chiudere senza salvare?» («Salva e chiudi»: `write`, «Chiudi
/// senza salvare»: `skip`) and decides the auto quick save; none (or `setting`) follows
/// `saves.autoexit`.
#[tauri::command]
pub(crate) async fn close_game(app: tauri::AppHandle, exit_save: Option<ExitSave>) {
    let exit = exit_save.unwrap_or_default();
    let closed = crate::blocking(app, move |app| {
        closing::close_game(app, &app.state::<AppState>(), exit)
    });
    // `AppClosing`: a quit arrived meanwhile; the game is closed all the same. A command that
    // stopped was logged by `blocking`.
    if let Ok(Err(_)) = closed.await {
        log::info!("the game closed while the app is exiting");
    }
}

/// E11: the core stopped answering. Lets go of its thread without waiting for it (joining a
/// core stuck in `retro_run` never returns). The session is dead (it writes nothing more) and its
/// core is refused until EmuDome restarts (`coreNeedsRestart`).
#[tauri::command]
pub(crate) fn abandon_game(state: tauri::State<'_, AppState>) {
    state.games.abandon();
}

#[cfg(test)]
mod tests {
    use super::{
        content_error, file_title, newest_save_kind, saves_on_unload, start_load, uri_file_name,
    };
    use emudome_core::core_profile::CoreId;
    use emudome_core::saves::SlotKind;
    use emudome_core::{ErrorCode, IoCause, Resume, AUTO_SLOTS};
    use emudome_platform::ContentError;

    /// Azahar alone keeps the save in files of its own, so its unload is an exit write.
    #[test]
    fn only_a_core_with_its_own_save_files_saves_as_it_unloads() {
        assert!(saves_on_unload(CoreId::Azahar));
        assert!(!saves_on_unload(CoreId::Mgba));
        assert!(!saves_on_unload(CoreId::MelonDsDs));
    }

    /// What «Riprendi» is told the newest save is: any automatic one, the game's quick slot,
    /// another slot, or nothing.
    #[test]
    fn the_newest_save_is_said_to_be_what_it_is() {
        for slot in AUTO_SLOTS {
            assert_eq!(newest_save_kind(Some(slot), 2), Some(SlotKind::Auto));
        }
        assert_eq!(newest_save_kind(Some(2), 2), Some(SlotKind::Quick));
        assert_eq!(newest_save_kind(Some(1), 2), Some(SlotKind::Numbered));
        assert_eq!(newest_save_kind(None, 2), None);
    }

    /// #257: a slot the open names (the library's «Riprendi», V03) is the start's one load and
    /// is never asked about, whatever `saves.resume` says; without one the setting decides.
    #[test]
    fn a_picked_slot_wins_over_the_resume_setting() {
        for setting in ["always", "ask", "ingame"] {
            assert_eq!(
                start_load(setting, Some(1), Some(0)),
                (Resume::Slot(1), false)
            );
        }
        assert_eq!(start_load("always", None, Some(1)), (Resume::Newest, false));
        assert_eq!(start_load("ask", None, Some(1)), (Resume::Ask, true));
        assert_eq!(start_load("ask", None, None), (Resume::Off, false));
        assert_eq!(start_load("ingame", None, Some(1)), (Resume::Off, false));
    }

    /// A document the provider did not open keeps the kind of failure as the cause the user is
    /// told: gone, refused, or another failure (Trello #146).
    #[test]
    fn a_document_not_opened_says_why() {
        let uri = "content://com.android.externalstorage.documents/tree/primary%3AGames/document/\
                   primary%3AGames%2FKirby.gba";
        let opened = |kind| {
            content_error(
                uri,
                ContentError::Unreadable {
                    kind,
                    detail: "test".into(),
                },
            )
        };
        let unreadable = |cause| ErrorCode::RomUnreadable {
            file: "Kirby.gba".into(),
            path: uri.into(),
            cause,
        };
        assert_eq!(
            opened(std::io::ErrorKind::NotFound),
            unreadable(IoCause::NotFound)
        );
        assert_eq!(
            opened(std::io::ErrorKind::PermissionDenied),
            unreadable(IoCause::PermissionDenied)
        );
        assert_eq!(
            opened(std::io::ErrorKind::Other),
            unreadable(IoCause::Other)
        );
    }

    /// A document whose display name cannot be read is named by its URI's last part, decoded:
    /// never the whole URI as the file's name (Trello #128).
    #[test]
    fn a_document_without_a_display_name_is_named_by_its_uri() {
        assert_eq!(
            uri_file_name(
                "content://com.android.externalstorage.documents/tree/primary%3AGames/document/\
                 primary%3AGames%2FKirby%20(USA).gba"
            ),
            "Kirby (USA).gba"
        );
        assert_eq!(uri_file_name("content://media/external/file/123"), "123");
        // A malformed escape is kept, and nothing left gives the URI back.
        assert_eq!(uri_file_name("content://x/a%2"), "a%2");
        assert_eq!(
            uri_file_name("content://x/doc/raw%3A"),
            "content://x/doc/raw%3A"
        );
    }

    #[test]
    fn a_file_title_is_its_name_without_folder_and_extension() {
        assert_eq!(
            file_title("Pokemon Mystery Dungeon (Europe) (En,Fr).nds").as_deref(),
            Some("Pokemon Mystery Dungeon (Europe) (En,Fr)")
        );
        assert_eq!(
            file_title("/storage/emulated/0/ROMs/tiny.blocks.gb").as_deref(),
            Some("tiny.blocks")
        );
        assert_eq!(file_title("rom").as_deref(), Some("rom"));
        assert_eq!(file_title("").as_deref(), None);
    }
}
