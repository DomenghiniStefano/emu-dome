//! The window and the interface's webview. Tauri's API differs by form factor, so both live in
//! `emudome_platform::create_window`; this module keeps the names the app uses, and carries out
//! the window's settings (desktop rows; on Android the platform calls do nothing):
//!
//! - `video.window`: windowed, fullscreen or borderless, at startup and when it changes;
//! - `video.winsize`: in a window with a game open, its inside is the game console's picture at
//!   1× ([`console_frame`]) times 1–4, the largest multiple that fits the monitor's work area
//!   ([`inner_size`], physical pixels: one console pixel is N screen pixels), never under the
//!   window's smallest size; applied when a game opens and when the setting changes while one
//!   is open ([`size_target`]). With no game the window keeps its size (the library's: the
//!   default at startup, or what the user gave it). «Free» keeps the size the user gave the
//!   window, and a new start opens at the size it had when the window was last closed or the app
//!   quit with «Free» (logical px, this device only: `<app local data>/local-settings/window.json`,
//!   not a setting; fitted to the monitor, [`remembered_size`]). A maximized window is left as it
//!   is, except when the setting itself changes. F11 keeps toggling the system's fullscreen.

use emudome_core::screens::Split;
use emudome_core::settings::{keys, ConsoleId, Scope};
use emudome_platform::{WindowMode, WindowRoom};
use parking_lot::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Manager};

pub use emudome_platform::{create_window as create, WindowOptions as Options};

/// `video.winsize`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SizeChoice {
    /// The console's picture times this.
    Times(u32),
    /// The size the user gives the window.
    Free,
}

/// `video.window`'s option; an unknown id is a window.
pub fn mode_from_id(id: &str) -> WindowMode {
    match id {
        "fullscreen" => WindowMode::Fullscreen,
        "borderless" => WindowMode::Borderless,
        _ => WindowMode::Windowed,
    }
}

/// `video.winsize`'s option; an unknown id leaves the size alone.
pub fn size_from_id(id: &str) -> SizeChoice {
    match id {
        "1x" => SizeChoice::Times(1),
        "2x" => SizeChoice::Times(2),
        "3x" => SizeChoice::Times(3),
        "4x" => SizeChoice::Times(4),
        _ => SizeChoice::Free,
    }
}

/// The console's picture at 1×, as EmuDome composes it by default (the two screens stacked);
/// GBA's with no game.
pub fn console_frame(console: Option<ConsoleId>) -> (u32, u32) {
    match console {
        Some(ConsoleId::Gb | ConsoleId::Gbc) => (160, 144),
        Some(ConsoleId::Gba) | None => (240, 160),
        Some(ConsoleId::Nds) => Split::DsStacked { gap: 0 }
            .frame_at_1x()
            .unwrap_or((256, 384)),
        Some(ConsoleId::N3ds) => Split::N3dsStacked.frame_at_1x().unwrap_or((400, 480)),
    }
}

/// The window's inside for `frame` × `times`: the largest multiple up to `times` that fits in
/// `max` (a fraction of 1× when even that does not), then at least `min` on each side.
pub fn inner_size(frame: (u32, u32), times: u32, max: (u32, u32), min: (u32, u32)) -> (u32, u32) {
    let (w, h) = (frame.0.max(1), frame.1.max(1));
    let fits = |n: u32| w * n <= max.0 && h * n <= max.1;
    let (width, height) = match (1..=times.max(1)).rev().find(|n| fits(*n)) {
        Some(n) => (w * n, h * n),
        None => {
            let scale = (f64::from(max.0) / f64::from(w)).min(f64::from(max.1) / f64::from(h));
            (
                (f64::from(w) * scale).floor() as u32,
                (f64::from(h) * scale).floor() as u32,
            )
        }
    };
    (width.max(min.0), height.max(min.1))
}

