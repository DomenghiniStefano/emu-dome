//! What the interface knows about the controllers (Controls section, C01–C04), on every
//! platform: the connected pads, the live state for the tester and the capture field, and the
//! bindings resolved from the settings. The controller thread that fills it is `gamepad.rs`
//! (SDL3 on the desktop, Android's input events on Android: `emudome_platform::pads`).
//!
//! Commands (called through `app/src/emu.ts` only): `gamepad_list`, `gamepad_watch`,
//! `gamepad_capture`, `controls_bindings`, and the guided setup of a controller the system does
//! not know (#304): `pad_mapping_list`, `pad_mapping_start`, `pad_mapping_step`,
//! `pad_mapping_cancel`, `pad_mapping_save`, `pad_mapping_delete` (`emudome_core::pad_mapping`;
//! `padMappingUnsupported` where the backend has no raw inputs, i.e. Android).
//! Events: `emu://gamepad-connected` / `emu://gamepad-disconnected` (a [`PadInfo`]),
//! `emu://gamepad-changed` (a [`PadInfo`] whose battery changed),
//! `emu://gamepad-state` (a [`PadStates`], only while the interface watches),
//! `pads://mapping-progress` / `-ended` / `-unmapped` / `-saved` (the setup's).

use std::sync::atomic::{AtomicBool, AtomicU64, AtomicU8, Ordering};
use std::sync::mpsc;
use std::sync::Arc;
use std::time::Duration;

use emudome_core::bindings::{default_combo, Family, PadConfig, Pos};
use emudome_core::hotkeys::{self, Hotkey, Status};
use emudome_core::pad_mapping::{
    Mapper, MappingProgress, MappingStep, MappingsOverview, RawPads, SavedMapping,
};
use emudome_core::settings::{keys, Scope, Value};
use emudome_core::{Command, ErrorCode};
use emudome_platform::pads::PadSource;
use parking_lot::Mutex;
use serde::Serialize;
use tauri::{AppHandle, Manager, State};
use ts_rs::TS;

use crate::settings::SettingsState;

/// A connected controller. Payload of `emu://gamepad-connected|disconnected|changed`.
/// TypeScript: `PadInfo` (generated). `name` is `None` when the system knows none.
#[derive(Clone, Debug, Serialize, TS)]
#[ts(export_to = "app/")]
pub struct PadInfo {
    pub id: u32,
    pub name: Option<String>,
    pub family: Family,
    pub vendor: u16,
    pub product: u16,
    /// Battery charge left, 0..=100 (the system's estimate); `None` when the controller has no battery
    /// (wired) or does not say.
    pub battery: Option<u8>,
}

/// One pad's live state for the tester and the capture field. TypeScript: `PadState` (generated).
#[derive(Clone, Debug, PartialEq, Serialize, TS)]
#[ts(export_to = "app/")]
pub struct PadState {
    pub id: u32,
    /// Positions held: buttons, and the triggers past `pad.trig` (the stick is in `axes`).
    pub held: Vec<Pos>,
    /// Left x, left y, right x, right y (-32768..=32767, y positive downwards),
    /// left trigger, right trigger (0..=32767).
    pub axes: [i16; 6],
}

/// Payload of `emu://gamepad-state`.
#[derive(Clone, Debug, PartialEq, Serialize, TS)]
#[ts(export_to = "app/")]
pub struct PadStates {
    pub pads: Vec<PadState>,
}

/// Shared between the commands and the controller thread.
#[derive(Default)]
pub struct Pads {
    pub list: Mutex<Vec<PadInfo>>,
    /// The interface shows the tester: send `emu://gamepad-state`.
    pub watch: AtomicBool,
    /// The interface reads the buttons itself (a capture, the button test): the router acts on
    /// nothing (no game, no menu) but Guide / Home, sent as its way out.
    pub capture: AtomicBool,
    /// The open game's quick slot (Trello #110): L3 + R1 / L3 + L1 and F1 / F4 save to and load
    /// from it, L3 + d-pad left / right, F2 / F3 and «Rendi rapido» move it. Set from the game's
    /// `quick-slot.json` when it opens (`game.rs`); every move is recorded there by the session
    /// (`Command::SetQuickSlot`). 0 before any game: slot 1.
    slot: AtomicU8,
    /// The area the screens are composed in, as the interface last reported it
    /// (`stick_pointer_area`): where the right stick's cursor is placed.
    pub stick_area: Mutex<Option<emudome_core::screens::Area>>,
    /// Where the controller thread takes the guided setup's jobs from (`mapping`); `None` until it
    /// runs, and for good where the backend has no setup.
    jobs: Mutex<Option<mpsc::Sender<MappingJob>>>,
}

