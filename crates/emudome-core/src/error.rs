//! Errors shown to the user, as codes with parameters and never as sentences.
//!
//! Serialized as `{ "code": "slotEmpty", "params": { "slot": 2 } }` (`params` is absent
//! for codes without parameters). The interface turns each code into text through i18n
//! (`errors.<code>` in `app/src/i18n/*.json`); the TypeScript type is generated from this enum
//! into `app/src/generated/ErrorCode.ts`, with the list of codes in `error-codes.json`, which a
//! Vitest test holds against both message files (`crate::contract`). No code carries the OS's
//! or a library's text for the interface (Trello #128): a file that could not be read or written
//! is told by its name or path and an [`IoCause`], each a value of its own; a failure EmuDome can
//! tell apart further has a small reason enum ([`ImageProblem`], [`SignInProblem`],
//! [`PlayUpdateProblem`]); the
//! technical text goes to the log where the failure happens. The one `detail` left
//! (`effectNotLoaded`, the shader compiler's text) is not shown by the interface.

use std::path::Path;

use serde::Serialize;
use ts_rs::TS;

use crate::bios::Slot;
use crate::settings::Level;
use crate::GameKey;

/// Why a file or folder could not be read or created, as the interface needs it to say what to
/// do: the kind of an `io::Error`, never its text (that stays in the log). The interface has one
/// text per code and cause (`errorCauses.<code>.<cause>`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum IoCause {
    /// It is not there (moved, deleted, a disconnected drive).
    NotFound,
    /// The system refused EmuDome access (permissions; on Android, a folder's permission given
    /// back).
    PermissionDenied,
    /// Any other failure (a read error, a damaged disk, a name the system cannot take).
    Other,
}

impl IoCause {
    /// The cause of `e`.
    pub fn of(e: &std::io::Error) -> Self {
        Self::from(e.kind())
    }
}

impl From<std::io::ErrorKind> for IoCause {
    // `ErrorKind` is non-exhaustive and grows: compared, not matched, so a new kind is `Other`.
    fn from(kind: std::io::ErrorKind) -> Self {
        if kind == std::io::ErrorKind::NotFound {
            IoCause::NotFound
        } else if kind == std::io::ErrorKind::PermissionDenied {
            IoCause::PermissionDenied
        } else {
            IoCause::Other
        }
    }
}

impl IoCause {
    /// The cause of the first `io::Error` in `e`'s chain; `Other` when none is (the failure was
    /// not the file system's).
    pub fn of_any(e: &anyhow::Error) -> Self {
        e.chain()
            .find_map(|c| c.downcast_ref::<std::io::Error>())
            .map_or(IoCause::Other, Self::of)
    }
}

/// Why a picked image cannot become a cover or a background (`coverInvalid`): the interface has
/// one text per reason (`errorReasons.coverInvalid.<reason>`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum ImageProblem {
    /// Not a PNG, JPEG or WebP image, or one that cannot be decoded.
    Format,
    /// Over the size limits (16 MiB, 8192 px a side).
    TooLarge,
    /// The image is not there any more (the picked image, the screenshot, the ROM's icon), or
    /// its file cannot be read.
    Missing,
    /// Anything else (a framing out of bounds, the cover could not be encoded).
    Other,
}

/// Why the Google sign-in did not finish (`cloudSignInFailed`), as far as EmuDome can tell:
/// one text per reason (`errorReasons.cloudSignInFailed.<reason>`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum SignInProblem {
    /// The system's browser could not be opened.
    Browser,
    /// The sign-in was not completed in time.
    TimedOut,
    /// The user (or Google) did not grant EmuDome access to Drive.
    NotGranted,
    /// Anything else (Google refused the code, the local redirect could not listen).
    Other,
}

/// Why Google Play did not update EmuDome (`updatePlayFailed`, Android, Trello #209): one text
/// per reason (`errorReasons.updatePlayFailed.<reason>`). Play's own code and message in the log.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum PlayUpdateProblem {
    /// Play does not allow the download or the install in the phone's state now (low battery,
    /// low storage).
    NotAllowed,
    /// Play downloaded the new version but did not install it.
    NotInstalled,
}

