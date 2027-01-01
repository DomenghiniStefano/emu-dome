//! Tauri side of the settings engine (`emudome_core::settings`): where the files live, the
//! commands the interface calls (through `app/src/emu.ts` only) and the `settings://changed`
//! event, `{ key, level }`, sent after every change so any screen showing the value refreshes.

use emudome_core::settings::presets::{Preset, PresetChange};
use emudome_core::settings::{
    keys, ConsoleId, Device, GameKey, GameOverride, Level, PageValue, RecentChange, SchemaDto,
    Scope, Settings, Value,
};
use emudome_core::speed_audio::FastAudio;
use emudome_core::ErrorCode;
use parking_lot::Mutex;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};
use ts_rs::TS;

/// The engine, behind a lock: every command is short (in memory, or one small file write).
pub struct SettingsState(pub Mutex<Settings>);

/// Payload of `settings://changed`. TypeScript: `SettingsChanged` (generated).
#[derive(Clone, Serialize, TS)]
#[ts(export_to = "app/", rename = "SettingsChanged")]
pub(crate) struct Changed<'a> {
    #[ts(as = "emudome_core::contract::SettingKey")]
    key: &'a str,
    level: Level,
}

fn device() -> Device {
    if emudome_platform::PHONE {
        Device::Phone
    } else {
        Device::Desktop
    }
}

/// Opens the settings: the synced files in `<app data>/settings`, the per-device file in
/// `<app local data>/local-settings/device.json` (a different folder even where the two data
/// dirs are the same, so syncing `settings/` never carries it).
pub fn open(app: &tauri::App) -> tauri::Result<SettingsState> {
    let synced = crate::dirs::data(app)?.join("settings");
    let device_file = crate::dirs::local(app)?
        .join("local-settings")
        .join("device.json");
    log::info!(
        "settings in {} (this device: {})",
        synced.display(),
        device_file.display()
    );
    Ok(SettingsState(Mutex::new(Settings::open(
        synced,
        device_file,
        device(),
    ))))
}

pub(crate) fn emit_changed(app: &AppHandle, keys: &[&str], level: Level) {
    if !keys.is_empty() {
        crate::pads::settings_changed();
    }
    if keys.iter().any(|k| crate::effects::is_effect_key(k)) {
        crate::effects::apply(app);
    }
    crate::core_settings::settings_changed(app, keys);
    crate::bios::settings_changed(app, keys);
    crate::screens::settings_changed(app, keys);
    crate::window::settings_changed(app, keys);
    crate::updates::settings_changed(app, keys);
    if keys.iter().any(|k| crate::audio::is_output_key(k)) {
        crate::audio::settings_changed(app);
    }
    if keys.contains(&keys::AUDIO_VOLUME.as_str()) {
        crate::audio::volume_changed(app);
    }
    game_follows(app, keys);
    for key in keys {
        if let Err(e) = app.emit(crate::events::SETTINGS_CHANGED, Changed { key, level }) {
            log::warn!("settings://changed {key}: {e}");
        }
    }
}

/// The open game follows a change of its rewind length, its fast-forward audio and its automatic
/// save period at once (the quick menu sets the period for the game, #475); with no game open there
/// is nothing to tell, and nothing is resolved.
fn game_follows(app: &AppHandle, keys: &[&str]) {
    let rewind = keys.iter().any(|k| REWIND_KEYS.contains(k));
    let ff = keys.contains(&keys::AUDIO_FF.as_str());
    let autosave = keys.contains(&keys::SAVES_AUTOSAVE.as_str());
    if !(rewind || ff || autosave) {
        return;
    }
    let Some(scope) = game_scope(app) else {
        return;
    };
    if rewind {
        let seconds = rewind_seconds(app, &scope);
        crate::send_command(app, emudome_core::Command::SetRewindLength(seconds));
    }
    if ff {
        let policy = fast_audio(app, &scope);
        crate::send_command(app, emudome_core::Command::SetFastAudio(policy));
    }
    if autosave {
        let every = emudome_core::saves::autosave_every(
            &keys::Reader::new(resolver(app, &scope)).text(keys::SAVES_AUTOSAVE),
        );
        crate::send_command(app, emudome_core::Command::SetAutosave(every));
    }
}

