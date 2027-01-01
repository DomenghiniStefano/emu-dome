// Typed bridge to the Rust commands. The interface goes through here only.
import { convertFileSrc, invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { getVersion } from '@tauri-apps/api/app'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import saveSlots from '@/generated/save-slots.json'
import type { BiosStatus } from '@/generated/BiosStatus'
import type { Button } from '@/generated/Button'
import type { ClosingProgress } from '@/generated/ClosingProgress'
import type { ConsoleId } from '@/generated/ConsoleId'
import type { CoverKind } from '@/generated/CoverKind'
import type { CoverView } from '@/generated/CoverView'
import type { EmuEvent } from '@/generated/EmuEvent'
import type { ErrorCode } from '@/generated/ErrorCode'
import type { FolderImport } from '@/generated/FolderImport'
import type { GameId } from '@/generated/GameId'
import type { GameOverride } from '@/generated/GameOverride'
import type { InputDisplayState } from '@/generated/InputDisplayState'
import type { MappingEnded } from '@/generated/MappingEnded'
import type { MappingProgress } from '@/generated/MappingProgress'
import type { MappingsOverview } from '@/generated/MappingsOverview'
import type { MappingStep } from '@/generated/MappingStep'
import type { NavAction } from '@/generated/NavAction'
import type { Notification } from '@/generated/Notification'
import type { Preset } from '@/generated/Preset'
import type { PresetChange } from '@/generated/PresetChange'
import type { ReleaseNotes } from '@/generated/ReleaseNotes'
import type { UpdateStatus } from '@/generated/UpdateStatus'
import type { PadFamily } from '@/generated/PadFamily'
import type { SavedMapping } from '@/generated/SavedMapping'
import type { UnmappedPad } from '@/generated/UnmappedPad'
import type { SettingKey } from '@/generated/SettingKey'
import type { SettingRecent } from '@/generated/SettingRecent'
import type { SettingRow } from '@/generated/SettingRow'
import type { SettingValue } from '@/generated/SettingValue'
import type { SettingsSchema } from '@/generated/SettingsSchema'
import type { SettingsScope } from '@/generated/SettingsScope'
import type { ExitSave } from '@/generated/ExitSave'
import type { Speed } from '@/generated/Speed'
import type { BiosRow } from '@/generated/app/BiosRow'
import type { CloudChoice } from '@/generated/app/CloudChoice'
import type { CloudFolders } from '@/generated/app/CloudFolders'
import type { CloudDevice } from '@/generated/app/CloudDevice'
import type { CloudGame } from '@/generated/app/CloudGame'
import type { CloudGameConflict } from '@/generated/app/CloudGameConflict'
import type { CloudSaves } from '@/generated/app/CloudSaves'
import type { CloudNoticeTexts } from '@/generated/app/CloudNoticeTexts'
import type { NoticePressed } from '@/generated/app/NoticePressed'
import type { CloudInUse } from '@/generated/app/CloudInUse'
import type { CloudInUseEvent } from '@/generated/app/CloudInUseEvent'
import type { CloudProgress } from '@/generated/app/CloudProgress'
import type { CloudPushEvent } from '@/generated/app/CloudPushEvent'
import type { CloudStatus } from '@/generated/app/CloudStatus'
import type { ControlsBindings } from '@/generated/app/ControlsBindings'
import type { CoreRestart } from '@/generated/app/CoreRestart'
import type { CoverSource } from '@/generated/app/CoverSource'
import type { Licence } from '@/generated/app/Licence'
import type { StorageStatus } from '@/generated/app/StorageStatus'
import type { StorageBreakdown } from '@/generated/app/StorageBreakdown'
import type { StorageQuickGame } from '@/generated/app/StorageQuickGame'
import type { StorageQuickPick } from '@/generated/app/StorageQuickPick'
import type { GameScreenshot } from '@/generated/app/GameScreenshot'
import type { PickedImage } from '@/generated/app/PickedImage'
import type { FolderSaves } from '@/generated/app/FolderSaves'
import type { GameInfo } from '@/generated/app/GameInfo'
import type { GameSaves } from '@/generated/app/GameSaves'
import type { HotkeyEvent } from '@/generated/app/HotkeyEvent'
import type { ImportCandidate } from '@/generated/app/ImportCandidate'
import type { GameCheats } from '@/generated/app/GameCheats'
import type { Cheat } from '@/generated/Cheat'
import type { CheatFormat } from '@/generated/CheatFormat'
import type { CheatProblem } from '@/generated/CheatProblem'
import type { Library } from '@/generated/app/Library'
import type { LibraryChanged } from '@/generated/app/LibraryChanged'
import type { LibraryGame } from '@/generated/app/LibraryGame'
import type { LibraryScanEvent } from '@/generated/app/LibraryScanEvent'
import type { PadInfo } from '@/generated/app/PadInfo'
import type { PadState } from '@/generated/app/PadState'
import type { PointerArea } from '@/generated/app/PointerArea'
import type { StickCursor } from '@/generated/app/StickCursor'
import type { ScreenPlacements } from '@/generated/app/ScreenPlacements'
import type { CustomLayout } from '@/generated/CustomLayout'
import type { CustomScreen } from '@/generated/CustomScreen'
import type { ScreenLayoutId } from '@/generated/ScreenLayoutId'
import type { VideoInset } from '@/generated/VideoInset'
import type { ScreenStatus } from '@/generated/ScreenStatus'
import type { TouchLayout } from '@/generated/TouchLayout'
import type { TouchSetup } from '@/generated/TouchSetup'
import type { TouchControlId } from '@/generated/TouchControlId'
import type { SaveExport } from '@/generated/app/SaveExport'
import type { SaveMatch } from '@/generated/app/SaveMatch'
import type { SavesMigration } from '@/generated/app/SavesMigration'
import type { SavesLocation } from '@/generated/app/SavesLocation'
import type { SavesMoveProgress } from '@/generated/app/SavesMoveProgress'
import type { SavesMoved } from '@/generated/app/SavesMoved'
import type { SavesSummary } from '@/generated/app/SavesSummary'
import type { SettingsChanged } from '@/generated/app/SettingsChanged'
import type { SlotInfo } from '@/generated/app/SlotInfo'
import type { Stats } from '@/generated/app/Stats'
import type { Theme } from '@/generated/app/Theme'
import type { GraphicsApi } from '@/generated/app/GraphicsApi'
import type { VideoMode } from '@/generated/app/VideoMode'
import { DevRoute } from '@/lib/devRoutes'

// The Kit page in a plain browser (`pnpm dev`, then `#kit`): there is no Tauri there, and this
// module reads Tauri's internals as it loads (`convertFileSrc` below), so the page would stop before
// mounting. Development and the Kit page only, it stands in for the bridge, answering every command
// with nothing, as scripts/headless/kit-nav.mjs does. It lives here, the one module that talks to
// Tauri, and runs before anything below reads the bridge.
if (
  import.meta.env.DEV &&
  (Object.values(DevRoute) as string[]).includes(window.location.hash) &&
  !('__TAURI_INTERNALS__' in window)
) {
  Object.assign(window, {
    __TAURI_INTERNALS__: {
      metadata: {
        currentWindow: { label: 'main' },
        currentWebview: { windowLabel: 'main', label: 'main' },
      },
      transformCallback: () => 1,
      unregisterCallback: () => undefined,
      convertFileSrc: (path: string, protocol = 'asset') =>
        `http://${protocol}.localhost/${encodeURIComponent(path)}`,
      invoke: async (cmd: string) => (cmd === 'plugin:event|listen' ? 1 : null),
    },
    __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => undefined },
  })
}