/// Why the window's settings are applied now.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Why {
    /// EmuDome started (the window was made windowed at the default size).
    Startup,
    /// `video.window` or `video.winsize` changed.
    Setting,
    /// A game of this console opened.
    Game(ConsoleId),
}

/// What happens to a window's size (in windowed mode).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SizeTarget {
    /// It keeps its size.
    Leave,
    /// This console's picture times N.
    Game(ConsoleId, u32),
    /// The default size (back from borderless, which covered the monitor).
    Default,
    /// The size «Free» left at the last close, if one is stored (startup).
    Remembered,
}

/// The size decision. `video.winsize` sizes the window for a GAME only (owner's PM, 2026-11-22:
/// the library keeps its window): when a game opens, and when the setting changes while one is
/// open. With no game open (`console` `None`: startup, a change in the library) the window keeps
/// its size; coming back from borderless it gets the default size. A maximized window is left as
/// it is unless the setting itself changed.
pub fn size_target(
    size: SizeChoice,
    console: Option<ConsoleId>,
    why: Why,
    maximized: bool,
    from_borderless: bool,
) -> SizeTarget {
    match (size, console) {
        (SizeChoice::Times(_), Some(_)) if maximized && why != Why::Setting => SizeTarget::Leave,
        (SizeChoice::Times(n), Some(console)) if why != Why::Startup => {
            SizeTarget::Game(console, n)
        }
        (SizeChoice::Times(_) | SizeChoice::Free, _) if from_borderless => SizeTarget::Default,
        (SizeChoice::Free, _) if why == Why::Startup => SizeTarget::Remembered,
        (SizeChoice::Times(_) | SizeChoice::Free, _) => SizeTarget::Leave,
    }
}

/// The window's inside for a remembered `logical` size: in physical px at `scale`, within
/// `max` (the monitor it opens on may be smaller than the one it was closed on), at least `min`.
pub fn remembered_size(
    logical: (f64, f64),
    scale: f64,
    max: (u32, u32),
    min: (u32, u32),
) -> (u32, u32) {
    let fit = |v: f64, max: u32, min: u32| ((v * scale).round().max(0.0) as u32).min(max).max(min);
    (fit(logical.0, max.0, min.0), fit(logical.1, max.1, min.1))
}

/// The size «Free» leaves, in logical px (`local-settings/window.json`).
#[derive(Debug, Clone, Copy, serde::Serialize, serde::Deserialize)]
struct Remembered {
    width: f64,
    height: f64,
}

fn remembered_file(app: &AppHandle) -> Option<std::path::PathBuf> {
    crate::dirs::local_or_log(app, "window size")
        .map(|dir| dir.join("local-settings").join("window.json"))
}

fn read_remembered(app: &AppHandle) -> Option<Remembered> {
    let path = remembered_file(app)?;
    let bytes = match std::fs::read(&path) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return None,
        Err(e) => {
            log::warn!("window size not read ({}): {e}", path.display());
            return None;
        }
    };
    serde_json::from_slice(&bytes)
        .inspect_err(|e| log::warn!("window size not read ({}): {e}", path.display()))
        .ok()
}

/// The inside to remember for the next start: `inner` when «Free» in a window (`free`) left it
/// plain (not maximized, fullscreen nor minimized) and no smaller than its smallest size.
pub fn size_to_store(free: bool, room: &WindowRoom, inner: (u32, u32)) -> Option<(u32, u32)> {
    let plain = free && !room.maximized && !room.fullscreen && !room.minimized;
    (plain && inner.0 >= room.min_inner.0 && inner.1 >= room.min_inner.1).then_some(inner)
}

/// Set by the first [`remember_size`] of the run.
static SIZE_ASKED: AtomicBool = AtomicBool::new(false);

