//! EmuDome's Tauri shell: the wiring.
//!
//! One native window: wgpu draws the game straight onto the window,
//! the Vite interface sits on top in a transparent webview ("ui").
//! The interface never touches the core: it calls the commands (`commands.rs`, `game.rs` and one
//! module per feature), which reach the open game through its `GameSession`
//! (`game_session.rs`). The `emu://` scheme is `protocol.rs`.
//!
//! Errors reach the interface as [`ErrorCode`] (`{ code, params }`), never as sentences.

mod about;
mod audio;
mod background_pause;
// Bench mode only in builds with the `bench` feature (off by default, never packaged).
#[cfg(feature = "bench")]
mod bench;
#[cfg(not(feature = "bench"))]
#[path = "bench_off.rs"]
mod bench;
mod bios;
mod cheats;
mod closing;
mod cloud;
mod commands;
#[cfg(test)]
mod contract;
mod core_settings;
mod cors;
mod data_move;
mod dirs;
mod effects;
mod events;
mod export;
mod first_run;
mod game;
mod game_session;
mod gamepad;
mod gpu_interop;
mod health;
mod hotkeys;
mod hw_render;
mod input_display;
mod library;
mod migration;
mod news;
mod notifications;
mod pads;
mod play_clock;
mod protocol;
mod push_notices;
mod saves;
mod saves_folder;
mod screens;
mod settings;
mod startup;
mod stick_pointer;
mod storage;
mod theme;
mod touch;
mod tuning;
mod updates;
mod video;
mod window;

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Instant, SystemTime};

use emudome_core::input::Source;
use emudome_core::settings::Scope;
use emudome_core::{Command, ErrorCode, Event, Shared};
use parking_lot::Mutex;
use serde::Serialize;
use tauri::webview::Color;
use tauri::{Emitter, Manager, WindowEvent};
use ts_rs::TS;

pub(crate) use crate::commands::{now_ms, unix_ms};
pub(crate) use crate::game::{open_library_game, GameInfo};
use crate::game_session::{GameSession, Hooks};
/// The app's GPU and a Vulkan session's video with no window, for the headless examples
/// (`examples/headless_gpu.rs`).
pub use crate::hw_render::headless_setup;
pub(crate) use crate::protocol::response_error;
use crate::tuning::{startup_video, Tuning};

/// The active session, read by renderer, audio and controllers: an `ArcSwapOption`, so the audio
/// callback and the controller thread read it without a lock (Trello #79).
pub type CurrentShared = Arc<arc_swap::ArcSwapOption<Shared>>;

/// Where the game is drawn: native surface under the webview, or canvas in the webview.
#[derive(Clone, Copy, PartialEq, Eq, Serialize, serde::Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export_to = "app/")]
pub(crate) enum VideoMode {
    Native,
    Webview,
}

impl VideoMode {
    /// WebView2 background (`DefaultBackgroundColor`): transparent only when the native game is underneath.
    /// In webview mode the page must never let alpha through to the window.
    fn webview_background(self) -> Color {
        match self {
            VideoMode::Native => Color(0, 0, 0, 0),
            // The design system's `bg`, #0e0f13.
            VideoMode::Webview => Color(0x0e, 0x0f, 0x13, 0xff),
        }
    }
}