/// A call of the guided setup, run on the controller thread (SDL is used from the thread that
/// started it) with the setup's state and the pads.
pub type MappingJob = Box<dyn FnOnce(&mut Mapper, &mut dyn RawPads) + Send>;

/// How long a command waits for the controller thread (it polls every few milliseconds).
const JOB_WAIT: Duration = Duration::from_secs(5);

impl Pads {
    /// The controller thread's job queue: called by it once, as it starts.
    pub fn serve_jobs(&self) -> mpsc::Receiver<MappingJob> {
        let (tx, rx) = mpsc::channel();
        *self.jobs.lock() = Some(tx);
        rx
    }

    /// Runs `job` on the controller thread and waits for its answer. `padMappingUnsupported`
    /// where the backend has no setup; `controllersUnavailable` when the thread does not run (SDL
    /// did not start) or does not answer.
    fn mapping<T: Send + 'static>(
        &self,
        job: impl FnOnce(&mut Mapper, &mut dyn RawPads) -> Result<T, ErrorCode> + Send + 'static,
    ) -> Result<T, ErrorCode> {
        if !PadSource::MAPPING {
            return Err(ErrorCode::PadMappingUnsupported);
        }
        let (answer, reply) = mpsc::sync_channel(1);
        let queued: MappingJob = Box::new(move |mapper, pads| {
            // The command may have given up waiting: nobody to tell then.
            let _ = answer.send(job(mapper, pads));
        });
        let sent = self.jobs.lock().as_ref().map(|jobs| jobs.send(queued));
        if !matches!(sent, Some(Ok(()))) {
            return Err(ErrorCode::ControllersUnavailable);
        }
        reply
            .recv_timeout(JOB_WAIT)
            .map_err(|_| ErrorCode::ControllersUnavailable)?
    }
}

impl Pads {
    /// The current quick save slot (1 to `quick_slot::LAST`: the tenth too, #149).
    pub fn slot(&self) -> u8 {
        let slot = self.slot.load(Ordering::Relaxed);
        if (hotkeys::FIRST_SLOT..=emudome_core::quick_slot::LAST).contains(&slot) {
            slot
        } else {
            hotkeys::FIRST_SLOT
        }
    }

    /// Moves the current slot one step (`forward`: next), wrapping; answers the new slot.
    pub fn step_slot(&self, forward: bool) -> u8 {
        let slot = hotkeys::step_slot(self.slot(), forward);
        self.slot.store(slot, Ordering::Relaxed);
        slot
    }

    /// Makes `slot` (clamped to the quick slots) the current slot; answers it.
    pub fn set_slot(&self, slot: u8) -> u8 {
        let slot = emudome_core::quick_slot::clamp(slot);
        self.slot.store(slot, Ordering::Relaxed);
        slot
    }
}

pub type PadsState = Arc<Pads>;

/// Bumped at every settings change: the controller thread reloads its [`PadConfig`].
static CONFIG_GENERATION: AtomicU64 = AtomicU64::new(0);

pub fn settings_changed() {
    CONFIG_GENERATION.fetch_add(1, Ordering::Relaxed);
}

pub fn config_generation() -> u64 {
    CONFIG_GENERATION.load(Ordering::Relaxed)
}

/// The controller settings in force now: the open game's (with its changes «in prova»), or
/// «Tutti i giochi» without a game. `None` while the settings are not open yet.
pub fn current_config(app: &AppHandle) -> Option<PadConfig> {
    let state = app.try_state::<SettingsState>()?;
    // `resolve` needs `&mut` and `from_settings` takes an `Fn`: borrow the lock per call.
    let settings = std::cell::RefCell::new(state.0.lock());
    let scope = if settings.borrow().session_scope().is_some() {
        Scope::Session
    } else {
        Scope::Global
    };
    Some(PadConfig::from_settings(|key| {
        let resolved = settings.borrow_mut().resolve(key, &scope);
        match resolved {
            Ok(r) => r.value,
            Err(e) => {
                log::warn!("{key} unavailable: {e:?}");
                None
            }
        }
    }))
}