/// The synced files may have changed behind the store (a Drive pull): the settings whose value
/// changed are told as any other change (`settings://changed`, and the parts that follow them).
pub(crate) fn outside_changed(app: &AppHandle) {
    let Some(state) = app.try_state::<SettingsState>() else {
        return;
    };
    let changes = state.0.lock().take_outside_changes();
    for (level, keys) in changes {
        log::info!("settings changed on disk ({level:?}): {keys:?}");
        emit_changed(app, &keys, level);
    }
}

/// A game opened: its session of changes «in prova» starts (the previous one is dropped).
pub fn begin_session(app: &AppHandle, console: ConsoleId, game: GameKey) {
    if let Some(state) = app.try_state::<SettingsState>() {
        let dropped = {
            let mut settings = state.0.lock();
            let dropped = settings.end_session();
            settings.begin_session(console, game);
            dropped
        };
        // The controllers, the screen effect and the volume now follow this game's settings.
        crate::pads::settings_changed();
        crate::effects::apply(app);
        crate::audio::volume_changed(app);
        emit_changed(app, &dropped, Level::Session);
    }
}

/// The game closed: unsaved changes are discarded.
pub fn end_session(app: &AppHandle) {
    if let Some(state) = app.try_state::<SettingsState>() {
        let dropped = state.0.lock().end_session();
        crate::pads::settings_changed();
        crate::effects::apply(app);
        crate::audio::volume_changed(app);
        emit_changed(app, &dropped, Level::Session);
    }
}

/// What the game flow reads from the settings for one game (step 4): `saves.autoq`,
/// `saves.autokeep`, `saves.autoexit`, `saves.resume`. Missing values fall back to the schema's
/// defaults.
pub struct GameFlow {
    pub autosave_every: Option<std::time::Duration>,
    /// How many automatic saves are kept in turn.
    pub autosave_keep: u8,
    pub autosave_on_exit: bool,
    /// `ask`, `always` or `ingame`.
    pub resume: String,
    /// `speed.rew` / `speed.rewlen`: the seconds of rewind to keep, `None` = off.
    pub rewind_seconds: Option<u32>,
    /// `audio.ff`: the audio in fast forward and slow motion.
    pub fast_audio: FastAudio,
    /// `speed.spstart`: the speed the game starts at.
    pub start_speed: emudome_core::Speed,
    /// The core options the settings ask for (`settings::core_values`).
    pub core_options: Vec<emudome_core::settings::core_values::MappedOption>,
    /// The user's name on the console (`consoles.dsname` for a DS game), `None`: the OS user.
    pub username: Option<String>,
    /// What the system files in place allow (`emudome_core::bios`).
    pub bios: emudome_core::bios::Plan,
    /// The sensors the core may turn on: `pad.gyro`'s source feeds them, `off` offers none.
    pub sensors: emudome_core::input::SensorSet,
}

const REWIND_KEYS: [&str; 2] = [
    keys::SPEED_REWIND.as_str(),
    keys::SPEED_REWIND_LENGTH.as_str(),
];

/// The open game's scope with its changes «in prova» (`Session`), or `Global` with no game open
/// (`Session` alone would be refused then).
pub(crate) fn open_game_scope(app: &AppHandle) -> Scope {
    game_scope(app).unwrap_or(Scope::Global)
}

/// The open game's scope (`Session`), or `None` with no game open.
fn game_scope(app: &AppHandle) -> Option<Scope> {
    app.try_state::<SettingsState>()
        .is_some_and(|state| state.0.lock().session_scope().is_some())
        .then_some(Scope::Session)
}

/// A setting's value as `scope` resolves it, `None` when it has none or cannot be read (logged):
/// what [`keys::Reader`] takes, which puts the catalogue's default in its place.
pub(crate) fn resolver<'a>(
    app: &'a AppHandle,
    scope: &'a Scope,
) -> impl Fn(&str) -> Option<Value> + Copy + 'a {
    move |key| {
        let state = app.try_state::<SettingsState>()?;
        let resolved = state.0.lock().resolve(key, scope);
        match resolved {
            Ok(r) => r.value,
            Err(e) => {
                log::warn!("{key} unavailable: {e:?}");
                None
            }
        }
    }
}

/// `audio.ff` seen from `scope`.
fn fast_audio(app: &AppHandle, scope: &Scope) -> FastAudio {
    let id = keys::Reader::new(resolver(app, scope)).text(keys::AUDIO_FF);
    FastAudio::from_option(&id).unwrap_or_default()
}

