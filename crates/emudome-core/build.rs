//! Builds the C shim of the libretro log callback (`csrc/core_log.c`, Trello #159): the
//! callback is variadic C (`retro_log_printf_t`), which stable Rust cannot define, so a few lines
//! of C format the core's line with `vsnprintf` and hand the finished text to Rust
//! (`callbacks.rs`). Built with the target's C compiler: MSVC on Windows, the system's on Linux,
//! the NDK's clang for Android (found on PATH, as for the app's other C code).

fn main() {
    println!("cargo:rerun-if-changed=csrc/core_log.c");
    cc::Build::new()
        .file("csrc/core_log.c")
        .compile("emudome_core_log");
}