/// What this device can feed the motion sensors with (`pad.gyro`): the controllers' where the
/// backend reads them. `phone` waits for the phone's sensor source (Trello #274), so it is not
/// offered.
pub fn motion_offers() -> emudome_core::tilt::Offers {
    emudome_core::tilt::Offers {
        controller: emudome_platform::pads::PadSource::MOTION,
        phone: false,
    }
}

/// The connected controllers, in connection order.
#[tauri::command]
pub fn gamepad_list(pads: State<'_, PadsState>) -> Vec<PadInfo> {
    pads.list.lock().clone()
}

/// While on, `emu://gamepad-state` carries every change of the controllers (tester, capture).
#[tauri::command]
pub fn gamepad_watch(pads: State<'_, PadsState>, on: bool) {
    pads.watch.store(on, Ordering::Relaxed);
}

/// The current quick save slot (the quick menu opens on it, F1 / F4 use it).
#[tauri::command]
pub fn current_slot(pads: State<'_, PadsState>) -> u8 {
    pads.slot()
}

/// The phone quick menu's «Rendi rapido»: `slot` (clamped to the quick slots) becomes the open
/// game's quick slot, the one the shortcuts move, and is recorded for that game. Answers the
/// slot now current; `noGame` without a game.
#[tauri::command]
pub fn set_slot(
    state: State<'_, crate::AppState>,
    pads: State<'_, PadsState>,
    slot: u8,
) -> Result<u8, ErrorCode> {
    let slot = emudome_core::quick_slot::clamp(slot);
    state.games.send(Command::SetQuickSlot(slot))?;
    Ok(pads.set_slot(slot))
}

/// While on, the controllers neither play nor navigate: the interface reads their buttons itself
/// (a button's capture, the button test). Guide / Home alone comes back, as `emu://nav` `home`,
/// the way out. A button held when it ends does nothing until released.
#[tauri::command]
pub fn gamepad_capture(pads: State<'_, PadsState>, on: bool) {
    pads.capture.store(on, Ordering::Relaxed);
}

/// One game button in the remap table. TypeScript: `RemapRow` (generated).
#[derive(Debug, Serialize, TS)]
#[ts(export_to = "app/")]
pub struct RemapRow {
    #[ts(as = "emudome_core::input::Button")]
    button: &'static str,
    /// A position id (controllers) or a key code (keyboard); `None` = nothing.
    source: Option<String>,
    default: Option<String>,
    changed: bool,
}

/// One shortcut, in [`Hotkey::ALL`] order. TypeScript: `ComboRow` (generated).
#[derive(Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "app/")]
pub struct ComboRow {
    #[ts(as = "emudome_core::hotkeys::Hotkey")]
    hotkey: &'static str,
    /// Position pressed with the shortcut button; `None` = no shortcut.
    pos: Option<Pos>,
    default: Option<Pos>,
    /// Whether it works yet; reserved rows are listed and do nothing.
    status: Status,
    /// Listed among «Scorciatoie da ricordare» (C01).
    to_remember: bool,
}

/// TypeScript: `ControlsBindings` (generated).
#[derive(Debug, Serialize, TS)]
#[ts(export_to = "app/")]
pub struct ControlsBindings {
    remap: Vec<RemapRow>,
    combos: Vec<ComboRow>,
    /// The shortcut button (`pad.mod`).
    modifier: Pos,
}

