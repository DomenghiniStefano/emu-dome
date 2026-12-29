//! EmuDome's heart: loads a libretro core, runs it on a dedicated thread
//! and exposes frames, audio, input and commands to the shell.
//!
//! The shell (Tauri) never calls the core directly: it sends [`Command`]
//! to the [`Session`] and reads the shared state in [`Shared`].

mod atomic;
mod callbacks;
mod core;
mod core_options;
mod error;
mod frame;
mod session;

pub mod audio;
pub mod bindings;
pub mod bios;
pub mod cheats;
pub mod close_flow;
pub mod colour_blind;
pub mod console;
pub mod contract;
pub mod core_profile;
pub mod cover;
pub mod data_move;
pub mod effects;
pub mod first_run;
pub mod game_key;
pub mod hotkeys;
pub mod hw_render;
pub mod input;
pub mod input_display;
pub mod key_table;
pub mod keyboard;
pub mod library;
pub mod lid;
pub mod memory_map;
pub mod migration;
pub mod n3ds;
pub mod nds;
pub mod news;
pub mod notifications;
pub mod pad_mapping;
pub mod patch;
pub mod quick_slot;
pub mod rewind;
pub mod rumble;
pub mod save_path;
pub mod saves;
pub mod saves_move;
pub mod screens;
pub mod screenshot;
pub mod settings;
pub mod speed_audio;
pub mod stick_pointer;
pub mod storage;
#[doc(hidden)]
pub mod testing;
pub mod tilt;
pub mod touch;
pub mod updates;
pub mod vfs;
pub mod video_sink;

pub use atomic::{check_readable, write_atomic};
pub use console::ConsoleId;
pub use core::{GameFiles, StartError};
pub use error::{ErrorCode, ImageProblem, IoCause, PlayUpdateProblem, SignInProblem};
pub use frame::{rgba_png, Frame};
pub use game_key::GameKey;
pub use session::{
    any_core_let_go, core_needs_restart, is_auto, newest_save, slot_infos, Closed, Command, Core,
    CoreInfo, CoreOptionInfo, Event, ExitSave, ExitWrites, GameReader, Resume, Session,
    SessionOptions, Shared, SinkFactory, SlotInfo, Speed, Stats, VideoSetup, AUTO_KEEP_MAX,
    AUTO_SLOT, AUTO_SLOTS, CLOSE_TIMEOUT,
};