// The bridge's types are generated from the Rust types (ts-rs) and the settings catalogue into
// src/generated/ (crates/emudome-core/src/contract.rs, app/src-tauri/src/contract.rs): a `cargo
// test` fails while they are stale. Never write one here by hand; the one below has no Rust
// type the contract can reach yet (see its comment).
export type { ActionStyle } from '@/generated/ActionStyle'
export type { BackupReason } from '@/generated/BackupReason'
export type { BindingTable } from '@/generated/BindingTable'
export type { BiosSlot } from '@/generated/BiosSlot'
export type { BiosStatus } from '@/generated/BiosStatus'
export type { Button } from '@/generated/Button'
export type { ChoiceStyle } from '@/generated/ChoiceStyle'
export type { ClosingPhase } from '@/generated/ClosingPhase'
export type { ClosingProgress } from '@/generated/ClosingProgress'
export type { ClosingPurpose } from '@/generated/ClosingPurpose'
export type { ClosingStep } from '@/generated/ClosingStep'
export type { ConsoleId } from '@/generated/ConsoleId'
export type { CoverKind } from '@/generated/CoverKind'
export type { CoverView } from '@/generated/CoverView'
export type { EmuEvent } from '@/generated/EmuEvent'
export type { ErrorCode } from '@/generated/ErrorCode'
export type { FolderImport } from '@/generated/FolderImport'
export type { GameId } from '@/generated/GameId'
export type { InputDisplayState } from '@/generated/InputDisplayState'
export type { StickPosition } from '@/generated/StickPosition'
export type { GameFamily } from '@/generated/GameFamily'
export type { GameOverride } from '@/generated/GameOverride'
export type { GameRegion } from '@/generated/GameRegion'
export type { HotkeyId } from '@/generated/HotkeyId'
export type { HotkeyStatus } from '@/generated/HotkeyStatus'
export type { ImportFormat } from '@/generated/ImportFormat'
export type { NavAction } from '@/generated/NavAction'
export type { Notice } from '@/generated/Notice'
export type { Notification } from '@/generated/Notification'
export type { ReleaseNotes } from '@/generated/ReleaseNotes'
export type { PadFamily } from '@/generated/PadFamily'
export type { Pos } from '@/generated/Pos'
export type { Preset } from '@/generated/Preset'
export type { PresetChange } from '@/generated/PresetChange'
export type { SettingDevice } from '@/generated/SettingDevice'
export type { SettingEntry } from '@/generated/SettingEntry'
export type { SettingKey } from '@/generated/SettingKey'
export type { SettingKind } from '@/generated/SettingKind'
export type { SettingLevel } from '@/generated/SettingLevel'
export type { SettingPageGroup } from '@/generated/SettingPageGroup'
export type { SettingPlatform } from '@/generated/SettingPlatform'
export type { SettingRecent } from '@/generated/SettingRecent'
export type { SettingRow } from '@/generated/SettingRow'
export type { SettingSection } from '@/generated/SettingSection'
export type { SettingShowIf } from '@/generated/SettingShowIf'
export type { IoCause } from '@/generated/IoCause'
export type { ImageProblem } from '@/generated/ImageProblem'
export type { SignInProblem } from '@/generated/SignInProblem'
export type { PlayUpdateProblem } from '@/generated/PlayUpdateProblem'
export type { SettingsSchema } from '@/generated/SettingsSchema'
export type { SettingsScope } from '@/generated/SettingsScope'
export type { SettingValue } from '@/generated/SettingValue'
export type { SliderUnit } from '@/generated/SliderUnit'
export type { ExitSave } from '@/generated/ExitSave'
export type { SaveSlotKind } from '@/generated/SaveSlotKind'
export type { Speed } from '@/generated/Speed'
export type { StateLoadBlock } from '@/generated/StateLoadBlock'
export type { UpdateState } from '@/generated/UpdateState'
export type { UpdateStatus } from '@/generated/UpdateStatus'
export type { CustomLayout } from '@/generated/CustomLayout'
export type { CustomScreen } from '@/generated/CustomScreen'
export type { PxRect } from '@/generated/PxRect'
export type { ScreenId } from '@/generated/ScreenId'
export type { ScreenLayoutId } from '@/generated/ScreenLayoutId'
export type { ScreenPlacement } from '@/generated/ScreenPlacement'
export type { VideoAlign } from '@/generated/VideoAlign'
export type { VideoInset } from '@/generated/VideoInset'
export type { ScreenRect } from '@/generated/ScreenRect'
export type { ScreenRotation } from '@/generated/ScreenRotation'
export type { ScreenStatus } from '@/generated/ScreenStatus'
export type { TouchBehaviour } from '@/generated/TouchBehaviour'
export type { TouchControl } from '@/generated/TouchControl'
export type { TouchControlId } from '@/generated/TouchControlId'
export type { TouchLayout } from '@/generated/TouchLayout'
export type { TouchScreenShape } from '@/generated/TouchScreenShape'
export type { TouchOrientation } from '@/generated/TouchOrientation'
export type { TouchSetup } from '@/generated/TouchSetup'
/** The touch controls that are a stick (`ControlId::stick` in Rust: the Circle Pad the left one,
 * the C-stick the right one). */