impl ErrorCode {
    /// The game file at `path` cannot be read (`cause`): its name and its path as values.
    pub fn rom_unreadable(path: &Path, cause: IoCause) -> Self {
        ErrorCode::RomUnreadable {
            file: path
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_else(|| path.display().to_string()),
            path: path.display().to_string(),
            cause,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(tag = "code", content = "params", rename_all = "camelCase")]
pub enum ErrorCode {
    /// The file extension belongs to no supported console.
    UnsupportedFormat { ext: String },
    /// The console is planned for a later phase of the roadmap.
    ConsoleNotYet { console: String, phase: u8 },
    /// The libretro core file was not found in any search directory.
    CoreNotFound { file: String },
    /// This build does not ship the core of `console` (its id, e.g. `3ds`) for this platform
    /// (`cores.lock`): the console is not available on this device yet. Not a broken install.
    CoreUnavailable { console: String },
    /// The core file found is not the one this build ships (its sha256 differs from
    /// `cores.lock`'s): it is not loaded. The installation is damaged or was tampered with.
    CoreDamaged { file: String },
    /// The core or the game failed to load, for a reason none of the codes below names (the
    /// emulation thread did not start). The reason is in the log only.
    OpenFailed,
    /// The core file cannot be loaded or is not a libretro core EmuDome can drive (damaged,
    /// another architecture, a function missing): reinstalling EmuDome puts the right one back.
    /// The loader's text is in the log only.
    CoreIncompatible,
    /// The game file cannot be read: `file` is its name (a document's display name), `path`
    /// where it is (a document's URI), `cause` why. The OS's own text goes to the log only.
    RomUnreadable {
        file: String,
        path: String,
        cause: IoCause,
    },
    /// The game came as a document (Android) that is not a file on this device (a cloud
    /// provider's stream, `file` its name): it cannot be read again from its start, as cores and
    /// EmuDome do. Copying it to the device's storage helps.
    DocumentNotLocal { file: String },
    /// The core read the game and refused it: a bad or incomplete dump, an encrypted 3DS game,
    /// a format this core does not run.
    CoreRefusedGame,
    /// The game came as a document (Android) the system lets EmuDome read only through the
    /// handle it gave, and its core opens the game file by itself, by its path, without taking
    /// the VFS interface (`vfs.rs`). `core`: the core's id (`CoreId::name`); the interface writes
    /// its name (`details.files.core.<id>`).
    DocumentNeedsPath { core: String },
    /// The file opened has the extension of a console but its content is not a game of it (its
    /// header does not match): it has no identity, so it has no place for its saves.
    GameUnidentified,
    /// E10: the 3DS game is encrypted; EmuDome plays decrypted games only (it never decrypts,
    /// and never adds an encrypted game to the library).
    GameEncrypted,
    /// The game's save folder (`folder`) is too deep for the files its core creates under it on
    /// this system: the deepest would be `length` characters, over the `limit` the system allows
    /// (Windows without long paths: 259). Refused before the core loads, which would otherwise
    /// abort EmuDome (Azahar, Trello #94).
    SavePathTooLong {
        folder: String,
        length: usize,
        limit: usize,
    },
    /// The game's save folder (`folder`) could not be created (no permission, a file in its
    /// place, a disconnected drive): the game does not start, since its core would write its
    /// saves elsewhere (Azahar: its own folder, shared by every game; Trello #97).
    SaveFolderUnavailable { folder: String, cause: IoCause },
    /// A game on this core stopped answering and was let go (E11): its thread may still hold
    /// the core, so the core cannot open another game until EmuDome is restarted. `core` is the
    /// core's name (e.g. `mgba`).
    CoreNeedsRestart { core: String },
    /// A command that needs a running game arrived with none open.
    NoGame,
    /// EmuDome is closing (a quit arrived while a game closed): no game opens any more.
    AppClosing,
    /// The native video path does not exist on this system.
    NativeVideoUnavailable,
    /// The webview background could not be changed when switching video mode (the webview's
    /// text in the log only).
    WebviewBackgroundFailed,
    /// The slot has no saved state yet.
    SlotEmpty { slot: u8 },
    /// The state could not be saved into the slot (`cause`: the write's; `Other` when the core
    /// could not serialize its state).
    StateSaveFailed { slot: u8, cause: IoCause },
    /// The slot file exists but could not be read.
    StateLoadFailed { slot: u8, cause: IoCause },
    /// The core refused the state (another game or another core version).
    StateInvalid { slot: u8 },
    /// The slot's record says its state was taken from another game (another content id,
    /// Trello #402): refused before the core sees it, the game left as it was.
    StateOtherGame { slot: u8 },
    /// Loading states (a quick load, the auto quick save, «Annulla il caricamento», rewind) is
    /// off for the open game: its core would crash on it (`reason`, Trello #93). Saving works.
    StateLoadUnsupported {
        reason: crate::core_profile::StateLoadBlock,
    },
    /// No setting has this key.
    SettingUnknown { key: String },
    /// The setting cannot be stored at `level` (e.g. a global-only one for a single game);
    /// `levels` are the ones it can be stored at, weakest first.
    SettingLevelRefused {
        key: String,
        level: Level,
        levels: Vec<Level>,
    },
    /// The value does not fit the setting (wrong type, unknown option, out of range), or the
    /// setting holds no value (an action).
    SettingInvalidValue { key: String },
    /// A settings file could not be written.
    SettingsWriteFailed { cause: IoCause },
    /// A settings file is there but could not be read (permission, I/O error): it is not
    /// written over, so the change was not saved. Writes work again once it reads.
    SettingsReadFailed { cause: IoCause },
    /// A library folder cannot be read now (missing, disconnected drive, no permission).
    LibraryFolderUnreachable { path: String },
    /// A picked Android folder whose read permission the app no longer holds (taken back by
    /// Android when the app was uninstalled with its data kept): picking it again is enough.
    /// `path` is what the interface shows (the folder's name).
    LibraryFolderPermissionLost { path: String },
    /// A picked Android folder whose permission is gone and that Android no longer lets an app
    /// pick (`Download`, a storage's root): its games move to a subfolder picked instead, or are
    /// added as files. `path` is what the interface shows (the folder's name).
    LibraryFolderBlocked { path: String },
    /// No game in the library has this id.
    LibraryGameUnknown { id: String },
    /// The game is in the library but its file cannot be reached now.
    LibraryGameUnavailable { id: String },
    /// The library database (or a cover file) could not be written.
    LibraryWriteFailed { cause: IoCause },
    /// The library database is there but could not be read: it is not written over, so the
    /// change was not saved. Writes work again once it reads.
    LibraryReadFailed { cause: IoCause },
    /// The notifications file (`<app local data>/notifications.json`, X03) could not be written.
    NotificationsWriteFailed { cause: IoCause },
    /// The notifications file is there but could not be read: it is not written over, so the
    /// change was not kept. Writes work again once it reads.
    NotificationsReadFailed { cause: IoCause },
    /// The chosen cover (or background image) cannot be used: `reason` says why.
    CoverInvalid { reason: ImageProblem },
    /// «Annulla il caricamento» with no load to undo in this session.
    NothingToUndo,
    /// «Annulla» could not go back: the core refused the state from before the last load, or
    /// the slot from before the last save could not be written back. The reason is in the log.
    UndoFailed,
    /// E04: the in-game save of `game` cannot be used (unreadable, empty, too large). It was
    /// moved aside as `aside`; `backup_at` is the Unix ms of the newest backup, if there is one.
    #[serde(rename_all = "camelCase")]
    SaveUnreadable {
        game: GameKey,
        aside: String,
        backup_at: Option<u64>,
    },
    /// The game is open: its saves cannot change under the running session.
    SaveGameOpen,
    /// The chosen file is not a save EmuDome can import (empty, too large, not the format its
    /// extension says; which, in the log).
    SaveImportInvalid,
    /// A save file could not be read, written, copied or deleted (`cause`; `Other` when no
    /// file was at fault, e.g. the emulation thread ended before its exit writes).
    SaveFileFailed { cause: IoCause },
    /// The game's in-game save is there but could not be read: the game did not start, and the
    /// file is left as it is.
    SaveReadFailed { cause: IoCause },
    /// A save file to import, or the folder picked for imports, could not be read: `file` is its
    /// name (a document's display name; empty when none), `path` where it is (a document's URI,
    /// or the path on the desktop), `cause` why. The OS's text goes to the log only.
    SaveSourceUnreadable {
        file: String,
        path: String,
        cause: IoCause,
    },
    /// The one-time move of the saves and settings named the old way (by ROM file name, by
    /// path hash) to the game key could not run or stopped on an error. Nothing was lost: what
    /// was not moved is where it was, and it is tried again at the next start. The errors are
    /// in the log.
    SavesMigrationFailed,
    /// The one-time move ended, but `left` old files could not be given to one game for sure
    /// (no library game, several with that file name, or already a file at the new place): they
    /// stay where they were, untouched, listed in the report file `report`.
    SavesMigrationIncomplete { left: usize, report: String },
    /// Health: the one-time copy of the data to the folders of the new app identifier (Trello
    /// #90) did not finish. Nothing was lost: this run uses the old folder `old`, untouched, and
    /// the copy is tried again at the next start. `report` is the report file that lists the
    /// errors (`migration-90/report.json`), the log too.
    DataMoveFailed { old: String, report: String },
    /// Health: the folders of the new app identifier (`new`) already held data, so the data of
    /// the old ones (`old`) was not copied over it. The old folders stay as they are; the new
    /// ones are used. Shown at the start that found it; `report` lists the folders.
    DataMoveConflict {
        old: String,
        new: String,
        report: String,
    },
    /// The screenshot could not be written (`cause`; `Other` when it could not be encoded).
    ScreenshotFailed { cause: IoCause },
    /// A game's screenshots folder is there but could not be listed (L12 «Da uno screenshot»).
    ScreenshotsUnreadable { cause: IoCause },
    /// A game's cheats file is there but could not be read: no change is saved over it until it
    /// reads again (`crate::cheats`).
    CheatsReadFailed { cause: IoCause },
    /// A game's cheats could not be written.
    CheatsWriteFailed { cause: IoCause },
    /// This console's core takes no cheats (the 3DS: Azahar). The interface shows them disabled
    /// before this.
    CheatsUnsupported,
    /// A cheat has no code.
    CheatInvalid,
    /// The file picked to import cheats holds none EmuDome can read (not a RetroArch `.cht`, no
    /// codes, or too large).
    CheatsFileInvalid,
    /// The file picked to import cheats could not be read (`cause`; the OS's text in the log).
    CheatsFileUnreadable { cause: IoCause },
    /// The open game's core has no way to close the lid (`core_profile::Lid::Unsupported`:
    /// Azahar, a one-screen console). The interface shows the lid disabled before this.
    LidUnsupported,
    /// The screen layout `layout` (a `ScreenLayoutId`) cannot be shown for the open game: a
    /// custom layout that is not saved, or a one-screen game.
    ScreenLayoutUnavailable { layout: String },
    /// The screen effect `name` (a built-in one or the user's `.slangp` file name) could not
    /// be loaded or drawn; the game shows without it.
    EffectNotLoaded { name: String, detail: String },
    /// The chosen BIOS / firmware file cannot be read (`cause`).
    BiosUnreadable { cause: IoCause },
    /// The chosen file has a size the row's file never has (`size` in bytes).
    BiosWrongSize { size: u64 },
    /// The chosen file is the one of another BIOS / firmware row (`slot`).
    BiosOtherSlot { slot: Slot },
    /// EmuDome's copy of a BIOS / firmware file could not be written or deleted.
    BiosFileFailed { cause: IoCause },
    /// DSi mode was asked for without the DS and DSi system files: the game runs as a DS.
    BiosDsiFilesMissing,
    /// Booting through the DS menu was asked for without the DS system files: the game starts
    /// directly.
    BiosDsMenuFilesMissing,
    /// Drive sync does not exist in this build (it was compiled without the Google OAuth client
    /// id, a build-time value: `emudome-sync`).
    CloudNotConfigured,
    /// No Google account is signed in on this device.
    CloudNotSignedIn,
    /// The Google sign-in did not finish; `reason` says why, as far as EmuDome can tell (the
    /// technical text in the log).
    CloudSignInFailed { reason: SignInProblem },
    /// Signing in to Google is not possible on this system yet (Android: Phase 4).
    CloudSignInUnsupported,
    /// The Google sign-in was revoked or expired: only signing in again helps.
    CloudAccessExpired,
    /// Google Drive could not be reached (no network, a timeout): nothing changed, the sync is
    /// tried again later.
    CloudOffline,
    /// Google Drive has no room for `needed` bytes (`available` left, 0 when Drive only said it
    /// is full).
    CloudQuotaFull { needed: u64, available: u64 },
    /// No room on this device's disk for what comes down from Drive: `needed` bytes, `free` left.
    /// «Scarica» is refused before it begins (the game file's size and a fixed margin, nothing
    /// requested or written); a sync or a conflict's answer says it when a write finds the disk
    /// full, the file being written left as it was.
    CloudDownloadNoRoom { needed: u64, free: u64 },
    /// Google Drive answered with an error none of the other codes names (its status and
    /// reason in the log).
    CloudRequestFailed,
    /// The sync index (`<app data>/sync/index.json`) is there but cannot be read: sync stops
    /// and the file is not written over until it reads again.
    CloudIndexReadFailed { cause: IoCause },
    /// The system's credential store refused (Linux without a Secret Service, a locked
    /// keyring): the Google sign-in cannot be kept on this device. The store's text in the log.
    CloudCredentialsUnavailable,
    /// EmuDome's folder could not be opened on the Drive website: the system browser did not
    /// start (the system's text in the log), or this system opens no link (Android).
    CloudLinkNotOpened,
    /// A Drive read the interface waits for (the games on Drive, the folders) did not answer in
    /// time: nothing changed, «Riprova» asks again.
    CloudTimedOut,
    /// A save changed while it was being sent to Drive: not everything went, it is tried again.
    CloudSendIncomplete,
    /// A transfer the user stopped (its X): nothing was left half copied on either side. The
    /// commands answer it as done; the code exists so that no stop can read as a failure.
    CloudCancelled,
    /// Health (`emu://health`, `diagnostics`): the native video could not start, the game is
    /// drawn in the interface's canvas instead. Each health code's reason is in the log only.
    NativeVideoFallback,
    /// Health: a game whose core draws on the GPU (3DS) found no Vulkan device to render on
    /// (another graphics API, no Vulkan driver): it runs with the core's software renderer.
    HwRenderFallback,
    /// Health: the graphics API chosen in `video.api` (`api`: the option id, `vulkan`, `d3d12`,
    /// `opengl`) has no GPU on this system, or (chosen while the app runs) cannot show the game:
    /// EmuDome chose one by itself, until the next game's start after another choice.
    GraphicsApiUnavailable { api: String },
    /// Health: the surface the system handed over (Android's) cannot be drawn on; nothing is
    /// shown until the next one.
    VideoSurfaceFailed,
    /// Health: no audio output (no device, the device refused the stream, it went away);
    /// EmuDome keeps trying and clears this once a stream plays.
    AudioUnavailable,
    /// Health: the controllers cannot be used in this run (SDL did not start).
    ControllersUnavailable,
    /// Health: the last game on `core` (`azahar`) could not reach its save folder and wrote into
    /// the core's own user folder (`folder`) instead, shared by every game of that core: the
    /// progress of that session is there, not with the game's saves (Trello #97). Seen by
    /// comparing that folder before and after the session; EmuDome never writes or deletes there.
    CoreSavedOutsideGame { core: String, folder: String },
    /// Health: a part of EmuDome (`thread`: `video`, `audio`, `controllers`) stopped after an
    /// internal error (a panic caught in a build that unwinds; a release build aborts instead).
    ThreadStopped { thread: String },
    /// This build of EmuDome cannot update itself: it was built without the update key (a local
    /// or development build). Trello #44. (Android, not installed from Google Play, says it by
    /// the update's state, never as an error: Trello #209.)
    UpdateUnavailable,
    /// Looking for a new version failed (offline, the release server's answer: in the log).
    UpdateCheckFailed,
    /// Downloading the new version failed, or its signature did not match (in the log): nothing
    /// was installed.
    UpdateDownloadFailed,
    /// The installer of the new version could not be started (in the log): EmuDome stays as it
    /// is.
    UpdateInstallFailed,
    /// «Aggiorna l’app» with no new version found yet.
    UpdateNotReady,
    /// «Aggiorna l’app» while a game is open: the game is closed first (its saves), never
    /// cut by the restart.
    UpdateGameOpen,
    /// Android: Google Play did not update EmuDome; `reason` says why (Play's code in the log).
    /// Trello #209.
    UpdatePlayFailed { reason: PlayUpdateProblem },
    /// No log file to export: logging to a file could not start in this run (the data folder).
    LogUnavailable,
    /// The log could not be written where the user chose (`cause`).
    LogExportFailed { cause: IoCause },
    /// A licence text shipped with EmuDome could not be read: the installation is incomplete,
    /// or this is a development build without the packaged files (which file, in the log).
    LicenceUnreadable,
    /// «Togli dal telefono» on a game EmuDome may not remove: its file is not in EmuDome's own
    /// games folder (a file of the user's), or not on Google Drive (it could not come back).
    StorageGameNotRemovable,
    /// A deletion of «Spazio» stopped (`cause`; the file, in the log); what went
    /// before it is gone, the rest is as it was.
    StorageDeleteFailed { cause: IoCause },
    /// «Apri la cartella»: the game's folder could not be shown (why, in the log).
    StorageFolderUnavailable,
    /// The guided controller setup (`pad_mapping_*`, Trello #304) does not exist on this system:
    /// Android reads the system's key codes, which carry the layout already.
    PadMappingUnsupported,
    /// The controller to set up is not connected (any more).
    PadMappingNoDevice,
    /// A step, a save or a cancel of the setup arrived with no setup running (it ended: the
    /// controller was unplugged, or another call stopped it).
    PadMappingNotRunning,
    /// «Salva» with no button captured: there is nothing to save.
    PadMappingNothingCaptured,
    /// The system refused the mapping the setup made (its reason in the log); nothing was saved.
    PadMappingRefused,
    /// The saved controller mappings (`<app local data>/local-settings/pad-mappings.json`) could
    /// not be written: the system uses the mapping until EmuDome closes.
    PadMappingsWriteFailed { cause: IoCause },
    /// The saved controller mappings are there but could not be read: none is applied and the
    /// file is not written over, so no change is saved. Changes work again once it reads.
    PadMappingsReadFailed { cause: IoCause },
    /// A cheat that names its format has a line that is not of it (`line`, from 1).
    CheatMalformed { line: u32 },
    /// The disk or card a library folder is on is not there (unplugged, ejected): plugging it
    /// back is enough. `path` is what the interface shows (the folder's name).
    LibraryFolderDisconnected { path: String },
    /// «Cartella dei salvataggi» (`saves.savedir`, Trello #511) while a game is open, opening or
    /// closing: its files are the core's. Nothing was moved.
    SavesMoveGameOpen,
    /// The saves' move while a Drive sync runs on them: tried again once it ends. Nothing was
    /// moved.
    SavesMoveSyncRunning,
    /// The folder chosen for the saves is the one they are in already.
    SavesMoveSameFolder,
    /// The folder chosen for the saves is inside the one they are in, or holds it: a copy into
    /// itself. Nothing was moved.
    SavesMoveInsideSaves,
    /// The folder chosen for the saves holds files of its own (not an earlier, unfinished move of
    /// these saves): nothing is copied over them or mixed in. Nothing was moved.
    SavesMoveFolderNotEmpty,
    /// The disk of the folder chosen has no room for the saves: `needed` bytes (with a margin),
    /// `free` left. Nothing was moved.
    SavesMoveNoRoom { needed: u64, free: u64 },
    /// Under the folder chosen, a 3DS game's own files (Azahar's emulated NAND) would be `length`
    /// characters long, over the `limit` the system allows (Windows without long paths: 259):
    /// those games could not start there (Trello #94). Nothing was moved.
    SavesMovePathTooLong { length: usize, limit: usize },
    /// The saves' move stopped (`cause`; the file and the system's text in the log): a file could
    /// not be read, written, or was not equal to its original once copied. The saves are all
    /// still in their folder, which EmuDome keeps using; choosing the same folder again goes on.
    SavesMoveFailed { cause: IoCause },
    /// Changing the saves' folder does not exist on this system (Android: a folder picked there is
    /// a document tree, and the cores take their save folder as a path).
    SavesMoveUnavailable,
    /// Health: the file that says where this device keeps its saves
    /// (`<app local data>/saves-location.json`) is there but cannot be read (`cause`): this run
    /// uses EmuDome's own folder, the file is not written over, and the saves cannot move until it
    /// reads again.
    SavesLocationUnreadable { cause: IoCause },
    /// Health: the saves' folder this device uses (`folder`, chosen in «Cartella dei salvataggi»)
    /// is not there (a disk unplugged, the folder moved or deleted).
    SavesFolderMissing { folder: String },
    /// The saves are moving to another folder now: a second move, a game's opening or a save
    /// written meanwhile waits for it to end.
    SavesMoveRunning,
    /// A game was let go this run (E11, a close that timed out): its core may still write into
    /// the saves, so they do not move until EmuDome restarts.
    SavesMoveNeedsRestart,
    /// «Usa la cartella di EmuDome» while the saves can be used where they are and that folder
    /// holds no saves: they are moved there, not looked for there.
    SavesRelocateNotNeeded,
    /// «Scegli dove sono…» on a folder that holds no EmuDome saves: a wrong pick is not taken.
    SavesRelocateNoSaves,
    /// «Scegli dove sono…» on the unfinished copy of a move (stamped): it lacks part of the saves.
    SavesRelocateUnfinished,
}

impl crate::StartError {
    /// The code the interface shows for a game that did not start on `core` (its name, e.g.
    /// `mgba`). The error's own text is for the log (its `Display`), logged by the caller.
    pub fn into_code(self, core: &str) -> ErrorCode {
        match self {
            crate::StartError::CoreNeedsRestart => ErrorCode::CoreNeedsRestart {
                core: core.to_owned(),
            },
            crate::StartError::CoreUnloadable { .. }
            | crate::StartError::CoreIncompatible { .. } => ErrorCode::CoreIncompatible,
            crate::StartError::RomUnreadable { path, cause, .. } => {
                ErrorCode::rom_unreadable(&path, cause)
            }
            crate::StartError::CoreRefusedGame => ErrorCode::CoreRefusedGame,
            crate::StartError::GameNeedsPath => ErrorCode::DocumentNeedsPath {
                core: core.to_owned(),
            },
            crate::StartError::ThreadFailed { .. } => ErrorCode::OpenFailed,
            crate::StartError::SaveReadFailed { cause, .. } => ErrorCode::SaveReadFailed { cause },
            crate::StartError::SaveFolderUnavailable { folder, cause, .. } => {
                ErrorCode::SaveFolderUnavailable {
                    folder: folder.display().to_string(),
                    cause,
                }
            }
        }
    }
}

impl From<crate::save_path::SavePathTooLong> for ErrorCode {
    fn from(e: crate::save_path::SavePathTooLong) -> Self {
        ErrorCode::SavePathTooLong {
            folder: e.save_dir.display().to_string(),
            length: e.length,
            limit: e.limit,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{ErrorCode, IoCause};

    #[test]
    fn a_save_folder_too_deep_says_where_and_by_how_much() {
        let e = crate::save_path::SavePathTooLong {
            save_dir: "C:/deep/saves/3ds/00".into(),
            path: "C:/deep/saves/3ds/00/Azahar/x".into(),
            length: 260,
            limit: 259,
        };
        assert_eq!(
            serde_json::to_value(ErrorCode::from(e)).unwrap(),
            serde_json::json!({ "code": "savePathTooLong",
                "params": { "folder": "C:/deep/saves/3ds/00", "length": 260, "limit": 259 } })
        );
    }

    #[test]
    fn a_start_error_becomes_a_code_the_interface_can_explain() {
        use crate::StartError;
        let code = |e: StartError| e.into_code("mgba");
        assert_eq!(
            code(StartError::CoreNeedsRestart),
            ErrorCode::CoreNeedsRestart {
                core: "mgba".into()
            }
        );
        // The loader's text (it holds the core's path) stays in the log.
        assert_eq!(
            serde_json::to_value(code(StartError::CoreUnloadable {
                detail: "C:/EmuDome/cores/mgba_libretro.dll: bad image".into()
            }))
            .unwrap(),
            serde_json::json!({ "code": "coreIncompatible" })
        );
        assert_eq!(
            code(StartError::ThreadFailed {
                detail: "os error 8".into()
            }),
            ErrorCode::OpenFailed
        );
        // The file and its path as values of their own, the OS's text left out (Trello #128).
        assert_eq!(
            serde_json::to_value(code(StartError::RomUnreadable {
                path: "D:/games/Kirby (USA).gba".into(),
                cause: IoCause::NotFound,
                detail: "The system cannot find the file specified. (os error 2)".into(),
            }))
            .unwrap(),
            serde_json::json!({ "code": "romUnreadable", "params": {
                "file": "Kirby (USA).gba", "path": "D:/games/Kirby (USA).gba", "cause": "notFound" } })
        );
        assert_eq!(
            code(StartError::CoreRefusedGame),
            ErrorCode::CoreRefusedGame
        );
        assert_eq!(
            serde_json::to_value(ErrorCode::CoreRefusedGame).unwrap(),
            serde_json::json!({ "code": "coreRefusedGame" })
        );
        assert_eq!(
            serde_json::to_value(code(StartError::SaveFolderUnavailable {
                folder: "saves/3ds/00".into(),
                cause: IoCause::PermissionDenied,
                detail: "denied".into(),
            }))
            .unwrap(),
            serde_json::json!({ "code": "saveFolderUnavailable",
                "params": { "folder": "saves/3ds/00", "cause": "permissionDenied" } })
        );
    }

    #[test]
    fn an_io_error_becomes_its_cause_and_a_new_kind_is_other() {
        use std::io::{Error, ErrorKind};
        assert_eq!(
            IoCause::of(&Error::from(ErrorKind::NotFound)),
            IoCause::NotFound
        );
        assert_eq!(
            IoCause::of(&Error::from(ErrorKind::PermissionDenied)),
            IoCause::PermissionDenied
        );
        assert_eq!(
            IoCause::of(&Error::from(ErrorKind::UnexpectedEof)),
            IoCause::Other
        );
        assert_eq!(IoCause::of(&Error::other("x")), IoCause::Other);
        // Through an anyhow chain: the io::Error under the context, or Other without one.
        let wrapped = anyhow::Error::new(Error::from(ErrorKind::PermissionDenied))
            .context("cannot write the slot");
        assert_eq!(IoCause::of_any(&wrapped), IoCause::PermissionDenied);
        assert_eq!(
            IoCause::of_any(&anyhow::anyhow!("core refused")),
            IoCause::Other
        );
        assert_eq!(
            serde_json::to_value(ErrorCode::StateSaveFailed {
                slot: 3,
                cause: IoCause::of_any(&wrapped)
            })
            .unwrap(),
            serde_json::json!({ "code": "stateSaveFailed",
                "params": { "slot": 3, "cause": "permissionDenied" } })
        );
        // A path with no file name keeps the whole path as its name.
        assert_eq!(
            ErrorCode::rom_unreadable(std::path::Path::new("/"), IoCause::Other),
            ErrorCode::RomUnreadable {
                file: "/".into(),
                path: "/".into(),
                cause: IoCause::Other
            }
        );
    }

    #[test]
    fn serializes_as_code_and_params() {
        let json = serde_json::to_value(ErrorCode::SlotEmpty { slot: 2 }).unwrap();
        assert_eq!(
            json,
            serde_json::json!({ "code": "slotEmpty", "params": { "slot": 2 } })
        );
        let json = serde_json::to_value(ErrorCode::NoGame).unwrap();
        assert_eq!(json, serde_json::json!({ "code": "noGame" }));
        let json = serde_json::to_value(ErrorCode::SaveUnreadable {
            game: crate::GameKey::parse("gba:1a").unwrap(),
            aside: "broken-1.sav".into(),
            backup_at: Some(5),
        })
        .unwrap();
        assert_eq!(
            json,
            serde_json::json!({ "code": "saveUnreadable",
                "params": { "game": "gba:1a", "aside": "broken-1.sav", "backupAt": 5 } })
        );
    }
}