struct AppState {
    /// The open game and everything that lives as long as it does.
    games: GameSession,
    /// `None` where the native renderer cannot sit under the webview (Linux) or is off.
    renderer: Option<video::Renderer>,
    /// The GPU for the whole run, the renderer's and the 3DS games' (`hw_render.rs`).
    gpu: Arc<video::GpuService>,
    /// Why the native renderer could not start, when it was wanted.
    #[cfg_attr(
        not(feature = "bench"),
        expect(dead_code, reason = "read by the bench mode only (feature `bench`)")
    )]
    native_error: Option<String>,
    video_mode: Mutex<VideoMode>,
    /// Whether the quick menu is open, set by the interface: while it is, the controllers
    /// navigate the menu instead of playing (see `gamepad.rs`).
    menu_open: Arc<AtomicBool>,
    /// Whether the game is paused because EmuDome went to the background (`general.bgpause`).
    background: Mutex<background_pause::BackgroundPause>,
    /// The shortcuts of the controllers and of the keyboard, carried out the same way.
    hotkeys: Arc<hotkeys::HotkeyRunner>,
    data_dir: PathBuf,
    /// This device's saves' folder (`saves.savedir`): `<app data>/saves`, or the folder the user
    /// moved them to, as the start found it (`saves_folder.rs`). Changed only by a move or a
    /// relocation, while no game is open.
    saves: Mutex<emudome_core::saves_move::Located>,
    /// A move of the saves is under way: no second one, no game opening, no save written, no
    /// sync of them meanwhile ([`AppState::saves_ready`]).
    saves_moving: AtomicBool,
    resource_dir: Option<PathBuf>,
    /// The close flow (Trello #86): the window's X, quitting, closing or switching the game
    /// wait for the exit writes off the event loop, with progress on `emu://closing`.
    closer: closing::Closer,
    /// Held while a game opens: opens run off the event loop (they may wait for a close), one
    /// at a time.
    opening: Mutex<()>,
    /// The audio output (its settings follow `audio.out` / `audio.lat`).
    audio: audio::AudioOutput,
    /// Bench mode (`EMUDOME_BENCH`), off otherwise.
    bench: Option<Arc<bench::Bench>>,
}

impl AppState {
    /// Where the saves are (even when they cannot be used now): for what only names the folder,
    /// or reads it at start (the migration). What reads or writes a save asks
    /// [`AppState::saves_ready`].
    fn save_dir(&self) -> PathBuf {
        self.saves.lock().root.clone()
    }

    /// The saves' folder if the saves can be read and written now: not while they move
    /// (`savesMoveRunning`), nor while the location file is unreadable or the folder chosen is
    /// not there (looked at now: a disk plugged in again makes it ready). A custom folder is never
    /// made here: only EmuDome's own is made by the writers that need it.
    fn saves_ready(&self) -> Result<PathBuf, ErrorCode> {
        if self.saves_moving.load(Ordering::SeqCst) {
            return Err(ErrorCode::SavesMoveRunning);
        }
        self.saves.lock().ready()
    }

    /// The saves are in another folder now (`saves_folder.rs`).
    fn set_saves(&self, located: emudome_core::saves_move::Located) {
        *self.saves.lock() = located;
    }

    /// Lets go of every key (menu opened, focus lost): the open game's keyboard buttons, and the
    /// keyboard's fast forward and held rewind.
    fn release_keyboard(&self) {
        if let Some(shared) = self.games.current().load().as_ref() {
            shared.input.release(Source::Keyboard);
        }
        self.hotkeys.release_keys();
    }

    /// Hands the game to the native renderer only when it is the active mode.
    fn native_source(&self, shared: Option<Arc<Shared>>) {
        if let Some(r) = &self.renderer {
            let native = *self.video_mode.lock() == VideoMode::Native;
            r.set_source(if native { shared } else { None });
        }
    }
}