export type TouchStickId = Extract<TouchControlId, 'circlePad' | 'cStick'>
export type { ScreenPlacements } from '@/generated/app/ScreenPlacements'
export type { BiosRow } from '@/generated/app/BiosRow'
export type { CloudAccount } from '@/generated/app/CloudAccount'
export type { CloudChoice } from '@/generated/app/CloudChoice'
export type { CloudConflict } from '@/generated/app/CloudConflict'
export type { CloudFolder } from '@/generated/app/CloudFolder'
export type { CloudFolderRef } from '@/generated/app/CloudFolderRef'
export type { CloudFolders } from '@/generated/app/CloudFolders'
export type { CloudDevice } from '@/generated/app/CloudDevice'
export type { CloudGame } from '@/generated/app/CloudGame'
export type { CloudGameConflict } from '@/generated/app/CloudGameConflict'
export type { CloudSaves } from '@/generated/app/CloudSaves'
export type { CloudNoticeTexts } from '@/generated/app/CloudNoticeTexts'
export type { CloudSavesState } from '@/generated/app/CloudSavesState'
export type { CloudGameState } from '@/generated/app/CloudGameState'
export type { CloudInUse } from '@/generated/app/CloudInUse'
export type { CloudInUseEvent } from '@/generated/app/CloudInUseEvent'
export type { CloudPhase } from '@/generated/app/CloudPhase'
export type { CloudProgress } from '@/generated/app/CloudProgress'
export type { CloudPushEvent } from '@/generated/app/CloudPushEvent'
export type { CloudPushState } from '@/generated/app/CloudPushState'
export type { CloudStatus } from '@/generated/app/CloudStatus'
export type { CloudVersion } from '@/generated/app/CloudVersion'
export type { DriveQuota } from '@/generated/app/DriveQuota'
export type { ComboRow } from '@/generated/app/ComboRow'
export type { ControlsBindings } from '@/generated/app/ControlsBindings'
export type { CoreRestart } from '@/generated/app/CoreRestart'
export type { CoverSource } from '@/generated/app/CoverSource'
export type { Licence } from '@/generated/app/Licence'
export type { StorageStatus } from '@/generated/app/StorageStatus'
export type { StorageBreakdown } from '@/generated/app/StorageBreakdown'
export type { StorageGame } from '@/generated/app/StorageGame'
export type { StorageGameLocation } from '@/generated/app/StorageGameLocation'
export type { StorageQuickGame } from '@/generated/app/StorageQuickGame'
export type { StorageQuickSlot } from '@/generated/app/StorageQuickSlot'
export type { StorageQuickPick } from '@/generated/app/StorageQuickPick'
export type { StorageScreenshotCount } from '@/generated/app/StorageScreenshotCount'
export type { LicenceKind } from '@/generated/app/LicenceKind'
export type { GameScreenshot } from '@/generated/app/GameScreenshot'
export type { PickedImage } from '@/generated/app/PickedImage'
export type { FolderSaves } from '@/generated/app/FolderSaves'
export type { GameInfo } from '@/generated/app/GameInfo'
export type { GameSaves } from '@/generated/app/GameSaves'
export type { HotkeyEvent } from '@/generated/app/HotkeyEvent'
export type { ImportCandidate } from '@/generated/app/ImportCandidate'
export type { GameCheats } from '@/generated/app/GameCheats'
export type { Cheat } from '@/generated/Cheat'
export type { CheatFormat } from '@/generated/CheatFormat'
export type { CheatProblem } from '@/generated/CheatProblem'
export type { CheatProblemReason } from '@/generated/CheatProblemReason'
export type { Library } from '@/generated/app/Library'
export type { FolderAccess } from '@/generated/app/FolderAccess'
export type { LibraryFolder } from '@/generated/app/LibraryFolder'
export type { LibraryGame } from '@/generated/app/LibraryGame'
export type { LibraryChanged } from '@/generated/app/LibraryChanged'
export type { LibraryScanEvent } from '@/generated/app/LibraryScanEvent'
export type { PadInfo } from '@/generated/app/PadInfo'
export type { PadState } from '@/generated/app/PadState'
export type { PointerArea } from '@/generated/app/PointerArea'
export type { StickCursor } from '@/generated/app/StickCursor'
export type { QuickSave } from '@/generated/app/QuickSave'
export type { RemapRow } from '@/generated/app/RemapRow'
export type { SaveBackup } from '@/generated/app/SaveBackup'
export type { SaveExport } from '@/generated/app/SaveExport'
export type { SaveFile } from '@/generated/app/SaveFile'
export type { SaveMatch } from '@/generated/app/SaveMatch'
export type { SavesMigration } from '@/generated/app/SavesMigration'
export type { SavesLocation } from '@/generated/app/SavesLocation'
export type { SavesMoveProgress } from '@/generated/app/SavesMoveProgress'
export type { SavesMoved } from '@/generated/app/SavesMoved'
export type { SavesSummary } from '@/generated/app/SavesSummary'
export type { SettingsChanged } from '@/generated/app/SettingsChanged'
export type { SlotInfo } from '@/generated/app/SlotInfo'
export type { Stats } from '@/generated/app/Stats'
export type { Theme } from '@/generated/app/Theme'
export type { VideoMode } from '@/generated/app/VideoMode'

/** Kept for the toasts, which only need the name. */
export type GamepadEvent = Pick<PadInfo, 'name'>

/** The first automatic save (`auto.state`), Rust's `AUTO_SLOT`. */
export const AUTO_SLOT: number = saveSlots.auto

/** Whether a slot is one of EmuDome's automatic saves (Rust's `AUTO_SLOTS`, kept in turn), not a
 * slot of the user's. */
export const isAutoSlot = (slot: number): boolean => saveSlots.rotation.includes(slot)

/** The last of the user's slots (Rust's `quick_slot::LAST`). */
export const LAST_SLOT: number = saveSlots.last

/**
 * One round of the canvas loop in bench mode (`WebviewFrame` in src-tauri/src/bench.rs, behind
 * the off-by-default `bench` feature): `t` in ms since the Unix epoch, `seq` the game frame.
 */
export interface BenchFrame {
  t: number
  seq: number
  drawn: boolean
}

/** URL of the `emu://` protocol (on Windows it becomes http://emu.localhost/...). */
export const frameUrl = convertFileSrc('frame', 'emu')
/** URL of an image the user chose as background (`video.surroundImg` holds its file name). */
export const backgroundUrl = (name: string) =>
  `${convertFileSrc('background', 'emu')}/${encodeURIComponent(name)}`
/** The thumbnail of that image, for the Settings tile (the whole image when it has none). */
export const backgroundThumbUrl = (name: string) =>
  `${convertFileSrc('background-thumb', 'emu')}/${encodeURIComponent(name)}`

