//! The names of every event the shell sends to the interface, in one place. The listeners are in
//! `app/src/emu.ts`, the only file that names them there.
//!
//! Naming: `<domain>://<event>`, the event in kebab case saying what happened. `emu://` is the
//! emulator itself (the open game, its input, video, controllers and health); `library://`,
//! `settings://` and `saves://` are those features' own. (`emu://` is also the scheme of the
//! resources `protocol.rs` serves: frames, covers and thumbnails are fetched, never emitted.)

/// The open game's session events (`emudome_core::Event`). Was `emu://event` before #81.
pub const SESSION: &str = "emu://session";
/// Closing a game, the window or the app: `close_flow::Progress`.
pub const CLOSING: &str = "emu://closing";
/// A game reached the running app from outside («Open with», `adb shell am start`; Android's
/// `onNewIntent`): the payload is the game as `startup_game` gives it, a `content://` document or
/// a path (`startup::game_arrived`). The interface opens it as the startup game.
pub const OPEN_GAME: &str = "emu://open-game";
/// Open / close the quick menu (Guide, L3 + Start, Android's back in game: `hotkeys::MenuEvent`).
pub const MENU: &str = "emu://menu";
/// One focus step in the interface from a controller, or Android's back (`hotkeys::NavEvent`).
pub const NAV: &str = "emu://nav";
/// What a shortcut changed (`hotkeys::HotkeyEvent`).
pub const HOTKEY: &str = "emu://hotkey";
/// The open game's screens changed: layout, swap, lid (`emudome_core::screens::ScreenStatus`).
pub const SCREENS: &str = "emu://screens";
/// Settings waiting for the game to be opened again (`core_settings::CoreRestart`).
pub const CORE_RESTART: &str = "emu://core-restart";
/// A game opened without the system files a setting asked for (an `ErrorCode`).
pub const BIOS_FALLBACK: &str = "emu://bios-fallback";
/// A screen effect could not be used (an `ErrorCode`).
pub const EFFECT_ERROR: &str = "emu://effect-error";
/// What is not working (the whole list of `ErrorCode`s).
pub const HEALTH: &str = "emu://health";
/// A controller connected / disconnected / its battery changed (`pads::PadInfo`).
#[allow(dead_code, reason = "sent by gamepad.rs, desktop only (SDL3)")]
pub const GAMEPAD_CONNECTED: &str = "emu://gamepad-connected";
#[allow(dead_code, reason = "sent by gamepad.rs, desktop only (SDL3)")]
pub const GAMEPAD_DISCONNECTED: &str = "emu://gamepad-disconnected";
#[allow(dead_code, reason = "sent by gamepad.rs, desktop only (SDL3)")]
pub const GAMEPAD_CHANGED: &str = "emu://gamepad-changed";
/// The controllers' live state while the interface watches (`pads::PadStates`). Was
/// `emu://pad-state` before #81.
#[allow(dead_code, reason = "sent by gamepad.rs, desktop only (SDL3)")]
pub const GAMEPAD_STATE: &str = "emu://gamepad-state";
/// The guided setup of a controller moved (#304): a press, a skip, a back, its start
/// (`emudome_core::pad_mapping::MappingProgress`).
pub const PADS_MAPPING_PROGRESS: &str = "pads://mapping-progress";
/// The setup ended (`pad_mapping::MappingEnded`: saved, cancelled or the controller unplugged).
pub const PADS_MAPPING_ENDED: &str = "pads://mapping-ended";
/// The controllers with no mapping, the whole list, whenever it changes (`Vec<UnmappedPad>`).
pub const PADS_MAPPING_UNMAPPED: &str = "pads://mapping-unmapped";
/// The saved mappings, the whole list, after a save or a delete (`Vec<SavedMapping>`).
pub const PADS_MAPPING_SAVED: &str = "pads://mapping-saved";
/// The input of the open game while the interface shows the input display (#242): an
/// `emudome_core::input_display::InputDisplayState`, only when it changed.
pub const INPUT_DISPLAY: &str = "emu://input-display";
/// The right stick's cursor over the touch screen (`pad.pointer` = `right_stick`): a
/// `stick_pointer::StickCursor`, or `null` to hide it.
pub const STICK_POINTER: &str = "emu://stick-pointer";
/// A setting changed (`settings::Changed`).
pub const SETTINGS_CHANGED: &str = "settings://changed";
/// What changed in the library (`library::LibraryChanged`).
pub const LIBRARY_CHANGED: &str = "library://changed";
/// A library scan's progress (`library::ScanEvent`).
pub const LIBRARY_SCAN: &str = "library://scan";
/// The one-time move of old save names ended (`migration::Status`).
pub const SAVES_MIGRATION: &str = "saves://migration";
/// How far the move of the saves to another folder is (`saves_folder::MoveProgress`).
pub const SAVES_MOVE_PROGRESS: &str = "saves://move-progress";
/// The notifications changed (X03): the whole list, newest first (`notifications::Notification`).
pub const NOTIFICATIONS_CHANGED: &str = "notifications://changed";
/// A notice's system notification was pressed (#386 part 2): no payload, the interface takes the
/// press (`notifications_take_pressed`).
pub const NOTIFICATIONS_PRESSED: &str = "notifications://pressed";
/// Where EmuDome's own update stands (`emudome_core::updates::UpdateStatus`), after every change.
pub const UPDATES_CHANGED: &str = "updates://changed";
/// The Cloud status changed: the whole `CloudStatus` (`cloud.rs`).
pub const CLOUD_STATUS: &str = "cloud://status";
/// A pull before launch (G03), a push after exit (G14), a sync or a game file moving
/// (`CloudProgress`).
pub const CLOUD_PROGRESS: &str = "cloud://progress";
/// A game's save changed on both sides (G04): its `CloudGameConflict`.
pub const CLOUD_CONFLICT: &str = "cloud://conflict";
/// A game opened while another device has it open (G05): `CloudInUseEvent`.
pub const CLOUD_IN_USE: &str = "cloud://in-use";
/// The push after a game closed, or its «Riprova», from its start to its end (#195):
/// `CloudPushEvent`.
pub const CLOUD_PUSH: &str = "cloud://push";