/// What lives as long as a game is open, in the order it starts (it stops in reverse): the
/// native renderer's source, the settings session («in prova»), the core options that follow
/// the settings, the screens' layout and lid (after the session it reads), the window's size
/// (`video.winsize`), Android's system bars hidden, the library's play time, the Drive marker's
/// heartbeat.
fn game_hooks(app: &tauri::AppHandle) -> Vec<Hooks> {
    let (a, b) = (app.clone(), app.clone());
    let renderer = Hooks::new(
        move |g| {
            if let Some(state) = a.try_state::<AppState>() {
                state.native_source(Some(g.shared.clone()));
            }
        },
        move || {
            if let Some(state) = b.try_state::<AppState>() {
                state.native_source(None);
            }
        },
    );
    let (a, b) = (app.clone(), app.clone());
    let settings_session = Hooks::new(
        move |g| settings::begin_session(&a, g.console, g.key.clone()),
        move || settings::end_session(&b),
    );
    let (a, b) = (app.clone(), app.clone());
    let core_options = Hooks::new(
        move |g| core_settings::started(&a, g.core, g.console, g.core_options.clone()),
        move || core_settings::stopped(&b),
    );
    let (a, b) = (app.clone(), app.clone());
    let screens = Hooks::new(
        move |g| screens::started(&a, g.core, g.console),
        move || screens::stopped(&b),
    );
    // The window takes the size of this console's picture (`video.winsize`), after the session
    // it reads; nothing to undo when the game closes.
    let a = app.clone();
    let window_size = Hooks::new(
        move |g| window::apply(&a, window::Why::Game(g.console)),
        || {},
    );
    // Android: the system bars hidden while the game is open, the quick menu and its editors
    // included (they place the controls over the game as it is drawn), shown again in the shell
    // (#131). The desktop: nothing.
    let immersive = Hooks::new(
        |_| emudome_platform::set_immersive(true),
        || emudome_platform::set_immersive(false),
    );
    // Android: the screen locked to `video.orient` while the game is open (#313), after the
    // session it reads; the system's choice again when it closes. Follows the setting while the
    // game runs (`window::settings_changed`). The desktop: nothing.
    let a = app.clone();
    let orientation = Hooks::new(
        move |_| window::apply_orientation(&a),
        || emudome_platform::set_orientation(emudome_platform::Orientation::Auto),
    );
    let (a, b) = (app.clone(), app.clone());
    let play_time = Hooks::new(
        move |g| {
            if g.library {
                library::begin_play(&a, &g.key, g.shared.clone());
            }
        },
        move || library::end_play(&b),
    );
    vec![
        renderer,
        settings_session,
        core_options,
        screens,
        window_size,
        immersive,
        orientation,
        play_time,
        // The Drive «in use» marker and its heartbeat (#31), while sync is on.
        cloud::heartbeat_hooks(app),
    ]
}

/// Runs `f` on a blocking thread of the async runtime and waits for it there: a command whose
/// work is heavy (reading a ROM, loading a core, waiting for a game to close, copying saves)
/// never holds the event loop nor an async worker. A panic in `f` (a build that unwinds)
/// answers `threadStopped`.
pub(crate) async fn blocking<R: Send + 'static>(
    app: tauri::AppHandle,
    f: impl FnOnce(&tauri::AppHandle) -> R + Send + 'static,
) -> Result<R, ErrorCode> {
    tauri::async_runtime::spawn_blocking(move || f(&app))
        .await
        .map_err(|e| {
            log::error!("a command stopped: {e}");
            ErrorCode::ThreadStopped {
                thread: "commands".into(),
            }
        })
}

/// A game on `core` was let go: its exit writes may be missing and the core is refused until
/// EmuDome restarts. Tells the interface.
fn say_core_needs_restart(app: &tauri::AppHandle, core: &str) {
    let error = Event::Error {
        error: ErrorCode::CoreNeedsRestart { core: core.into() },
    };
    if let Err(e) = app.emit(events::SESSION, error) {
        log::warn!("coreNeedsRestart not sent to the interface: {e}");
    }
}

/// A command to the running game from outside a Tauri command (the controller combos, setting
/// changes). False when there is no game, or before the state exists.
fn send_command(app: &tauri::AppHandle, cmd: Command) -> bool {
    app.try_state::<AppState>()
        .is_some_and(|state| state.games.send(cmd).is_ok())
}

