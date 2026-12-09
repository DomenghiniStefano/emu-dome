//! The libretro core as the session's [`Core`]: a [`LoadedCore`] and the callback slot it calls
//! back into, loaded on the emulation thread by [`boot`].

use std::ffi::CString;
use std::sync::Arc;

use libretro_sys::retro_system_av_info;

use super::emu_loop::{Core, CoreInfo};
use super::{SessionOptions, Shared, VideoSetup};
use crate::callbacks::{CallbackCtx, Slot};
use crate::core::{GameContent, GameFiles, LoadedCore, StartError};
use crate::core_options::CoreOptions;
use crate::speed_audio::{FastAudio, SpeedAudio};
use crate::vfs::{ReadAt, Served};

/// The whole game from its source, from its start to its end.
fn read_all(source: &dyn ReadAt) -> std::io::Result<Vec<u8>> {
    const CHUNK: usize = 1 << 20;
    let expected = usize::try_from(source.size()?).unwrap_or(0);
    let mut bytes = Vec::with_capacity(expected);
    let mut chunk = vec![0u8; CHUNK];
    loop {
        match source.read_at(&mut chunk, bytes.len() as u64) {
            Ok(0) => return Ok(bytes),
            Ok(n) => bytes.extend_from_slice(&chunk[..n]),
            Err(e) if e.kind() == std::io::ErrorKind::Interrupted => {}
            Err(e) => return Err(e),
        }
    }
}

/// A loaded libretro core with its game, and its callbacks' slot.
pub(super) struct Libretro {
    core: LoadedCore,
    slot: Slot,
    /// The game served to the core through the VFS (`vfs.rs`), for as long as the core runs.
    served: Option<Served>,
}

/// Claims a callback slot, loads the core and the game (on the emulation thread). On failure the
/// core, if it loaded, is unloaded and the slot freed.
pub(super) fn boot(
    opts: &mut SessionOptions,
    shared: &Arc<Shared>,
    files: &GameFiles,
) -> Result<Libretro, StartError> {
    let to_c =
        |p: &std::path::Path| CString::new(p.to_string_lossy().as_bytes()).unwrap_or_default();
    let mut ctx = CallbackCtx {
        audio_enabled: true,
        speed_audio: SpeedAudio::new(opts.fast_audio),
        // What the load block forces wins (Azahar's shader cache stays on where off crashes).
        options: CoreOptions::new(crate::core_profile::with_block_options(
            &opts.core_options,
            opts.state_load_block,
        )),
        split: opts.split,
        username: opts
            .username
            .as_deref()
            .filter(|n| !n.is_empty())
            .and_then(|n| CString::new(n).ok()),
        vfs_offered: opts.vfs,
        // The game's own folder: what a core writes by itself stays with the game.
        ..CallbackCtx::new(shared.clone(), to_c(&opts.system_dir), to_c(files.dir()))
    };
    let VideoSetup { sink, hw_render } = std::mem::take(&mut opts.video);
    if let Some(make) = sink {
        ctx.video = make(shared);
    }
    if let Some(hw) = hw_render {
        ctx.hw = hw;
    }
    let slot = Slot::claim(ctx).map_err(|e| StartError::ThreadFailed {
        detail: format!("{e:#}"),
    })?;

    let loaded = (|| -> Result<(LoadedCore, Option<Served>), StartError> {
        // The core asks for the VFS (if it does) while it loads, before it gets the game.
        let mut core = unsafe { LoadedCore::load(&opts.core_path, slot.callbacks())? };
        let mut served = None;
        // A `need_fullpath` core (Azahar) reads the file itself: never read into memory here.
        let content = match opts.game_file.take() {
            None => GameContent::read(&opts.game_path, core.need_fullpath, |p| std::fs::read(p))?,
            Some(reader) if core.need_fullpath => {
                // The path only: a `need_fullpath` game's bytes are never read here.
                let content = GameContent::read(&opts.game_path, true, |p| std::fs::read(p))?;
                if slot.vfs_taken() {
                    // Its opens of the game's path come to the VFS: served from the
                    // descriptor, whether the path would open again or not.
                    served = Some(Served::register(content.path(), reader.source));
                } else if !reader.path_opens {
                    // A core that opens the file by itself gets the path, which must open then.
                    return Err(StartError::GameNeedsPath);
                }
                content
            }
            Some(reader) => {
                GameContent::read(&opts.game_path, false, |_| read_all(&*reader.source))?
            }
        };
        slot.begin_game(content.info_ext(true));
        let game = unsafe { core.load_game(&content) };
        slot.end_game_load(content.into_strings());
        game?;
        Ok((core, served))
    })();
    match loaded {
        Ok((mut core, served)) => {
            // A hardware context the core asked for is ready now: the core creates its GPU
            // objects (Azahar loads the game there). Outside the slot's lock: it calls back.
            if let Some(reset) = slot.hw_context_reset() {
                let started = std::time::Instant::now();
                unsafe { reset() };
                log::info!(
                    "hw render: context_reset took {} ms",
                    started.elapsed().as_millis()
                );
            }
            // A timing set while loading is already in `av_info` (read after `retro_load_game`);
            // one set in `context_reset` is taken now.
            if let Some(av) = slot.take_av_change() {
                core.av_info = av;
            }
            Ok(Libretro { core, slot, served })
        }
        Err(e) => {
            // The core, if it loaded, was unloaded with the closure: the slot is free.
            slot.release();
            Err(e)
        }
    }
}