/// `speed.rew` and `speed.rewlen` seen from `scope` (the open game's session, or the game
/// being opened); `None` = rewind off.
fn rewind_seconds(app: &AppHandle, scope: &Scope) -> Option<u32> {
    emudome_core::rewind::seconds_from_settings(resolver(app, scope))
}

/// What the game flow reads for a game of `console` run by `core`.
pub fn game_flow(
    app: &AppHandle,
    core: emudome_core::core_profile::CoreId,
    console: ConsoleId,
    game: &GameKey,
) -> GameFlow {
    let scope = Scope::Game {
        console,
        game: game.clone(),
    };
    let read = resolver(app, &scope);
    let settings = keys::Reader::new(&read);
    GameFlow {
        autosave_every: emudome_core::saves::autosave_every(&settings.text(keys::SAVES_AUTOSAVE)),
        autosave_keep: u8::try_from(settings.int(keys::SAVES_AUTOSAVE_KEEP))
            .unwrap_or(emudome_core::AUTO_KEEP_MAX)
            .clamp(1, emudome_core::AUTO_KEEP_MAX),
        autosave_on_exit: settings.bool(keys::SAVES_AUTOSAVE_ON_EXIT),
        resume: settings.text(keys::SAVES_RESUME),
        rewind_seconds: rewind_seconds(app, &scope),
        username: match console {
            ConsoleId::Nds => emudome_core::nds::username(read),
            ConsoleId::Gb | ConsoleId::Gbc | ConsoleId::Gba | ConsoleId::N3ds => None,
        },
        fast_audio: fast_audio(app, &scope),
        start_speed: emudome_core::bindings::speed_setting(&settings, keys::SPEED_START),
        bios: crate::bios::plan(app, core, console, &read),
        sensors: emudome_core::tilt::sensors_for(emudome_core::tilt::choose_source(
            &settings.text(keys::PAD_GYRO),
            crate::pads::motion_offers(),
        )),
        core_options: emudome_core::settings::core_values::mapped(core, console, read),
    }
}

/// The value of `general.theme` for every game (`system`, `dark`, `black`, `light`).
pub fn theme_setting(state: &SettingsState) -> String {
    let read = |key: &str| match state.0.lock().resolve(key, &Scope::Global) {
        Ok(resolved) => resolved.value,
        Err(e) => {
            log::warn!("{key} unavailable: {e:?}");
            None
        }
    };
    keys::Reader::new(read).text(keys::GENERAL_THEME)
}

/// The whole schema for this device: the interface builds every settings page from it.
#[tauri::command]
pub fn settings_schema(state: State<'_, SettingsState>) -> SchemaDto {
    state.0.lock().schema()
}

/// The options a choice adds at run time after the catalogue's (`more_at_runtime`): the output
/// devices of `audio.out`. Any other key has none. A list the system cannot give is logged and
/// empty: the row still offers «system» and shows the device chosen before.
#[tauri::command]
pub async fn settings_runtime_options(
    app: AppHandle,
    key: String,
) -> Result<Vec<String>, ErrorCode> {
    if key != keys::AUDIO_OUT.as_str() {
        return Ok(Vec::new());
    }
    let names = crate::blocking(app, |_| crate::audio::output_names()).await?;
    Ok(names.unwrap_or_else(|e| {
        log::warn!("audio outputs not listed: {e:#}");
        Vec::new()
    }))
}

/// The rows of a page seen from a scope: value, level it comes from, changed from the default.
#[tauri::command]
pub fn settings_page(
    state: State<'_, SettingsState>,
    page: String,
    scope: Scope,
) -> Result<Vec<PageValue>, ErrorCode> {
    state.0.lock().page(&page, &scope)
}

/// The `limit` values changed most recently, at any level, newest first («Modificate di
/// recente», T01).
#[tauri::command]
pub fn settings_recent(state: State<'_, SettingsState>, limit: usize) -> Vec<RecentChange> {
    state.0.lock().recent(limit)
}

/// The scope of the open game (`null` without one), for «Solo questo gioco».
#[tauri::command]
pub fn settings_game_scope(state: State<'_, SettingsState>) -> Option<Scope> {
    state.0.lock().session_scope()
}