/// What the event loop does for the open game: when the window closes or the app quits, the
/// game closes first through the close flow (the event is prevented, the app exits once the
/// exit writes are done); `Exit`, which cannot be prevented, closes what is left in place. When
/// the app goes to the background its saves are flushed (Android: the process may then be
/// killed without a word).
fn on_run_event(app: &tauri::AppHandle, event: &tauri::RunEvent) {
    let Some(state) = app.try_state::<AppState>() else {
        return;
    };
    // Every way out is logged (Trello #215: after Google Play's restart the new process ended
    // itself two seconds in; the log says which of these it went through).
    if let tauri::RunEvent::ExitRequested { code, api, .. } = event {
        log::info!("exit requested (code {code:?})");
        window::remember_size(app);
        if !closing::request_quit(app, &state, *code) {
            api.prevent_exit();
        }
        return;
    }
    if let tauri::RunEvent::WindowEvent {
        event: WindowEvent::CloseRequested { api, .. },
        ..
    } = event
    {
        log::info!("window close requested");
        window::remember_size(app);
        if !closing::request_quit(app, &state, None) {
            api.prevent_close();
        }
        return;
    }
    if let tauri::RunEvent::Exit = event {
        log::info!("exit: the event loop ends");
        closing::close_now(app, &state);
        return;
    }
    if let tauri::RunEvent::WindowEvent { event, .. } = event {
        // The window lost the focus: keys let go elsewhere never reach the page (#74). With the
        // webview holding the focus this may not fire; the page's `blur` calls `release_keys`.
        if matches!(event, WindowEvent::Focused(false)) {
            state.release_keyboard();
        }
        if emudome_platform::is_suspend(event) {
            // The game keeps its state; NoGame (nothing open) is fine. Once the flush is on the
            // disk, its saves go to Drive (when sync is on), so the run is there even if the
            // system ends the process without another word.
            let game = state.games.in_use();
            // Before the push below, which sends the play time with the saves.
            library::flush_play(app);
            let (done, flushed) = std::sync::mpsc::channel();
            if state.games.send(Command::Flush(Some(done))).is_ok() {
                log::info!("in background: the open game's saves are flushed");
                if let Some(game) = game {
                    cloud::push_running(app, game, flushed);
                }
            }
            background_pause::focus_changed(app, false);
        }
        if emudome_platform::is_resume(event) {
            background_pause::focus_changed(app, true);
        }
    }
}