/// The window is closing or the app quitting: with «Free» (for the open game's scope) its
/// inside is remembered for the next start ([`size_to_store`]). Only the first request of the
/// run decides: by a later one (the exit after the close flow) the game is closed and the
/// window still has the game's size, which «Free» for the library must not take. A close the
/// user cancels still counts. A failure is logged only: the next start opens at the default size.
pub fn remember_size(app: &AppHandle) {
    if SIZE_ASKED.swap(true, Ordering::Relaxed) {
        return;
    }
    let Some(window) = app.get_window("main") else {
        return;
    };
    let (_, scope) = scope_now(app);
    let settings = keys::Reader::new(crate::settings::resolver(app, &scope));
    let free = size_from_id(&settings.text(keys::VIDEO_WINDOW_SIZE)) == SizeChoice::Free
        && mode_from_id(&settings.text(keys::VIDEO_WINDOW)) == WindowMode::Windowed;
    let (Some(room), Ok(inner), Some(path)) = (
        emudome_platform::window_room(&window),
        window.inner_size(),
        remembered_file(app),
    ) else {
        return;
    };
    let Some((width, height)) = size_to_store(free, &room, (inner.width, inner.height)) else {
        return;
    };
    let logical = Remembered {
        width: f64::from(width) / room.scale,
        height: f64::from(height) / room.scale,
    };
    let written = serde_json::to_vec(&logical)
        .map_err(std::io::Error::other)
        .and_then(|bytes| {
            if let Some(dir) = path.parent() {
                std::fs::create_dir_all(dir)?;
            }
            emudome_core::write_atomic(&path, &bytes)
        });
    if let Err(e) = written {
        log::warn!("window size not written ({}): {e}", path.display());
    }
}

/// The window mode last applied (`None` before startup).
#[derive(Default)]
pub struct WindowState(Mutex<Option<WindowMode>>);

/// The keys this module follows.
pub fn is_window_key(key: &str) -> bool {
    key == keys::VIDEO_WINDOW.as_str() || key == keys::VIDEO_WINDOW_SIZE.as_str()
}

/// A setting changed: the window follows when it is one of its own.
pub fn settings_changed(app: &AppHandle, changed: &[&str]) {
    if changed.iter().any(|k| is_window_key(k)) {
        apply(app, Why::Setting);
    }
    if changed.contains(&keys::VIDEO_ORIENT.as_str()) {
        apply_orientation(app);
    }
}

/// Android: locks the screen to the open game's `video.orient` (the game's session settings;
/// nothing without a game, the shell keeps the system's choice). The desktop: nothing.
pub fn apply_orientation(app: &AppHandle) {
    if scope_now(app).0.is_none() {
        return;
    }
    let settings = keys::Reader::new(crate::settings::resolver(app, &Scope::Session));
    emudome_platform::set_orientation(emudome_platform::Orientation::from_id(
        &settings.text(keys::VIDEO_ORIENT),
    ));
}

/// The open game's console and the scope its settings are read from (`video.winsize` can be
/// set per console); «Tutti i giochi» without a game.
fn scope_now(app: &AppHandle) -> (Option<ConsoleId>, Scope) {
    let session = app
        .try_state::<crate::settings::SettingsState>()
        .and_then(|s| s.0.lock().session_scope());
    match session {
        Some(Scope::Game { console, .. }) => (Some(console), Scope::Session),
        Some(Scope::Global | Scope::Console { .. } | Scope::Session) | None => {
            (None, Scope::Global)
        }
    }
}