export const emu = {
  startupGame: () => invoke<string | null>('startup_game'),
  /** `general.start` = «last game»: the library game to open at startup (none: the library). */
  startupLastGame: () => invoke<LibraryGame | null>('startup_last_game'),
  /** A game reached the running app from outside (Android's «Open with», `emu://open-game`): its
   * document or path, as `startupGame` gives it. */
  onOpenGame: (cb: (game: string) => void): Promise<UnlistenFn> =>
    listen<string>('emu://open-game', e => cb(e.payload)),
  /** The file extensions «Apri un file» offers (every console whose games open today). */
  openExtensions: () => invoke<string[]>('open_extensions'),
  /** «Apri un file»: the game file picked (a path, or a `content://` document on Android, its
   * extension checked by Rust); `filter` names the extensions in the desktop's dialog. null =
   * cancelled. */
  pickGameFile: (filter: string) => invoke<string | null>('pick_game_file', { filter }),
  /** The title of a game file outside the library: its file name without the extension (a
   * document's display name, never its URI); null when a document's name cannot be read. */
  gameFileTitle: (path: string) => invoke<string | null>('game_file_title', { path }),
  videoMode: () => invoke<[VideoMode, boolean]>('video_mode'),
  /** The graphics API the GPU runs on, as `video.api`'s option id; null before the GPU is in
   * use (the webview path) or on one the setting does not offer. */
  graphicsApi: () => invoke<GraphicsApi | null>('video_graphics_api'),
  setVideoMode: (mode: VideoMode) => invoke<void>('set_video_mode', { mode }),
  openGame: (path: string) => invoke<GameInfo>('open_game', { path }),
  /** Closes the open game through the close flow. `exitSave` decides the auto quick save: `write`
   * («Salva e chiudi»), `skip` («Chiudi senza salvare»); none follows `saves.autoexit`. */
  closeGame: (exitSave?: ExitSave) => invoke<void>('close_game', { exitSave }),
  /** Closing a game took too long: keep waiting for its saves (`emu://closing`). */
  closeWait: () => invoke<void>('close_wait'),
  /** Closing a game took too long or a save failed: close without it (progress may be lost). */
  closeAnyway: () => invoke<void>('close_anyway'),
  /** Every step of closing a game, the window or the app (saving, saved, timeout, failed). */
  onClosing: (cb: (e: ClosingProgress) => void): Promise<UnlistenFn> =>
    listen<ClosingProgress>('emu://closing', e => cb(e.payload)),
  /** E11: let go of a core that stopped answering (does not wait for it). */
  abandonGame: () => invoke<void>('abandon_game'),
  /** The auto quick save (slot 0) and slots 1..count of the open game. */
  listSlots: (count: number) => invoke<SlotInfo[]>('list_slots', { count }),
  setSpeed: (speed: Speed) => invoke<void>('set_speed', { speed }),
  setPaused: (paused: boolean) => invoke<void>('set_paused', { paused }),
  /** While the menu is open the controllers navigate it (`emu://nav`) instead of playing.
   * Opening it lets go of the keyboard's buttons. */
  setMenuOpen: (open: boolean) => invoke<void>('set_menu_open', { open }),
  /** F11 and «A schermo intero»: fullscreen on / off; resolves whether it is now on. */
  toggleFullscreen: () => invoke<boolean>('toggle_fullscreen'),
  isFullscreen: () => invoke<boolean>('is_fullscreen'),
  /** The edges kept clear of the native game (shares of the window: the quick menu, the touch
   * controls); it is fitted in the rest. */
  setVideoInset: (inset: VideoInset) => invoke<void>('set_video_inset', { inset }),
  /** «Muto» in the quick menu: silence for the open game only. */
  setMuted: (muted: boolean) => invoke<void>('set_muted', { muted }),
  saveState: (slot: number) => invoke<void>('save_state', { slot }),
  loadState: (slot: number) => invoke<void>('load_state', { slot }),
  reset: () => invoke<void>('reset_game'),
  /** Rewind on or off (Backspace and L3 + L2 reach it in Rust, `key` and the controllers). */
  rewind: (on: boolean) => invoke<void>('rewind', { on }),
  /** The pause's «Torna indietro» (#381): the game shows the moment `seconds` before the pause;
   * resuming goes on from it. */
  rewindScrub: (seconds: number) => invoke<void>('rewind_scrub', { seconds }),
  /** F12, L3 + B, quick menu › Strumenti: PNG next to the saves (`screenshotSaved`). */
  screenshot: () => invoke<void>('screenshot'),
  /** «Annulla il caricamento» (`saves.undo`): back to before the last load (`loadUndone`). */
  undoLoad: () => invoke<void>('undo_load'),
  /** «Salvato nello slot N · Annulla»: the slot gets back what it held (`saveUndone`). */
  undoSave: () => invoke<void>('undo_save'),
  /** A game button from the touch controls. */
  input: (button: Button, pressed: boolean) => invoke<void>('input', { button, pressed }),
  /** The touch controls (Trello #29): the layouts of one console, C06's «Salva», the Circle Pad
   * and the vibration of a press. */
  touch: {
    /** The layouts saved on this device for `console`, its controls and the size / opacity
     * limits. */
    layouts: (console: ConsoleId) => invoke<TouchSetup>('touch_layouts', { console }),
    /** Saves each layout given for `console` (`null`: that orientation stays as stored) in one
     * write, and makes them the ones shown there. */
    setLayouts: (console: ConsoleId, portrait: TouchLayout | null, landscape: TouchLayout | null) =>
      invoke<void>('touch_set_layouts', { console, portrait, landscape }),
    /** A touch stick (the Circle Pad: left stick, the C-stick: right stick) at (x, y), each
     * -1..1, y downwards; (0, 0) let go. */
    stick: (control: TouchStickId, x: number, y: number) =>
      invoke<void>('touch_stick', { control, x, y }),
    /** The mouse's movement over the game (`pad.gyro` = mouse): `dx`, `dy` pixels summed since the
     * last call, in a `width` x `height` pixel game area. Rust turns it into the tilt. */
    mouseMove: (dx: number, dy: number, width: number, height: number) =>
      invoke<void>('motion_mouse', { dx, dy, width, height }),
    /** A press's vibration, `strength` 1–100 (`touch.thapt`); nothing on the desktop. */
    haptic: (strength: number) => invoke<void>('haptic', { strength }),
  },
  /** A key (`KeyboardEvent.code`) for Rust to route in game: a game button or a shortcut. */
  key: (code: string, pressed: boolean, repeat: boolean) =>
    invoke<void>('key', { code, pressed, repeat }),
  /** The page lost the focus (Rust lets go of every key: game buttons, fast forward, rewind) or
   * got it back; with `general.bgpause` the game pauses meanwhile (`emu://hotkey` `paused`). */
  windowFocus: (focused: boolean) => invoke<void>('window_focus', { focused }),
  /** The DS touch screen: the pointer at (x, y) in `area`; Rust maps it to the bottom screen. */
  pointer: (x: number, y: number, pressed: boolean, area: PointerArea) =>
    invoke<void>('pointer', { x, y, pressed, area }),
  stats: () => invoke<Stats>('stats'),
  /**
   * NDS / 3DS screens (Trello #28): the open game's layout, swap and lid. Every change (from
   * these, L3 + Y / R3 / Select, or a `screens.*` setting) arrives on `onChanged`.
   */
  screens: {
    /** Now (`dualScreen` false without a two-screen game). */
    status: () => invoke<ScreenStatus>('screens_status'),
    /** The next layout of `screens.cycle` (like L3 + R3). */
    nextLayout: () => invoke<ScreenStatus>('screens_next_layout'),
    /** Shows `layout`, in the cycle or not (`custom` only once one is saved). */
    setLayout: (layout: ScreenLayoutId) => invoke<ScreenStatus>('screens_set_layout', { layout }),
    /** «Scambia schermi»: a toggle (L3 + Y follows `screens.swap`). */
    swap: () => invoke<ScreenStatus>('screens_swap'),
    /** «Chiudi il coperchio»: closes or opens it (`lidUnsupported` where the core cannot). */
    toggleLid: () => invoke<ScreenStatus>('screens_toggle_lid'),
    /** The webview canvas: where each screen of the current frame goes in `area` (CSS px). */
    placements: (area: PointerArea) => invoke<ScreenPlacements>('screens_placements', { area }),
    /** The custom layout as `scope` resolves it (empty: none). */
    custom: (scope: SettingsScope) => invoke<CustomLayout>('screens_custom', { scope }),
    /** Saves it at a console / game scope, or previews it «in prova» at the session scope;
     * removing it is `settings.reset('screens.custom', scope)`. */
    setCustom: (scope: SettingsScope, layout: CustomLayout) =>
      invoke<void>('screens_set_custom', { scope, layout }),
    /** The editor's «Parti da»: where `layout` puts a `console` game's screens in a window of
     * `width` × `height`, composed by Rust (gap and ratio as `scope` resolves them). */
    presetCustom: (
      scope: SettingsScope,
      console: ConsoleId,
      layout: ScreenLayoutId,
      width: number,
      height: number,
    ) => invoke<CustomLayout>('screens_preset_custom', { scope, console, layout, width, height }),
    /** Where the touch editor starts a `console` game's screens in `area` (fractions of it),
     * composed by Rust: at the session scope over the open game, where it shows them now (the
     * layout cycled to, swapped: each keyed by its frame); otherwise with the settings of `scope`. */
    phoneStart: (scope: SettingsScope, console: ConsoleId, area: PointerArea) =>
      invoke<CustomScreen[]>('screens_phone_start', { scope, console, area }),
    /** The phone's own placement of the open game's screens (empty: withdrawn) and the edges kept
     * clear of the game it is fitted in (as `setVideoInset`), applied together. */
    setPhone: (screens: CustomScreen[], inset: VideoInset) =>
      invoke<ScreenStatus>('screens_set_phone', { screens, inset }),
    onChanged: (cb: (e: ScreenStatus) => void): Promise<UnlistenFn> =>
      listen<ScreenStatus>('emu://screens', e => cb(e.payload)),
  },
  /** Bench mode (`EMUDOME_BENCH`): the canvas reports its rounds with `benchFrames`. */
  benchActive: () => invoke<boolean>('bench_active'),
  benchFrames: (frames: BenchFrame[]) => invoke<void>('bench_frames', { frames }),
  /** The theme to show: `EMUDOME_THEME` if set, else `general.theme`, else the system's. */
  theme: (systemDark: boolean) => invoke<Theme>('theme', { systemDark }),
  settings: {
    schema: () => invoke<SettingsSchema>('settings_schema'),
    /** A choice's options found at run time, after the schema's (`moreAtRuntime`: the audio
     * outputs of `audio.out`); each id is its own text (a device's name). */
    runtimeOptions: (key: SettingKey) => invoke<string[]>('settings_runtime_options', { key }),
    page: (page: string, scope: SettingsScope) =>
      invoke<SettingRow[]>('settings_page', { page, scope }),
    /** The `limit` values changed most recently, at any level, newest first. */
    recent: (limit: number) => invoke<SettingRecent[]>('settings_recent', { limit }),
    /** The details' «Impostazioni»: the values stored for one game (a `game` scope), each with
     * what the game gets without it and from where. */
    gameOverrides: (scope: SettingsScope) =>
      invoke<GameOverride[]>('settings_game_overrides', { scope }),
    /** «Ripristina tutte»: every value stored for one game removed, in one write. */
    resetGame: (scope: Extract<SettingsScope, { level: 'game' }>) =>
      invoke<void>('settings_reset_game', { console: scope.console, game: scope.game }),
    /** Settings › «Ripristina tutte»: every value stored at `scope`'s level removed, in one write. */
    resetLevel: (scope: SettingsScope) => invoke<void>('settings_reset_level', { scope }),
    /** Settings › Preimpostazioni: what applying `preset` would change at «Tutti i giochi» (only the
     * values that really change), for its confirmation. */
    presetPlan: (preset: Preset) => invoke<PresetChange[]>('settings_preset_plan', { preset }),
    /** Applies `preset` at «Tutti i giochi», every change in one write (all or nothing); returns
     * what changed. */
    presetApply: (preset: Preset) => invoke<PresetChange[]>('settings_preset_apply', { preset }),
    /** The open game's scope (null without one). */
    gameScope: () => invoke<SettingsScope | null>('settings_game_scope'),
    set: (key: SettingKey, scope: SettingsScope, value: SettingValue) =>
      invoke<void>('settings_set', { key, scope, value }),
    reset: (key: SettingKey, scope: SettingsScope) =>
      invoke<void>('settings_reset', { key, scope }),
    /** «Scegli un’immagine…» of `video.surroundImg`: an image picker, the image copied into the
     * app's backgrounds and stored at `scope`. Resolves false if the picker was cancelled. */
    chooseBackground: (scope: SettingsScope) =>
      invoke<boolean>('settings_choose_background', { scope }),
    /** The file name a chosen background image was picked under (`video.surroundImg`'s value),
     * or null when it is not kept (an older choice): the row then says «Immagine scelta». */
    backgroundName: (name: string) => invoke<string | null>('settings_background_name', { name }),
    onChanged: (cb: (e: SettingsChanged) => void): Promise<UnlistenFn> =>
      listen<SettingsChanged>('settings://changed', e => cb(e.payload)),
    /** Settings that wait for the game to be opened again (`emu://core-restart`). */
    onCoreRestart: (cb: (e: CoreRestart) => void): Promise<UnlistenFn> =>
      listen<CoreRestart>('emu://core-restart', e => cb(e.payload)),
  },
  /** EmuDome's version (tauri.conf.json). */
  appVersion: () => getVersion(),
  library: {
    get: () => invoke<Library>('library_get'),
    /** Native folder picker; the folder joins `library.folders` and is scanned. null = cancelled.
     * `start`: a picked Android folder to choose again, where the picker opens (#141). */
    chooseFolder: (start?: string) =>
      invoke<string | null>('library_choose_folder', { start: start ?? null }),
    /** `keep`: «Scollega» with «Annulla» (#471): `restoreFolder` adds it back until
     * `releaseFolder` (its Snackbar gone); a picked Android folder keeps its permission until then. */
    removeFolder: (path: string, keep = false) =>
      invoke<void>('library_remove_folder', { path, keep }),
    /** «Annulla» of «Scollega»: the folder unlinked with `keep` comes back, then a scan. */
    restoreFolder: (path: string) => invoke<void>('library_restore_folder', { path }),
    /** The «Scollega» Snackbar of `path` is gone: no way back, its Android permission given back. */
    releaseFolder: (path: string) => invoke<void>('library_release_folder', { path }),
    /** «Apri»: a chosen folder in the system's file manager (the desktop only). */
    openFolder: (path: string) => invoke<void>('library_open_folder', { path }),
    /** «Scegli dei file»: the file dialog (Android: the document picker, several files); the
     * game files join the library one by one, then a scan. How many were picked; null =
     * cancelled. `filter`: the dialog's name for the file type. */
    addFiles: (filter: string) => invoke<number | null>('library_add_files', { filter }),
    /** Drag and drop: folders join `library.folders`, files are added one by one. Then a scan. */
    addPaths: (paths: string[]) => invoke<void>('library_add_paths', { paths }),
    /** Rescans every folder in the background; progress on `library://scan`. */
    scan: () => invoke<void>('library_scan'),
    /** Opens the game (like `openGame`) and counts its play time until it closes. `slot`: the
     * quick save to start from, loaded by the session as the start's load (`stateLoaded`
     * `resumed`); nothing is asked then. */
    open: (id: GameId, slot?: number) =>
      invoke<GameInfo>('library_open', { id, slot: slot ?? null }),
    /** L12: the generated cover, the ROM's icon, or the user cover the game already has. */
    setCover: (id: GameId, kind: CoverKind) => invoke<void>('library_set_cover', { id, kind }),
    /** L12 «Immagine tua»: the native image picker; the image is kept for «Adatta la copertina».
     * null = cancelled. */
    pickCoverImage: () => invoke<PickedImage | null>('library_pick_cover_image'),
    /** «Usa questa copertina»: the cover made from `source` showing `view` (720 × 900, in Rust). */
    setCoverImage: (id: GameId, source: CoverSource, view: CoverView) =>
      invoke<void>('library_set_cover_image', { id, source, view }),
    /** The game's screenshots, newest first (L12 «Da uno screenshot»). */
    screenshots: (id: GameId) => invoke<GameScreenshot[]>('library_screenshots', { id }),
    setFlags: (id: GameId, flags: { favourite?: boolean; hidden?: boolean }) =>
      invoke<void>('library_set_flags', { id, ...flags }),
    /** «Rinomina» (#192); blank goes back to the ROM's title. */
    setName: (id: GameId, name: string) => invoke<void>('library_set_name', { id, name }),
    /** «Mostra questa in libreria» (#102): the library shows `id` for its family; `pin` false
     * gives the family back to the version launched last. Arrives as `library://changed`
     * `families`. */
    pinVersion: (id: GameId, pin: boolean) => invoke<void>('library_pin_version', { id, pin }),
    /** «Separa dal gruppo» (`separated`) / «Ripristina il raggruppamento automatico» (#192): the
     * game is a game of its own, or follows the automatic grouping again. Arrives as
     * `library://changed`: its row (`separated`), then the families. */
    setSeparated: (id: GameId, separated: boolean) =>
      invoke<void>('library_set_separated', { id, separated }),
    onScan: (cb: (e: LibraryScanEvent) => void): Promise<UnlistenFn> =>
      listen<LibraryScanEvent>('library://scan', e => cb(e.payload)),
    /** What changed in the library: some games' rows (cover, flags, name, play time), or all of
     * it (a scan, a folder removed). */
    onChanged: (cb: (e: LibraryChanged) => void): Promise<UnlistenFn> =>
      listen<LibraryChanged>('library://changed', e => cb(e.payload)),
    /** Files or folders dragged over the window: `over` while hovering, `drop` with the paths, `leave`. */
    onDragDrop: (
      cb: (e: { type: 'over' } | { type: 'drop'; paths: string[] } | { type: 'leave' }) => void,
    ): Promise<UnlistenFn> =>
      getCurrentWebview().onDragDropEvent(e => {
        const p = e.payload
        if (p.type === 'drop') cb({ type: 'drop', paths: p.paths })
        else if (p.type === 'leave') cb({ type: 'leave' })
        else cb({ type: 'over' })
      }),
  },
  saves: {
    summary: (games: GameId[], slots: number) =>
      invoke<SavesSummary[]>('saves_summary', { games, slots }),
    game: (game: GameId, slots: number) => invoke<GameSaves>('saves_game', { game, slots }),
    /** The current in-game save becomes a backup first. */
    restore: (game: GameId, name: string) => invoke<void>('saves_restore', { game, name }),
    /** E04: puts the newest backup back. */
    restoreLatest: (game: GameId) => invoke<void>('saves_restore_latest', { game }),
    /** E04: shows the folder that holds the game's saves in the file manager (desktop only). */
    openFolder: (game: GameId) => invoke<void>('saves_open_folder', { game }),
    deleteQuick: (game: GameId, slot: number) => invoke<void>('saves_delete_quick', { game, slot }),
    /** Opens a save dialog; resolves false if it was cancelled. */
    export: (game: GameId, what: SaveExport) => invoke<boolean>('saves_export', { game, what }),
    /** Opens a file picker and recognises the file; null = cancelled. */
    importPick: () => invoke<ImportCandidate | null>('saves_import_pick'),
    /** `file` becomes the in-game save of `game`; the current one becomes a backup first. */
    import: (file: string, game: GameId) => invoke<void>('saves_import', { file, game }),
    /** Picks a folder and pairs its saves with the library `games` by their ROM's file name; null = cancelled. */
    importFolder: (what: FolderImport, games: GameId[]) =>
      invoke<FolderSaves | null>('saves_import_folder', { what, games }),
    /** Imports every pair, then gives the picked `folder`'s permission back; resolves how many were imported. */
    importMany: (folder: string, matches: SaveMatch[]) =>
      invoke<number>('saves_import_many', { folder, matches }),
    /** Where the one-time move of old save names stands (asked once at start). */
    migration: () => invoke<SavesMigration>('saves_migration_status'),
    /** The one-time move ended (`saves://migration`). */
    onMigration: (cb: (e: SavesMigration) => void): Promise<UnlistenFn> =>
      listen<SavesMigration>('saves://migration', e => cb(e.payload)),
    /** «Cartella dei salvataggi» (#511): where this device's saves are. */
    location: () => invoke<SavesLocation>('saves_location'),
    /** The folder dialog for the saves' new folder (the computer only); null = cancelled. */
    pickFolder: () => invoke<string | null>('saves_pick_folder'),
    /** Moves the saves to `to` (null: back to EmuDome's own folder): copied, every file checked,
     * then the old copies removed. Refused while a game is open or a Drive sync runs. */
    move: (to: string | null) => invoke<SavesMoved>('saves_move', { to }),
    /** The saves' folder is gone for good (or the file saying where it is unreadable): the saves
     * are looked for in `to` (null: EmuDome's own folder), nothing copied or removed. */
    relocate: (to: string | null) => invoke<SavesLocation>('saves_relocate', { to }),
    /** How far the move is (`saves://move-progress`). */
    onMoveProgress: (cb: (e: SavesMoveProgress) => void): Promise<UnlistenFn> =>
      listen<SavesMoveProgress>('saves://move-progress', e => cb(e.payload)),
  },
  cheats: {
    /** The game's cheats, and whether its console's emulator takes any (L08, #287). */
    get: (game: GameId) => invoke<GameCheats>('cheats_get', { game }),
    /** The lines of a code being typed that are not of `format` for the game's console. */
    check: (game: GameId, format: CheatFormat, code: string) =>
      invoke<CheatProblem[]>('cheats_check', { game, format, code }),
    /** `list` becomes the game's cheats (the open game gets them at once); resolves what was saved. */
    set: (game: GameId, list: Cheat[]) => invoke<Cheat[]>('cheats_set', { game, list }),
    /** Picks a RetroArch .cht file and adds its cheats; resolves the new list, null = cancelled. */
    import: (game: GameId) => invoke<Cheat[] | null>('cheats_import', { game }),
  },
  firstRun: {
    /** Whether to start with the first run (not done on this device, library not set up). */
    show: () => invoke<boolean>('first_run_show'),
    /** «Vai alla libreria»: never again on this device. */
    done: () => invoke<void>('first_run_done'),
  },
  onEvent: (cb: (e: EmuEvent) => void): Promise<UnlistenFn> =>
    listen<EmuEvent>('emu://session', e => cb(e.payload)),
  /** `system`: Android's own back button, not a controller (`hotkeys::MenuEvent`, #131). */
  onMenu: (cb: (system: boolean) => void): Promise<UnlistenFn> =>
    listen<{ system: boolean } | null>('emu://menu', e => cb(e.payload?.system === true)),
  /** `system`: Android's own back button, not a controller (`hotkeys::NavEvent`, #131).
   * `repeat`: the step again from a direction still held, not a press (`pad.repeat`). */
  onNav: (cb: (action: NavAction, system: boolean, repeat: boolean) => void): Promise<UnlistenFn> =>
    listen<{ action: NavAction; system?: boolean; repeat?: boolean }>('emu://nav', e =>
      cb(e.payload.action, e.payload.system === true, e.payload.repeat === true),
    ),
  onHotkey: (cb: (e: HotkeyEvent) => void): Promise<UnlistenFn> =>
    listen<HotkeyEvent>('emu://hotkey', e => cb(e.payload)),
  /** A screen effect could not be used (`effectNotLoaded`): the game shows without it. */
  onEffectError: (cb: (e: ErrorCode) => void): Promise<UnlistenFn> =>
    listen<ErrorCode>('emu://effect-error', e => cb(e.payload)),
  effects: {
    /** «Aggiungi un effetto da file»: picks a `.slangp` into `fx.fxfile`; null = cancelled. */
    chooseFile: () => invoke<string | null>('effects_choose_file'),
  },
  bios: {
    /** A `bios.*` row's picker: checks the file and keeps it; the row's new status, null = cancelled. */
    choose: (key: SettingKey) => invoke<BiosStatus | null>('bios_choose', { key }),
    /** What every `bios.*` row EmuDome handles shows. */
    status: () => invoke<BiosRow[]>('bios_status'),
  },
  /** A game opened without the system files a setting asked for, and fell back (`bios*Missing`). */
  onBiosFallback: (cb: (e: ErrorCode) => void): Promise<UnlistenFn> =>
    listen<ErrorCode>('emu://bios-fallback', e => cb(e.payload)),
  /** X03, the notification centre (per device, kept until read). */
  /** EmuDome updating itself (Trello #44, `updates.rs`). */
  updates: {
    status: () => invoke<UpdateStatus>('updates_status'),
    /** «Controlla ora» (`about.upd`): one check, whatever `general.updates` says. */
    check: () => invoke<UpdateStatus>('updates_check'),
    /** X06 «Più tardi». */
    later: () => invoke<UpdateStatus>('updates_later'),
    /** X06 «Aggiorna l’app»: refused while a game is open. */
    install: () => invoke<UpdateStatus>('updates_install'),
    /** The status changed (`updates://changed`). */
    onChanged: (cb: (s: UpdateStatus) => void): Promise<UnlistenFn> =>
      listen<UpdateStatus>('updates://changed', e => cb(e.payload)),
  },
  /** E13 (#29): the room left where the saves are written; null when the system does not say. */
  storage: {
    status: () => invoke<StorageStatus | null>('storage_status'),
    /** «Spazio»: the disk's room and what EmuDome's files weigh (no Drive check). */
    breakdown: () => invoke<StorageBreakdown>('storage_breakdown'),
    /** «Salvataggi rapidi › Scegli»: every game's quick saves. */
    quickSaves: () => invoke<StorageQuickGame[]>('storage_quick_saves'),
    /** Deletes the quick saves picked (never an in-game save); how many went. */
    deleteQuick: (picked: StorageQuickPick[]) => invoke<number>('storage_delete_quick', { picked }),
    /** Deletes screenshots of a game by name; how many went. */
    deleteScreenshots: (game: GameId, names: string[]) =>
      invoke<number>('storage_delete_screenshots', { game, names }),
    /** «File temporanei › Svuota»: the bytes freed. */
    clearTemp: () => invoke<number>('storage_clear_temp'),
    /** «Togli dal telefono»: a game file in EmuDome's own folder that Drive has; bytes freed. */
    removeGame: (id: GameId) => invoke<number>('storage_remove_game', { id }),
    /** «Apri la cartella»: the game's folder in the system's file manager (the desktop). */
    openFolder: (id: GameId) => invoke<void>('storage_open_folder', { id }),
  },
  /** Android's back at the shell's root (#29): the app to the background; false on the desktop. */
  leaveToBackground: () => invoke<boolean>('leave_to_background'),
  /** Android's system bars hidden / shown for a layout editor outside a game (#131); nothing on
   * the desktop. A game holds them hidden by itself. */
  setImmersive: (on: boolean) => invoke<void>('set_immersive', { on }),
  /** Android's system bars' icons for the ground under them: dark over a light one (`light`), light
   * over a dark one, whatever the system's dark mode (`lib/theme.ts` decides); nothing on the
   * desktop. */
  setLightBars: (light: boolean) => invoke<void>('set_light_bars', { light }),
  /** The «Informazioni» page's actions (`about.rs`). */
  about: {
    /** `about.lic`: EmuDome, the shipped cores and the other components, with their licences. */
    licences: () => invoke<Licence[]>('about_licences'),
    licenceText: (id: string, file: string) => invoke<string>('about_licence_text', { id, file }),
    /** `about.log`: the log through the save dialog; the file's name, or null when cancelled. */
    exportLog: () => invoke<string | null>('about_export_log'),
    /** `about.news` («Novità», #209): every version's notes, newest first. */
    news: () => invoke<ReleaseNotes[]>('news_list'),
  },
  notifications: {
    /** Every notification, newest first. */
    list: () => invoke<Notification[]>('notifications_list'),
    markRead: (id: number) => invoke<void>('notifications_mark_read', { id }),
    /** «Segna tutte come lette». */
    markAllRead: () => invoke<void>('notifications_mark_all_read'),
    /** Removes the ones given (a row's ×, a swipe on the phone). */
    remove: (ids: number[]) => invoke<void>('notifications_remove', { ids }),
    /** «Elimina le lette». */
    clearRead: () => invoke<void>('notifications_clear_read'),
    /** «Elimina tutte». */
    clearAll: () => invoke<void>('notifications_clear_all'),
    /** A notice as a system notification, EmuDome not in front (#386 part 2): its words, its
     * game's name and its button; Rust adds the game's cover and screenshot. */
    toast: (n: {
      id: number
      title: string
      text: string
      game: string | null
      action: string | null
      actionLabel: string | null
    }) => invoke<void>('notifications_toast', n),
    /** A notice's system notification was pressed (`notifications://pressed`): take it. */
    onPressed: (cb: () => void): Promise<UnlistenFn> =>
      listen<null>('notifications://pressed', () => cb()),
    /** The notice pressed and not taken yet, taken (once): also one pressed before the page
     * listened (a tap that started the app, #390). */
    takePressed: () => invoke<NoticePressed | null>('notifications_take_pressed'),
    /** The list changed (`notifications://changed`): the whole list, newest first. */
    onChanged: (cb: (list: Notification[]) => void): Promise<UnlistenFn> =>
      listen<Notification[]>('notifications://changed', e => cb(e.payload)),
  },
  /** Google Drive (#31): the account, the sync, the games on Drive, the game flow's questions. */
  cloud: {
    /** The whole status (the account and its space follow on `onStatus` when not known yet). */
    status: () => invoke<CloudStatus>('cloud_status'),
    /** Opens the system browser on Google's page; `done` / `failed` are shown back in the browser. */
    signIn: (done: string, failed: string) =>
      invoke<CloudStatus>('cloud_sign_in', { done, failed }),
    signOut: () => invoke<CloudStatus>('cloud_sign_out'),
    /** «Sincronizza ora»: settings, every game's saves (not the open game's), the library list. */
    syncNow: () => invoke<CloudStatus>('cloud_sync_now'),
    /** The games here and on Drive: one listing of Drive plus one download per device's list,
     * never one per game. Read through `cloudState.ts` (`ensureGames`), shared by every screen. */
    games: () => invoke<CloudGame[]>('cloud_games'),
    /** «Dispositivi»: the devices of the last `games` list, with when each wrote its library
     * list; no call to Drive. */
    devices: () => invoke<CloudDevice[]>('cloud_devices'),
    /** «Carica»: the game file goes to Drive (`cloudQuotaFull` when it does not fit). Each action
     * answers its row without reading Drive again (as it was when stopped by its X); null:
     * nothing of the game is left to list. */
    upload: (id: GameId) => invoke<CloudGame | null>('cloud_game_upload', { id }),
    /** «Scarica»: the game file comes here and joins the library (`library://changed`). */
    download: (id: GameId) => invoke<CloudGame | null>('cloud_game_download', { id }),
    /** «Rimuovi da Drive»: the game file goes to Drive's trash; saves and local files stay. */
    remove: (id: GameId) => invoke<CloudGame | null>('cloud_game_remove', { id }),
    /** G04: the two versions of a game's save; null when it has no conflict. */
    conflict: (id: GameId) => invoke<CloudGameConflict | null>('cloud_conflict', { id }),
    /** The details' Cloud row: a game's saves as this device knows them (no Drive call). */
    gameSaves: (id: GameId) => invoke<CloudSaves>('cloud_game_saves', { id }),
    /** The details' «Sincronizza ora» / «Invia ora»: one game's saves both ways. */
    gameSync: (id: GameId) => invoke<CloudStatus>('cloud_game_sync', { id }),
    /** G04's answer (`saveGameOpen` while the game is open). */
    resolve: (id: GameId, choice: CloudChoice) =>
      invoke<CloudStatus>('cloud_resolve', { id, choice }),
    /** G05, before opening a library game, and every few seconds while it waits (#195):
     * `elsewhere` (open on another device), `closing` (its saves going up there), `notUploaded`
     * (closed there, its saves not on Drive). */
    launchCheck: (id: GameId) => invoke<CloudInUse>('cloud_launch_check', { id }),
    /** G03's «Gioca senza aspettare»: false when no pull of that game is running. */
    skipPull: (id: GameId) => invoke<boolean>('cloud_skip_pull', { id }),
    /** «Gioca senza aspettare» on the wait for another device's push (#195): the game's next
     * pull is skipped, it opens with this device's saves. */
    skipNextPull: (id: GameId) => invoke<void>('cloud_skip_next_pull', { id }),
    /** «Riprova» on the bar of a push after exit that failed (#195): the game's saves go up
     * again, told on `onPush` (`saveGameOpen` while the game is open). */
    gamePush: (id: GameId) => invoke<CloudStatus>('cloud_game_push', { id }),
    /** The words of the system notifications of the saves going up (#195), handed in at start
     * and on a change of language: the backend shows them while the interface may not run. */
    noticeTexts: (texts: CloudNoticeTexts) => invoke<void>('cloud_notice_texts', { texts }),
    /** The X of a transfer: a sync (`null`) or a game file going up or down stops before its
     * next file or chunk; false when nothing of it runs. Its own command answers as usual. */
    cancel: (id: GameId | null) => invoke<boolean>('cloud_cancel', { id }),
    /** EmuDome's folders found on Drive (tagged anywhere, or an older version's «EmuDome»). */
    folders: () => invoke<CloudFolders>('cloud_folders'),
    /** «Usa questa cartella»: EmuDome's folder on this device from now on; the sync follows. */
    chooseFolder: (id: string) => invoke<CloudStatus>('cloud_folder_choose', { id }),
    /** «Crea la cartella»: a new folder in «My Drive» named `name` (trimmed, not empty). */
    createFolder: (name: string) => invoke<CloudStatus>('cloud_folder_create', { name }),
    /** The folder question put off: the oldest folder found, else «EmuDome». */
    skipFolder: () => invoke<CloudStatus>('cloud_folder_skip'),
    /** «Rinomina la cartella»: the folder's name on Drive (trimmed, not empty). */
    renameFolder: (name: string) => invoke<CloudStatus>('cloud_folder_rename', { name }),
    /** «Apri in Google Drive»: the folder in the system browser (`cloudLinkNotOpened`). */
    openFolder: () => invoke<void>('cloud_folder_open'),
    /** The status changed (`cloud://status`): the whole status. */
    onStatus: (cb: (s: CloudStatus) => void): Promise<UnlistenFn> =>
      listen<CloudStatus>('cloud://status', e => cb(e.payload)),
    /** A pull (G03), push (G14), sync or game file moving (`cloud://progress`). */
    onProgress: (cb: (p: CloudProgress) => void): Promise<UnlistenFn> =>
      listen<CloudProgress>('cloud://progress', e => cb(e.payload)),
    /** A game's save changed on both sides (`cloud://conflict`): G04. */
    onConflict: (cb: (c: CloudGameConflict) => void): Promise<UnlistenFn> =>
      listen<CloudGameConflict>('cloud://conflict', e => cb(e.payload)),
    /** A game opened while another device has it open (`cloud://in-use`), without G05 first. */
    onInUse: (cb: (e: CloudInUseEvent) => void): Promise<UnlistenFn> =>
      listen<CloudInUseEvent>('cloud://in-use', e => cb(e.payload)),
    /** The push after a game closed, or its «Riprova» (`cloud://push`), from start to end. */
    onPush: (cb: (e: CloudPushEvent) => void): Promise<UnlistenFn> =>
      listen<CloudPushEvent>('cloud://push', e => cb(e.payload)),
  },
  /** What is not working now (native video, surface, audio output, controllers, a stopped thread). */
  diagnostics: () => invoke<ErrorCode[]>('diagnostics'),
  /** The list of what is not working changed (`emu://health`): the whole list, empty when all is well. */
  onHealth: (cb: (issues: ErrorCode[]) => void): Promise<UnlistenFn> =>
    listen<ErrorCode[]>('emu://health', e => cb(e.payload)),
  onGamepadConnected: (cb: (e: PadInfo) => void): Promise<UnlistenFn> =>
    listen<PadInfo>('emu://gamepad-connected', e => cb(e.payload)),
  onGamepadDisconnected: (cb: (e: PadInfo) => void): Promise<UnlistenFn> =>
    listen<PadInfo>('emu://gamepad-disconnected', e => cb(e.payload)),
  /** A connected controller's battery charge changed. */
  onGamepadChanged: (cb: (e: PadInfo) => void): Promise<UnlistenFn> =>
    listen<PadInfo>('emu://gamepad-changed', e => cb(e.payload)),
  /** The right stick as the stylus (`pad.pointer` = `right_stick`, #286). */
  stickPointer: {
    /** The area the screens are composed in, so Rust can place the cursor; null when there is none
     * to measure (no game, or no touch screen shown). */
    area: (area: PointerArea | null) => invoke<void>('stick_pointer_area', { area }),
    /** The cursor to draw, or null to hide it. */
    onCursor: (cb: (cursor: StickCursor | null) => void): Promise<UnlistenFn> =>
      listen<StickCursor | null>('emu://stick-pointer', e => cb(e.payload)),
  },
  /** The input display over the game (#242). */
  inputDisplay: {
    /** While on, `onState` receives the buttons and sticks the core reads at every change, the
     * first state at once; off when the display is hidden. */
    watch: (on: boolean) => invoke<void>('input_display_watch', { on }),
    onState: (cb: (state: InputDisplayState) => void): Promise<UnlistenFn> =>
      listen<InputDisplayState>('emu://input-display', e => cb(e.payload)),
  },
  controls: {
    /** The connected controllers. */
    pads: () => invoke<PadInfo[]>('gamepad_list'),
    /** While on, `onPadState` receives every change (tester, capture). */
    watch: (on: boolean) => invoke<void>('gamepad_watch', { on }),
    /** While on, the controllers neither play nor navigate (a button is being captured). */
    capture: (on: boolean) => invoke<void>('gamepad_capture', { on }),
    /** The current quick save slot (L3 + ← →, F2 / F3 move it; F1 / F4 use it). */
    currentSlot: () => invoke<number>('current_slot'),
    /** «Rendi rapido»: `slot` becomes the open game's quick slot, recorded for that game; answers
     * the slot now current (clamped to 1–10, #149). */
    setSlot: (slot: number) => invoke<number>('set_slot', { slot }),
    /** Remap table and shortcuts of a family at a scope, defaults applied. */
    bindings: (family: PadFamily, scope: SettingsScope) =>
      invoke<ControlsBindings>('controls_bindings', { family, scope }),
    onPadState: (cb: (pads: PadState[]) => void): Promise<UnlistenFn> =>
      listen<{ pads: PadState[] }>('emu://gamepad-state', e => cb(e.payload.pads)),
    /** The guided setup of a controller the system does not know (#304; `padMappingUnsupported`
     * on Android, which needs none). The buttons are pressed on the controller itself: each press
     * comes as `onProgress`. */
    mapping: {
      /** The saved mappings, the controllers with none, and whether this system runs the setup. */
      list: () => invoke<MappingsOverview>('pad_mapping_list'),
      /** Starts the setup of the controller `id` (a `PadInfo` or an `UnmappedPad` id). */
      start: (id: number) => invoke<MappingProgress>('pad_mapping_start', { id }),
      /** Skips the target asked, or asks the previous one again. */
      step: (step: MappingStep) => invoke<MappingProgress>('pad_mapping_step', { step }),
      cancel: () => invoke<void>('pad_mapping_cancel'),
      /** Saves what was pressed and applies it: the controller plays from now on. */
      save: () => invoke<SavedMapping[]>('pad_mapping_save'),
      /** Forgets the saved mapping of a controller model (its GUID). */
      remove: (guid: string) => invoke<SavedMapping[]>('pad_mapping_delete', { guid }),
      /** Every press, skip and back of the setup, and its start. */
      onProgress: (cb: (p: MappingProgress) => void): Promise<UnlistenFn> =>
        listen<MappingProgress>('pads://mapping-progress', e => cb(e.payload)),
      /** The setup ended: saved, cancelled, or the controller was unplugged. */
      onEnded: (cb: (e: MappingEnded) => void): Promise<UnlistenFn> =>
        listen<MappingEnded>('pads://mapping-ended', e => cb(e.payload)),
      /** The controllers with no mapping changed (the unknown-controller banner): the whole list. */
      onUnmapped: (cb: (pads: UnmappedPad[]) => void): Promise<UnlistenFn> =>
        listen<UnmappedPad[]>('pads://mapping-unmapped', e => cb(e.payload)),
      /** The saved mappings changed (saved or deleted): the whole list. */
      onSaved: (cb: (saved: SavedMapping[]) => void): Promise<UnlistenFn> =>
        listen<SavedMapping[]>('pads://mapping-saved', e => cb(e.payload)),
    },
  },
}