/// Hands the system's surface (Android's `SurfaceView` under the webview) to the renderer.
/// A surface the renderer cannot use is reported by the renderer (`videoSurfaceFailed`).
fn attach_surface(ui: &tauri::Webview, renderer: video::Renderer) {
    emudome_platform::attach_external_surface(ui, move |event| match event {
        emudome_platform::SurfaceEvent::Ready(surface) => renderer.attach(surface),
        emudome_platform::SurfaceEvent::Resized { width, height } => renderer.resize(width, height),
        emudome_platform::SurfaceEvent::Lost => renderer.detach(),
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let main_start = Instant::now();
    let main_wall = SystemTime::now();
    emudome_platform::init_logging();
    log::info!("EmuDome on {}", emudome_platform::OS_NAME);
    // Trello #94: what decides how deep a 3DS game's save folder may be.
    log::info!(
        "long paths: system policy {:?}, this process {}",
        emudome_platform::long_paths_policy(),
        emudome_platform::long_paths_enabled()
    );
    let tuning = Tuning::from_env();
    dirs::set_override(tuning.data_dir.clone());
    for ignored in &tuning.warnings {
        log::warn!("ignored, the default stays: {ignored}");
    }
    let bench = bench::Bench::new(&tuning, main_start, main_wall);

    // The updater plugin only in a build that can update itself (`emudome_platform::updater`).
    emudome_platform::updater::with_updater(tauri::Builder::default())
        .plugin(tauri_plugin_dialog::init())
        .register_uri_scheme_protocol("emu", |ctx, req| protocol::handle(ctx.app_handle(), &req))
        .setup(move |app| {
            // First of all: it decides which data folders this run uses (Trello #90).
            let data_move_problem = data_move::run(app);
            // The log file, once the data folders are decided (`about.log` exports it).
            about::attach_log(app.handle());
            let data_dir = dirs::data(app)?;
            log::info!("data in {}", data_dir.display());
            // Before the window, the GPU and the audio: they start from the settings.
            app.manage(settings::open(app)?);
            let (window, ui) = window::create(
                app,
                &window::Options {
                    // A bench runs while the PC is in use: it never takes the focus.
                    focused: bench.is_none(),
                    webview_data_dir: tuning.data_dir.as_ref().map(|d| d.join("webview")),
                },
            )?;
            let size = window.inner_size()?;
            // Before the health, which records its parts not working into it (#386), and the
            // controllers' thread.
            app.manage(notifications::open(app.handle()));
            // What is not working, for the interface (`emu://health`, `diagnostics`).
            let health = health::SharedHealth::default();
            health.attach(app.handle().clone());
            app.manage(health.clone());
            if let Some(problem) = data_move_problem {
                health.set(health::Part::DataFolder, Some(problem));
            }
            // Where this device keeps its saves (`saves.savedir`), before anything reads them.
            let saves_located = saves_folder::locate(app, &data_dir, &health)?;

            let current: CurrentShared = Arc::default();
            // Android: the back button (as the controller's menu button / B), the launch
            // intent's game and the games of the intents that arrive while the app runs
            // (`emu://open-game`); nothing on the desktop.
            let back_app = app.handle().clone();
            let game_app = app.handle().clone();
            emudome_platform::attach_system(
                &ui,
                move || hotkeys::back_button(&back_app),
                move |game| startup::game_arrived(&game_app, game),
            );
            let global = emudome_core::settings::keys::Reader::new(settings::resolver(
                app.handle(),
                &Scope::Global,
            ));
            // `video.vsync` at startup; a change applies at once (`effects::apply`).
            let surface = video::SurfaceSettings::from_tuning(
                &tuning.video,
                global.bool(emudome_core::settings::keys::VIDEO_VSYNC),
            );
            // `video.api` at startup; a change applies when the next game starts (the GPU opened
            // again then, `game::graphics_api_for_next_game`).
            let api = global.text(emudome_core::settings::keys::VIDEO_API);
            let (gpu, api_problem) = video::GpuService::with_api(video::GraphicsApi::from_id(&api));
            health.set(health::Part::GraphicsApi, api_problem);
            // The native renderer is created only where it can sit under the webview: where it
            // covers the interface (Linux/GTK) the game goes into the webview's canvas.
            // `video.path` picks where the game starts (`EMUDOME_VIDEO` wins, `startup_video`).
            let (native, start_native) = startup_video(
                tuning.video.path,
                &global.text(emudome_core::settings::keys::VIDEO_PATH),
                emudome_platform::native_video_default(),
            );
            let mut native_error = None;
            let renderer = if native {
                let spawned = if emudome_platform::EXTERNAL_SURFACE {
                    video::Renderer::spawn_detached(gpu.clone(), surface, health.clone())
                        .inspect(|r| attach_surface(&ui, r.clone()))
                } else {
                    video::Renderer::spawn(
                        gpu.clone(),
                        window.clone(),
                        size.width,
                        size.height,
                        surface,
                        health.clone(),
                    )
                };
                match spawned {
                    Ok(r) => Some(r),
                    Err(e) => {
                        log::error!("native video unavailable, using the webview: {e:#}");
                        // A fallback only for a game meant to start native (`video.path`).
                        if start_native {
                            health.set(
                                health::Part::NativeVideo,
                                Some(ErrorCode::NativeVideoFallback),
                            );
                        }
                        // The bench report's copy (`bench.rs`), not the interface's.
                        native_error = Some(format!("{e:#}"));
                        None
                    }
                }
            } else {
                log::info!("video in the webview (canvas)");
                None
            };
            let mode = if renderer.is_some() && start_native {
                VideoMode::Native
            } else {
                VideoMode::Webview
            };
            ui.set_background_color(Some(mode.webview_background()))?;
            let audio = audio::AudioOutput::start(
                current.clone(),
                tuning.audio.clone(),
                audio::prefs_from(settings::resolver(app.handle(), &Scope::Global)),
                bench.as_ref().and_then(|b| b.tone()),
                bench.is_some(),
                health.clone(),
            );
            let menu_open = Arc::new(AtomicBool::new(false));
            let pads = pads::PadsState::default();
            app.manage(pads.clone());
            app.manage(input_display::WatchState::default());
            // After the settings (`general.updates`) and the notifications (X06's record).
            app.manage(updates::start(app.handle()));
            // After the notifications, which it records into, and the settings (`general.news`).
            news::start(app.handle());
            let hotkeys =
                hotkeys::HotkeyRunner::new(app.handle().clone(), current.clone(), pads.clone());
            // After `attach_system`: on Android the pads come through the activity it reached.
            gamepad::spawn(
                app.handle().clone(),
                current.clone(),
                menu_open.clone(),
                pads,
                hotkeys.clone(),
                health.clone(),
            );

            // An external surface reports its own size.
            if let Some(resize) = renderer
                .clone()
                .filter(|_| !emudome_platform::EXTERNAL_SURFACE)
            {
                window.on_window_event(move |ev| {
                    if let WindowEvent::Resized(s) = ev {
                        resize.resize(s.width, s.height);
                    }
                });
            }

            app.manage(library::open(app)?);
            app.manage(core_settings::CoreSettings::default());
            app.manage(screens::ScreensState::default());
            app.manage(AppState {
                games: GameSession::new(current, game_hooks(app.handle())),
                renderer,
                gpu,
                native_error,
                video_mode: Mutex::new(mode),
                menu_open,
                background: Mutex::default(),
                hotkeys,
                data_dir,
                saves: Mutex::new(saves_located),
                saves_moving: AtomicBool::new(false),
                resource_dir: app.path().resource_dir().ok(),
                closer: closing::Closer::default(),
                opening: Mutex::new(()),
                audio,
                bench: bench.clone(),
            });
            app.manage(effects::open(app));
            app.manage(cloud::Cloud::default());
            // The saves going up as system notifications (#195), and what is pressed on them.
            app.manage(push_notices::PushNotices::default());
            push_notices::listen(app.handle());
            app.manage(window::WindowState::default());
            effects::apply(app.handle());
            // `video.window` / `video.winsize` (a bench keeps the window it measures with).
            if bench.is_none() {
                window::apply(app.handle(), window::Why::Startup);
            }
            // After the library is read, before any game opens (opening waits for it).
            migration::start(app);
            library::startup(app.handle());
            // Drive (#31): the sign-in kept, the pushes left pending, the settings; off the loop.
            cloud::startup(app.handle());
            if let Some(bench) = bench.clone() {
                bench::spawn(app.handle().clone(), bench);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            game::open_game,
            game::close_game,
            closing::close_wait,
            closing::close_anyway,
            game::abandon_game,
            // The phone (#29): E13's room left, Android's back at the shell's root, the system
            // bars for the layout editors outside a game (#131) and their icons for the ground.
            storage::storage_status,
            storage::storage_breakdown,
            storage::storage_quick_saves,
            storage::storage_delete_quick,
            storage::storage_delete_screenshots,
            storage::storage_clear_temp,
            storage::storage_remove_game,
            storage::storage_open_folder,
            hotkeys::leave_to_background,
            hotkeys::set_immersive,
            hotkeys::set_light_bars,
            commands::list_slots,
            commands::set_speed,
            commands::set_paused,
            commands::save_state,
            commands::load_state,
            commands::undo_load,
            commands::undo_save,
            commands::set_muted,
            commands::reset_game,
            commands::rewind,
            commands::screenshot,
            commands::rewind_scrub,
            commands::input,
            commands::key,
            commands::pointer,
            stick_pointer::stick_pointer_area,
            touch::touch_layouts,
            touch::touch_set_layouts,
            touch::touch_stick,
            touch::motion_mouse,
            touch::haptic,
            screens::screens_status,
            screens::screens_next_layout,
            screens::screens_set_layout,
            screens::screens_swap,
            screens::screens_toggle_lid,
            screens::screens_placements,
            screens::screens_custom,
            screens::screens_set_custom,
            screens::screens_preset_custom,
            screens::screens_phone_start,
            screens::screens_set_phone,
            commands::stats,
            commands::video_mode,
            commands::video_graphics_api,
            commands::set_video_mode,
            commands::set_video_inset,
            startup::startup_game,
            startup::startup_last_game,
            game::open_extensions,
            game::pick_game_file,
            game::game_file_title,
            commands::set_menu_open,
            commands::window_focus,
            bench::bench_active,
            #[cfg(feature = "bench")]
            bench::bench_frames,
            commands::toggle_fullscreen,
            commands::is_fullscreen,
            theme::theme,
            settings::settings_schema,
            settings::settings_runtime_options,
            settings::settings_page,
            settings::settings_recent,
            settings::settings_game_scope,
            settings::settings_game_overrides,
            settings::settings_set,
            settings::settings_reset,
            settings::settings_reset_game,
            settings::settings_reset_level,
            settings::settings_preset_plan,
            settings::settings_preset_apply,
            effects::effects_choose_file,
            bios::bios_choose,
            bios::bios_status,
            settings::settings_choose_background,
            settings::settings_background_name,
            pads::gamepad_list,
            pads::gamepad_watch,
            input_display::input_display_watch,
            pads::gamepad_capture,
            pads::current_slot,
            pads::set_slot,
            pads::controls_bindings,
            pads::pad_mapping_list,
            pads::pad_mapping_start,
            pads::pad_mapping_step,
            pads::pad_mapping_cancel,
            pads::pad_mapping_save,
            pads::pad_mapping_delete,
            library::library_get,
            library::library_choose_folder,
            library::library_add_files,
            library::library_remove_folder,
            library::library_restore_folder,
            library::library_release_folder,
            library::library_open_folder,
            library::library_add_paths,
            library::library_scan,
            library::library_open,
            library::library_set_cover,
            library::library_pick_cover_image,
            library::library_set_cover_image,
            library::library_screenshots,
            library::library_set_flags,
            library::library_set_name,
            library::library_pin_version,
            library::library_set_separated,
            saves::saves_summary,
            saves::saves_game,
            saves::saves_restore,
            saves::saves_restore_latest,
            saves::saves_open_folder,
            saves::saves_delete_quick,
            saves::saves_export,
            saves::saves_import_pick,
            cheats::cheats_get,
            cheats::cheats_check,
            cheats::cheats_set,
            cheats::cheats_import,
            saves::saves_import,
            saves::saves_import_folder,
            saves::saves_import_many,
            saves_folder::saves_location,
            saves_folder::saves_pick_folder,
            saves_folder::saves_move,
            saves_folder::saves_relocate,
            migration::saves_migration_status,
            first_run::first_run_show,
            first_run::first_run_done,
            health::diagnostics,
            notifications::notifications_list,
            notifications::notifications_mark_read,
            notifications::notifications_mark_all_read,
            notifications::notifications_remove,
            notifications::notifications_clear_read,
            notifications::notifications_clear_all,
            notifications::notifications_toast,
            push_notices::notifications_take_pressed,
            news::news_list,
            cloud::cloud_status,
            cloud::cloud_sign_in,
            cloud::cloud_sign_out,
            updates::updates_status,
            updates::updates_check,
            updates::updates_later,
            updates::updates_install,
            about::about_licences,
            about::about_licence_text,
            about::about_export_log,
            cloud::cloud_sync_now,
            cloud::cloud_games,
            cloud::cloud_devices,
            cloud::cloud_game_upload,
            cloud::cloud_game_download,
            cloud::cloud_game_remove,
            cloud::cloud_conflict,
            cloud::cloud_resolve,
            cloud::cloud_launch_check,
            cloud::cloud_skip_pull,
            cloud::cloud_skip_next_pull,
            cloud::cloud_game_push,
            push_notices::cloud_notice_texts,
            cloud::cloud_game_saves,
            cloud::cloud_game_sync,
            cloud::cloud_cancel,
            cloud::cloud_folders,
            cloud::cloud_folder_choose,
            cloud::cloud_folder_create,
            cloud::cloud_folder_skip,
            cloud::cloud_folder_rename,
            cloud::cloud_folder_open,
        ])
        .build(tauri::generate_context!())
        .expect("EmuDome failed to start")
        .run(|app, event| on_run_event(app, &event));
}