/// Applies `video.window` and `video.winsize` to the main window.
pub fn apply(app: &AppHandle, why: Why) {
    let Some(window) = app.get_window("main") else {
        return;
    };
    let (session_console, scope) = scope_now(app);
    let console = match why {
        Why::Game(console) => Some(console),
        Why::Startup | Why::Setting => session_console,
    };
    let settings = keys::Reader::new(crate::settings::resolver(app, &scope));
    let mode = mode_from_id(&settings.text(keys::VIDEO_WINDOW));
    let size = size_from_id(&settings.text(keys::VIDEO_WINDOW_SIZE));
    let previous = app
        .try_state::<WindowState>()
        .and_then(|s| s.0.lock().replace(mode));
    // The window starts windowed; a game opening never changes the mode.
    let change_mode = match why {
        Why::Startup => mode != WindowMode::Windowed,
        Why::Setting => previous != Some(mode),
        Why::Game(_) => false,
    };
    if change_mode {
        if let Err(e) = emudome_platform::set_window_mode(&window, mode) {
            log::warn!("window mode {mode:?}: {e}");
        }
    }
    if mode != WindowMode::Windowed {
        return;
    }
    let Some(room) = emudome_platform::window_room(&window) else {
        return;
    };
    // F11's fullscreen stays until F11 again.
    if room.fullscreen && !change_mode {
        return;
    }
    let from_borderless = change_mode && previous == Some(WindowMode::Borderless);
    let target = match size_target(size, console, why, room.maximized, from_borderless) {
        SizeTarget::Leave => None,
        SizeTarget::Game(console, n) => Some(inner_size(
            console_frame(Some(console)),
            n,
            room.max_inner,
            room.min_inner,
        )),
        SizeTarget::Default => {
            let (w, h) = emudome_platform::WINDOW_SIZE;
            let physical = |v: f64, max: u32| ((v * room.scale).round() as u32).min(max);
            Some((physical(w, room.max_inner.0), physical(h, room.max_inner.1)))
        }
        SizeTarget::Remembered => read_remembered(app).map(|r| {
            remembered_size(
                (r.width, r.height),
                room.scale,
                room.max_inner,
                room.min_inner,
            )
        }),
    };
    if let Some(size) = target {
        log::info!("window: {size:?} ({why:?}, {mode:?}, {:?})", console);
        if let Err(e) = emudome_platform::set_window_inner_size(&window, size) {
            log::warn!("window size {size:?}: {e}");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{
        console_frame, inner_size, mode_from_id, remembered_size, size_from_id, size_target,
        size_to_store, SizeChoice, SizeTarget, Why,
    };
    use emudome_core::settings::ConsoleId;
    use emudome_platform::{WindowMode, WindowRoom};

    #[test]
    fn only_a_plain_free_window_is_remembered() {
        let plain = WindowRoom {
            max_inner: (1920, 1040),
            min_inner: (640, 480),
            scale: 1.0,
            maximized: false,
            minimized: false,
            fullscreen: false,
        };
        let size = (1000, 700);
        assert_eq!(size_to_store(true, &plain, size), Some(size));
        // Another size or mode chosen.
        assert_eq!(size_to_store(false, &plain, size), None);
        for room in [
            WindowRoom {
                maximized: true,
                ..plain
            },
            WindowRoom {
                minimized: true,
                ..plain
            },
            WindowRoom {
                fullscreen: true,
                ..plain
            },
        ] {
            assert_eq!(size_to_store(true, &room, size), None, "{room:?}");
        }
        // A minimized window's inside (0 x 0), or anything under the smallest size.
        assert_eq!(size_to_store(true, &plain, (0, 0)), None);
        assert_eq!(size_to_store(true, &plain, (1000, 479)), None);
        assert_eq!(size_to_store(true, &plain, (640, 480)), Some((640, 480)));
    }

    #[test]
    fn the_size_follows_a_game_only() {
        let three = SizeChoice::Times(3);
        let nds = Some(ConsoleId::Nds);
        // No game: startup and a change in the library leave the window as it is.
        assert_eq!(
            size_target(three, None, Why::Startup, false, false),
            SizeTarget::Leave
        );
        assert_eq!(
            size_target(three, None, Why::Setting, false, false),
            SizeTarget::Leave
        );
        // A game opens, or the setting changes while it is open.
        assert_eq!(
            size_target(three, nds, Why::Game(ConsoleId::Nds), false, false),
            SizeTarget::Game(ConsoleId::Nds, 3)
        );
        assert_eq!(
            size_target(three, nds, Why::Setting, false, false),
            SizeTarget::Game(ConsoleId::Nds, 3)
        );
        // Maximized: kept, unless the setting itself changed.
        assert_eq!(
            size_target(three, nds, Why::Game(ConsoleId::Nds), true, false),
            SizeTarget::Leave
        );
        assert_eq!(
            size_target(three, nds, Why::Setting, true, false),
            SizeTarget::Game(ConsoleId::Nds, 3)
        );
        // Free never sizes; back from borderless the window gets the default size.
        assert_eq!(
            size_target(SizeChoice::Free, nds, Why::Setting, false, false),
            SizeTarget::Leave
        );
        assert_eq!(
            size_target(SizeChoice::Free, None, Why::Setting, false, true),
            SizeTarget::Default
        );
        assert_eq!(
            size_target(three, None, Why::Setting, false, true),
            SizeTarget::Default
        );
        // At startup «Free» takes back the size it left; the multiples keep the default.
        assert_eq!(
            size_target(SizeChoice::Free, None, Why::Startup, false, false),
            SizeTarget::Remembered
        );
        assert_eq!(
            size_target(three, None, Why::Startup, false, false),
            SizeTarget::Leave
        );
    }

    #[test]
    fn a_remembered_size_fits_the_monitor_it_opens_on() {
        let min = (640, 480);
        // Logical px at the monitor's scale.
        assert_eq!(
            remembered_size((1000.0, 700.0), 1.5, (3000, 2000), min),
            (1500, 1050)
        );
        // Closed on a bigger monitor: no larger than this one's work area.
        assert_eq!(
            remembered_size((2400.0, 1300.0), 1.0, (1920, 1040), min),
            (1920, 1040)
        );
        // Never under the window's smallest size.
        assert_eq!(
            remembered_size((100.0, 50.0), 1.0, (1920, 1040), min),
            (640, 480)
        );
    }

    #[test]
    fn the_options_map_to_modes_and_sizes() {
        assert_eq!(mode_from_id("windowed"), WindowMode::Windowed);
        assert_eq!(mode_from_id("fullscreen"), WindowMode::Fullscreen);
        assert_eq!(mode_from_id("borderless"), WindowMode::Borderless);
        assert_eq!(size_from_id("1x"), SizeChoice::Times(1));
        assert_eq!(size_from_id("4x"), SizeChoice::Times(4));
        assert_eq!(size_from_id("free"), SizeChoice::Free);
        assert_eq!(size_from_id("9x"), SizeChoice::Free, "unknown: left alone");
    }

    #[test]
    fn each_console_has_its_picture_at_1x() {
        assert_eq!(console_frame(None), (240, 160), "GBA with no game");
        assert_eq!(console_frame(Some(ConsoleId::Gb)), (160, 144));
        assert_eq!(console_frame(Some(ConsoleId::Gbc)), (160, 144));
        assert_eq!(console_frame(Some(ConsoleId::Nds)), (256, 384));
        assert_eq!(console_frame(Some(ConsoleId::N3ds)), (400, 480));
    }

    #[test]
    fn the_size_is_the_largest_multiple_that_fits() {
        let min = (640, 480);
        // A 1080p work area less the frame.
        let max = (1920, 1040);
        assert_eq!(inner_size((240, 160), 3, max, min), (720, 480));
        assert_eq!(inner_size((240, 160), 4, max, min), (960, 640));
        // 1x and 2x are smaller than the window may be.
        assert_eq!(inner_size((240, 160), 1, max, min), (640, 480));
        // A DS at 4x (1024 x 1536) does not fit: 2x does.
        assert_eq!(
            inner_size(console_frame(Some(ConsoleId::Nds)), 4, max, min),
            (640, 768)
        );
        // Not even 1x fits: the largest fraction, then the smallest window.
        assert_eq!(inner_size((400, 480), 1, (800, 300), (0, 0)), (250, 300));
    }
}