/// Game details › «Impostazioni»: the values stored for one game, each with what the game would
/// get without it and from where. Any other scope has none.
#[tauri::command]
pub fn settings_game_overrides(state: State<'_, SettingsState>, scope: Scope) -> Vec<GameOverride> {
    match scope {
        Scope::Game { console, game } => state.0.lock().game_overrides(console, &game),
        Scope::Global | Scope::Console { .. } | Scope::Session => Vec::new(),
    }
}

/// Game details › «Ripristina tutte»: every value stored for one game removed in one write
/// (`settings://changed` for its keys, at the Game level).
#[tauri::command]
pub fn settings_reset_game(
    app: AppHandle,
    state: State<'_, SettingsState>,
    console: ConsoleId,
    game: GameKey,
) -> Result<(), ErrorCode> {
    let keys = state.0.lock().reset_game(console, &game)?;
    emit_changed(&app, &keys, Level::Game);
    for key in &keys {
        crate::library::on_setting_changed(&app, key);
    }
    Ok(())
}

/// Settings › «Ripristina tutte»: every value stored at the scope's level removed in one write
/// (`settings://changed` for its keys, at that level).
#[tauri::command]
pub fn settings_reset_level(
    app: AppHandle,
    state: State<'_, SettingsState>,
    scope: Scope,
) -> Result<(), ErrorCode> {
    let level = match &scope {
        Scope::Global => Level::Global,
        Scope::Console { .. } => Level::Console,
        Scope::Game { .. } => Level::Game,
        Scope::Session => Level::Session,
    };
    let keys = state.0.lock().reset_level(&scope)?;
    emit_changed(&app, &keys, level);
    for key in &keys {
        crate::library::on_setting_changed(&app, key);
    }
    Ok(())
}

/// Stores a value at the scope's level (`{ level: 'session' }`: «in prova», in memory).
#[tauri::command]
pub fn settings_set(
    app: AppHandle,
    state: State<'_, SettingsState>,
    key: String,
    scope: Scope,
    value: Value,
) -> Result<(), ErrorCode> {
    let level = state.0.lock().set(&key, &scope, value)?;
    emit_changed(&app, &[&key], level);
    crate::library::on_setting_changed(&app, &key);
    Ok(())
}

/// Removes the value at the scope's level: the weaker level shows through.
#[tauri::command]
pub fn settings_reset(
    app: AppHandle,
    state: State<'_, SettingsState>,
    key: String,
    scope: Scope,
) -> Result<(), ErrorCode> {
    let level = state.0.lock().reset(&key, &scope)?;
    emit_changed(&app, &[&key], level);
    crate::library::on_setting_changed(&app, &key);
    Ok(())
}

/// Settings › Preimpostazioni: what applying `preset` would change at «Tutti i giochi»
/// (only the values that really change), for the confirmation.
#[tauri::command]
pub fn settings_preset_plan(
    state: State<'_, SettingsState>,
    preset: Preset,
) -> Result<Vec<PresetChange>, ErrorCode> {
    state.0.lock().preset_plan(preset)
}

/// Applies `preset` at «Tutti i giochi»: every change in one write (all or nothing), then the
/// usual `settings://changed` for each key, so an open game follows like after any Global write
/// (the restart options are listed in `emu://core-restart`). Returns what changed.
#[tauri::command]
pub fn settings_preset_apply(
    app: AppHandle,
    state: State<'_, SettingsState>,
    preset: Preset,
) -> Result<Vec<PresetChange>, ErrorCode> {
    let (level, changes) = state.0.lock().preset_apply(preset)?;
    let keys: Vec<&str> = changes.iter().map(|c| c.key).collect();
    emit_changed(&app, &keys, level);
    for key in &keys {
        crate::library::on_setting_changed(&app, key);
    }
    Ok(changes)
}

// ---- «Immagine tua» (`video.surroundImg`): the user's own background around the game ----

/// The one setting that holds a background image.
const BACKGROUND_KEY: &str = keys::VIDEO_SURROUND_IMG.as_str();

/// Where the chosen images are copied: `<app data>/backgrounds`, so the setting (a file name
/// there) keeps working when the original file moves. The folder is not synced, so the setting is
/// per device (#126); a name whose file is not here is drawn as the built-in background instead.
fn backgrounds_dir(app: &AppHandle) -> Option<std::path::PathBuf> {
    crate::dirs::data(app)
        .inspect_err(|e| log::warn!("app data dir: {e}"))
        .ok()
        .map(|d| d.join("backgrounds"))
}