impl Core for Libretro {
    fn info(&self) -> CoreInfo {
        CoreInfo {
            name: self.core.library_name.clone(),
            version: self.core.library_version.clone(),
            av: self.core.av_info,
        }
    }

    fn run(&mut self) {
        unsafe { (self.core.run)() }
    }

    fn reset(&mut self) {
        unsafe { (self.core.reset)() }
    }

    fn serialize(&self) -> anyhow::Result<Vec<u8>> {
        self.core.save_state()
    }

    fn serialize_into(&self, buf: &mut Vec<u8>) -> anyhow::Result<()> {
        self.core.save_state_into(buf)
    }

    fn unserialize(&mut self, state: &[u8]) -> anyhow::Result<()> {
        self.core.load_state(state)
    }

    fn sram(&self) -> Option<&[u8]> {
        self.core.save_ram()
    }

    fn sram_mut(&mut self) -> Option<&mut [u8]> {
        self.core.save_ram_mut()
    }

    fn refresh_input(&mut self) {
        self.slot.refresh_input();
    }

    fn take_av_change(&mut self) -> Option<retro_system_av_info> {
        let av = self.slot.take_av_change()?;
        self.core.av_info = av;
        Some(av)
    }

    fn set_audio_speed(&mut self, speed: Option<f64>) {
        self.slot.set_audio_speed(speed);
    }

    fn set_audio_enabled(&mut self, enabled: bool) {
        self.slot.set_audio_enabled(enabled);
    }

    fn set_fast_audio(&mut self, policy: FastAudio) {
        self.slot.set_fast_audio(policy);
    }

    fn set_core_option(&mut self, key: String, value: String) {
        self.slot.set_core_option(key, value);
    }

    fn set_cheats(&mut self, codes: &[String]) -> bool {
        self.core.set_cheats(codes)
    }

    fn end(self, let_go: bool) {
        let Libretro { core, slot, served } = self;
        if let_go {
            // Left loaded: its thread may still be inside it; the slot keeps it, empty, forever,
            // and the game it may still read stays served.
            std::mem::forget(core);
            std::mem::forget(served);
            slot.retire();
        } else {
            // The sink lets go of the core's images, the core destroys its GPU context (the
            // device, the shell's, lives on), then `retro_unload_game` / `retro_deinit`, then
            // the slot serves another core.
            if let Some(destroy) = slot.hw_shut_down() {
                unsafe { destroy() };
            }
            drop(core);
            // The core closed its files: the game is no longer served.
            drop(served);
            slot.release();
        }
    }
}