/// The bindings of a controller family (or the keyboard) seen from a settings scope:
/// resolved with the defaults, so the interface never repeats the default tables.
#[tauri::command]
pub fn controls_bindings(
    state: State<'_, SettingsState>,
    family: Family,
    scope: Scope,
) -> Result<ControlsBindings, ErrorCode> {
    let mut settings = state.0.lock();
    let mut values = Vec::new();
    for key in keys::PAD_KEYS {
        values.push((key, settings.resolve(key, &scope)?.value));
    }
    let get = |key: &str| -> Option<Value> {
        values
            .iter()
            .find(|(k, _)| *k == key)
            .and_then(|(_, v)| v.clone())
    };
    let config = PadConfig::from_settings(get);
    let defaults = PadConfig {
        remap: Vec::new(),
        ..config.clone()
    }
    .remap_table(family);
    let remap = config
        .remap_table(family)
        .into_iter()
        .zip(defaults)
        .map(|((button, source, changed), (_, default, _))| RemapRow {
            button: button.id(),
            source,
            default,
            changed,
        })
        .collect();
    let combos = config
        .combo_table()
        .into_iter()
        .map(|(hotkey, pos): (Hotkey, Option<Pos>)| ComboRow {
            hotkey: hotkey.id(),
            pos,
            default: default_combo(hotkey),
            status: hotkey.status(),
            to_remember: hotkey.to_remember(),
        })
        .collect();
    Ok(ControlsBindings {
        remap,
        combos,
        modifier: config.modifier,
    })
}

/// The saved controller mappings, the pads with none, and whether this system runs the guided
/// setup (not Android: the system's key codes carry the layout). `padMappingsReadFailed` when the
/// saved file is there but unreadable.
#[tauri::command]
pub async fn pad_mapping_list(app: AppHandle) -> Result<MappingsOverview, ErrorCode> {
    crate::blocking(app, |app| {
        if !PadSource::MAPPING {
            return Ok(MappingsOverview {
                supported: false,
                saved: Vec::new(),
                unmapped: Vec::new(),
            });
        }
        let pads = app.state::<PadsState>();
        pads.mapping(|mapper, _| mapper.overview(true))
    })
    .await?
}

/// Starts the setup of the controller `id` (one of the connected pads, mapped or not): the buttons
/// are pressed on the controller and arrive as `pads://mapping-progress`; nothing plays or
/// navigates meanwhile. Ends the setup that was running. `padMappingNoDevice` when `id` is gone.
#[tauri::command]
pub async fn pad_mapping_start(app: AppHandle, id: u32) -> Result<MappingProgress, ErrorCode> {
    crate::blocking(app, move |app| {
        let pads = app.state::<PadsState>();
        pads.mapping(move |mapper, raw| mapper.start(raw, id))
    })
    .await?
}

/// Skips the target asked, or asks the previous one again. `padMappingNotRunning` without a setup.
#[tauri::command]
pub async fn pad_mapping_step(
    app: AppHandle,
    step: MappingStep,
) -> Result<MappingProgress, ErrorCode> {
    crate::blocking(app, move |app| {
        let pads = app.state::<PadsState>();
        pads.mapping(move |mapper, _| mapper.step(step))
    })
    .await?
}

/// Stops the setup; nothing is saved. Fine with no setup running.
#[tauri::command]
pub async fn pad_mapping_cancel(app: AppHandle) -> Result<(), ErrorCode> {
    crate::blocking(app, |app| {
        let pads = app.state::<PadsState>();
        pads.mapping(|mapper, raw| {
            mapper.cancel(raw);
            Ok(())
        })
    })
    .await?
}

/// Saves what was pressed for the controller's model (per device, never synced) and gives it to
/// the system: the controller plays from now on, and at every start. The saved mappings after it.
/// `padMappingNothingCaptured`, `padMappingRefused`, `padMappingsReadFailed`,
/// `padMappingsWriteFailed`; the setup is left running after any of them.
#[tauri::command]
pub async fn pad_mapping_save(app: AppHandle) -> Result<Vec<SavedMapping>, ErrorCode> {
    crate::blocking(app, |app| {
        let pads = app.state::<PadsState>();
        pads.mapping(|mapper, raw| mapper.save(raw))
    })
    .await?
}

/// Forgets the saved mapping of the model `guid`: a controller that had only that one is unmapped
/// again. The saved mappings after it.
#[tauri::command]
pub async fn pad_mapping_delete(
    app: AppHandle,
    guid: String,
) -> Result<Vec<SavedMapping>, ErrorCode> {
    crate::blocking(app, move |app| {
        let pads = app.state::<PadsState>();
        pads.mapping(move |mapper, raw| mapper.delete(raw, &guid))
    })
    .await?
}