/// The name an image is stored under: its content's sha256, so choosing the same image twice
/// keeps one copy, on every Rust version.
/// Images stored before 2026-11-21 keep their old name (16 hex digits of `DefaultHasher`, which
/// changes between Rust versions): the setting still names them and they are still served.
fn background_name(bytes: &[u8], ext: &str) -> String {
    use sha2::{Digest, Sha256};
    let hex: String = Sha256::digest(bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    format!("{hex}.{ext}")
}

/// The longest a background's shown name may be, in characters.
const LABEL_CHARS: usize = 80;

/// The name a picked image is shown by: the last part of the picker's name (a path's file name,
/// never the folder), without control characters, `LABEL_CHARS` at most. `None` when nothing is
/// left. Only the name is shown, never a path or a content URI (CLAUDE.md, #173).
fn background_label(raw: &str) -> Option<String> {
    let last = raw.rsplit(['/', '\\']).next().unwrap_or_default();
    let clean: String = last
        .chars()
        .filter(|c| !c.is_control())
        .take(LABEL_CHARS)
        .collect();
    let clean = clean.trim();
    (!clean.is_empty()).then(|| clean.to_owned())
}

/// The file that keeps the name a background was picked under, beside its copy (`<name>.name`).
/// The thumbnail is `<name>.thumb.jpg`, the same way (`thumbnail_file`).
fn name_file(dir: &std::path::Path, name: &str) -> std::path::PathBuf {
    dir.join(format!("{name}.name"))
}

/// The thumbnail file of a background copy (`<name>.thumb.jpg`).
fn thumbnail_file(dir: &std::path::Path, name: &str) -> std::path::PathBuf {
    dir.join(format!("{name}.thumb.jpg"))
}

/// Writes a small file kept beside a background copy. Failing is logged and not an error: the
/// copy and the choice stand, and the interface only shows less (the name, the thumbnail).
fn write_beside(path: &std::path::Path, bytes: &[u8]) {
    if let Err(e) = emudome_core::write_atomic(path, bytes) {
        log::warn!("background file {} not written: {e}", path.display());
    }
}

/// The name a background was picked under, for the row («sfondo.png»). `None` when the image was
/// chosen before names were kept, or the name is missing: the row then says «Immagine scelta».
#[tauri::command]
pub async fn settings_background_name(
    app: AppHandle,
    name: String,
) -> Result<Option<String>, ErrorCode> {
    crate::blocking(app, move |app| {
        let dir = backgrounds_dir(app)?;
        let file = crate::dirs::file_in(&dir, &format!("{name}.name"))?;
        match std::fs::read_to_string(&file) {
            Ok(raw) => background_label(&raw),
            Err(e) => {
                if e.kind() != std::io::ErrorKind::NotFound {
                    log::warn!("background name {}: {e}", file.display());
                }
                None
            }
        }
    })
    .await
}

/// `emu://background-thumb/<name>`: the thumbnail of a background copy, or the copy itself when
/// it has none (chosen before thumbnails, or the thumbnail could not be made).
pub fn background_thumb_response(app: &AppHandle, name: &str) -> tauri::http::Response<Vec<u8>> {
    use tauri::http::{header, Response};
    let thumb = backgrounds_dir(app)
        .and_then(|dir| crate::dirs::file_in(&dir, &format!("{name}.thumb.jpg")))
        .and_then(|file| std::fs::read(file).ok());
    match thumb {
        Some(bytes) => Response::builder()
            .header(header::CONTENT_TYPE, "image/jpeg")
            .header(header::CACHE_CONTROL, "max-age=31536000, immutable")
            .body(bytes)
            .unwrap_or_else(crate::response_error),
        None => background_response(app, name),
    }
}

/// «Scegli un’immagine…»: opens the system's image picker (`library::pick_image`), copies the image into the backgrounds folder and
/// stores its name in `video.surroundImg` at `scope`. The picker's file name and a thumbnail are
/// kept beside the copy, best effort: without them the interface shows «Immagine scelta» and the
/// full image. `false` if the picker was cancelled.
#[tauri::command]
pub async fn settings_choose_background(app: AppHandle, scope: Scope) -> Result<bool, ErrorCode> {
    // Off the event loop's workers: the picker waits for the user.
    let picked = crate::blocking(app.clone(), crate::library::pick_image).await??;
    let Some((bytes, ext, shown)) = picked else {
        return Ok(false);
    };
    let name = background_name(&bytes, ext);
    let dir = backgrounds_dir(&app).ok_or_else(|| {
        log::warn!("background: no app data folder");
        ErrorCode::SettingsWriteFailed {
            cause: emudome_core::IoCause::NotFound,
        }
    })?;
    emudome_core::write_atomic(&dir.join(&name), &bytes).map_err(|e| {
        log::warn!("background {name} not written: {e}");
        ErrorCode::SettingsWriteFailed {
            cause: emudome_core::IoCause::of(&e),
        }
    })?;
    if let Some(label) = shown.as_deref().and_then(background_label) {
        write_beside(&name_file(&dir, &name), label.as_bytes());
    }
    match emudome_core::cover::thumbnail(&bytes) {
        Ok(jpeg) => write_beside(&thumbnail_file(&dir, &name), &jpeg),
        Err(e) => log::warn!("background {name}: no thumbnail: {e:?}"),
    }
    let state = app.state::<SettingsState>();
    let level = state
        .0
        .lock()
        .set(BACKGROUND_KEY, &scope, Value::Text(name))?;
    emit_changed(&app, &[BACKGROUND_KEY], level);
    Ok(true)
}

/// `emu://background/<name>`: an image of the backgrounds folder (only names it can hold).
pub fn background_response(app: &AppHandle, name: &str) -> tauri::http::Response<Vec<u8>> {
    use tauri::http::{header, Response, StatusCode};
    let found = backgrounds_dir(app)
        .and_then(|dir| crate::dirs::file_in(&dir, name))
        .and_then(|file| {
            // Not on this device (#126): the interface draws the built-in background instead.
            std::fs::read(&file)
                .inspect_err(|e| {
                    log::warn!(
                        "background {}: {e}; the built-in background is shown",
                        file.display()
                    );
                })
                .ok()
                .map(|bytes| (bytes, crate::library::image_type(&file)))
        });
    let builder = Response::builder();
    let response = match found {
        // The name is the content's hash: it never changes.
        Some((bytes, mime)) => builder
            .header(header::CONTENT_TYPE, mime)
            .header(header::CACHE_CONTROL, "max-age=31536000, immutable")
            .body(bytes),
        None => builder.status(StatusCode::NOT_FOUND).body(Vec::new()),
    };
    response.unwrap_or_else(crate::response_error)
}

#[cfg(test)]
mod tests {
    use super::{background_label, background_name, LABEL_CHARS};

    #[test]
    fn a_picked_image_is_shown_by_its_file_name_only() {
        assert_eq!(
            background_label("C:\\Users\\me\\Pictures\\sfondo.png").as_deref(),
            Some("sfondo.png")
        );
        assert_eq!(
            background_label("/storage/emulated/0/DCIM/foto.jpg").as_deref(),
            Some("foto.jpg")
        );
        // A content URI's name is its display name, never the URI.
        assert_eq!(
            background_label("content://media/external/images/12").as_deref(),
            Some("12")
        );
        assert_eq!(background_label("  ").as_deref(), None);
        assert_eq!(
            background_label("bell\u{7}.png").as_deref(),
            Some("bell.png")
        );
        let long = "a".repeat(200);
        assert_eq!(
            background_label(&long).map(|s| s.chars().count()),
            Some(LABEL_CHARS)
        );
    }

    use crate::dirs::file_name_ok;

    #[test]
    fn the_same_image_gets_the_same_name() {
        let a = background_name(b"abc", "png");
        assert_eq!(a, background_name(b"abc", "png"));
        assert_ne!(a, background_name(b"abd", "png"));
        assert!(file_name_ok(&a));
        // Stable across Rust versions and devices: sha256("abc").
        assert_eq!(
            a,
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad.png"
        );
    }

    #[test]
    fn a_background_stored_under_its_old_name_is_still_served() {
        // The 16-hex-digit names of `DefaultHasher` (before 2026-11-21) stay valid file names.
        assert!(file_name_ok("0123456789abcdef.png"));
    }
}
