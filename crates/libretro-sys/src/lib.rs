//! libretro API types and constants (the subset EmuDome uses).
//!
//! Reference: the libretro project's `libretro.h`. Only the parts the shell
//! needs are here; more are added as they are needed.
#![allow(non_camel_case_types, dead_code)]

use std::os::raw::{c_char, c_int, c_uint, c_void};

pub const RETRO_API_VERSION: c_uint = 1;

// Devices
pub const RETRO_DEVICE_NONE: c_uint = 0;
pub const RETRO_DEVICE_JOYPAD: c_uint = 1;
pub const RETRO_DEVICE_ANALOG: c_uint = 5;
pub const RETRO_DEVICE_POINTER: c_uint = 6;

// Pointer (touch screen): X and Y from -0x7FFF to 0x7FFF over the core's whole frame.
pub const RETRO_DEVICE_ID_POINTER_X: c_uint = 0;
pub const RETRO_DEVICE_ID_POINTER_Y: c_uint = 1;
pub const RETRO_DEVICE_ID_POINTER_PRESSED: c_uint = 2;
pub const RETRO_DEVICE_ID_POINTER_COUNT: c_uint = 3;

// RetroPad buttons
pub const RETRO_DEVICE_ID_JOYPAD_B: c_uint = 0;
pub const RETRO_DEVICE_ID_JOYPAD_Y: c_uint = 1;
pub const RETRO_DEVICE_ID_JOYPAD_SELECT: c_uint = 2;
pub const RETRO_DEVICE_ID_JOYPAD_START: c_uint = 3;
pub const RETRO_DEVICE_ID_JOYPAD_UP: c_uint = 4;
pub const RETRO_DEVICE_ID_JOYPAD_DOWN: c_uint = 5;
pub const RETRO_DEVICE_ID_JOYPAD_LEFT: c_uint = 6;
pub const RETRO_DEVICE_ID_JOYPAD_RIGHT: c_uint = 7;
pub const RETRO_DEVICE_ID_JOYPAD_A: c_uint = 8;
pub const RETRO_DEVICE_ID_JOYPAD_X: c_uint = 9;
pub const RETRO_DEVICE_ID_JOYPAD_L: c_uint = 10;
pub const RETRO_DEVICE_ID_JOYPAD_R: c_uint = 11;
pub const RETRO_DEVICE_ID_JOYPAD_L2: c_uint = 12;
pub const RETRO_DEVICE_ID_JOYPAD_R2: c_uint = 13;
pub const RETRO_DEVICE_ID_JOYPAD_L3: c_uint = 14;
pub const RETRO_DEVICE_ID_JOYPAD_R3: c_uint = 15;
pub const RETRO_DEVICE_ID_JOYPAD_MASK: c_uint = 256;

// Memory
pub const RETRO_MEMORY_SAVE_RAM: c_uint = 0;
pub const RETRO_MEMORY_RTC: c_uint = 1;
pub const RETRO_MEMORY_SYSTEM_RAM: c_uint = 2;
pub const RETRO_MEMORY_VIDEO_RAM: c_uint = 3;

// Pixel formats
pub const RETRO_PIXEL_FORMAT_0RGB1555: c_uint = 0;
pub const RETRO_PIXEL_FORMAT_XRGB8888: c_uint = 1;
pub const RETRO_PIXEL_FORMAT_RGB565: c_uint = 2;

// Environment commands (only the handled ones)
pub const RETRO_ENVIRONMENT_EXPERIMENTAL: c_uint = 0x10000;
pub const RETRO_ENVIRONMENT_GET_CAN_DUPE: c_uint = 3;
pub const RETRO_ENVIRONMENT_SET_MESSAGE: c_uint = 6;
pub const RETRO_ENVIRONMENT_GET_SYSTEM_DIRECTORY: c_uint = 9;
pub const RETRO_ENVIRONMENT_SET_PIXEL_FORMAT: c_uint = 10;
pub const RETRO_ENVIRONMENT_SET_INPUT_DESCRIPTORS: c_uint = 11;
pub const RETRO_ENVIRONMENT_GET_VARIABLE: c_uint = 15;
pub const RETRO_ENVIRONMENT_SET_VARIABLES: c_uint = 16;
pub const RETRO_ENVIRONMENT_GET_VARIABLE_UPDATE: c_uint = 17;
pub const RETRO_ENVIRONMENT_SET_SUPPORT_NO_GAME: c_uint = 18;
pub const RETRO_ENVIRONMENT_GET_RUMBLE_INTERFACE: c_uint = 23;
pub const RETRO_ENVIRONMENT_GET_INPUT_DEVICE_CAPABILITIES: c_uint = 24;
pub const RETRO_ENVIRONMENT_GET_SENSOR_INTERFACE: c_uint = 25 | RETRO_ENVIRONMENT_EXPERIMENTAL;
pub const RETRO_ENVIRONMENT_GET_LOG_INTERFACE: c_uint = 27;
pub const RETRO_ENVIRONMENT_GET_CORE_ASSETS_DIRECTORY: c_uint = 30;
pub const RETRO_ENVIRONMENT_GET_SAVE_DIRECTORY: c_uint = 31;
pub const RETRO_ENVIRONMENT_SET_SYSTEM_AV_INFO: c_uint = 32;
pub const RETRO_ENVIRONMENT_SET_GEOMETRY: c_uint = 37;
pub const RETRO_ENVIRONMENT_GET_USERNAME: c_uint = 38;
pub const RETRO_ENVIRONMENT_GET_LANGUAGE: c_uint = 39;
pub const RETRO_ENVIRONMENT_GET_INPUT_BITMASKS: c_uint = 51 | RETRO_ENVIRONMENT_EXPERIMENTAL;
pub const RETRO_ENVIRONMENT_GET_CORE_OPTIONS_VERSION: c_uint = 52;
pub const RETRO_ENVIRONMENT_SET_CORE_OPTIONS: c_uint = 53;
pub const RETRO_ENVIRONMENT_SET_CORE_OPTIONS_INTL: c_uint = 54;
pub const RETRO_ENVIRONMENT_SET_CORE_OPTIONS_DISPLAY: c_uint = 55;
pub const RETRO_ENVIRONMENT_SET_CORE_OPTIONS_V2: c_uint = 67;
pub const RETRO_ENVIRONMENT_SET_CORE_OPTIONS_V2_INTL: c_uint = 68;
/// `uint64_t *`: the core's serialization quirks; the frontend zeroes the ones it does not know.
/// Shares the number 44 with `SET_HW_SHARED_CONTEXT`, which carries the experimental flag: a host
/// that masks the flag off must tell them apart before masking.
pub const RETRO_ENVIRONMENT_SET_SERIALIZATION_QUIRKS: c_uint = 44;
/// `const struct retro_game_info_ext **`: more about the loaded content than `retro_game_info`.
pub const RETRO_ENVIRONMENT_GET_GAME_INFO_EXT: c_uint = 66;
/// `struct retro_vfs_interface_info *`: the core asks for the frontend's file functions, giving
/// the lowest version it needs; the frontend writes its own version and its table.
pub const RETRO_ENVIRONMENT_GET_VFS_INTERFACE: c_uint = 45 | RETRO_ENVIRONMENT_EXPERIMENTAL;
/// `const struct retro_memory_map *`: the core describes the memory it emulates (for cheats and
/// achievements that read it); the frontend copies the descriptors.
pub const RETRO_ENVIRONMENT_SET_MEMORY_MAPS: c_uint = 36 | RETRO_ENVIRONMENT_EXPERIMENTAL;

/// `struct retro_memory_descriptor`: one range of the emulated address space. `ptr` is the core's
/// memory, valid while the core is loaded; `addrspace` an optional name (may be null).
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_memory_descriptor {
    /// `RETRO_MEMDESC_*` bits (constant, big-endian, system / save / video RAM, alignment).
    pub flags: u64,
    pub ptr: *mut c_void,
    pub offset: usize,
    pub start: usize,
    pub select: usize,
    pub disconnect: usize,
    pub len: usize,
    pub addrspace: *const c_char,
}

/// `struct retro_memory_map`: the core's array of descriptors, valid only during the call.
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_memory_map {
    pub descriptors: *const retro_memory_descriptor,
    pub num_descriptors: c_uint,
}

// VFS (`retro_vfs_*`): open modes, seek origins.
pub const RETRO_VFS_FILE_ACCESS_READ: c_uint = 1 << 0;
/// Creates the file or empties it, unless with `UPDATE_EXISTING`.
pub const RETRO_VFS_FILE_ACCESS_WRITE: c_uint = 1 << 1;
pub const RETRO_VFS_FILE_ACCESS_READ_WRITE: c_uint =
    RETRO_VFS_FILE_ACCESS_READ | RETRO_VFS_FILE_ACCESS_WRITE;
/// Keeps an existing file's content when opened for writing.
pub const RETRO_VFS_FILE_ACCESS_UPDATE_EXISTING: c_uint = 1 << 2;
pub const RETRO_VFS_SEEK_POSITION_START: c_int = 0;
pub const RETRO_VFS_SEEK_POSITION_CURRENT: c_int = 1;
pub const RETRO_VFS_SEEK_POSITION_END: c_int = 2;

/// `struct retro_vfs_file_handle`: opaque to the core, the frontend's own object.
#[repr(C)]
pub struct retro_vfs_file_handle {
    _private: [u8; 0],
}

pub type retro_vfs_get_path_t =
    unsafe extern "C" fn(stream: *mut retro_vfs_file_handle) -> *const c_char;
pub type retro_vfs_open_t = unsafe extern "C" fn(
    path: *const c_char,
    mode: c_uint,
    hints: c_uint,
) -> *mut retro_vfs_file_handle;
pub type retro_vfs_close_t = unsafe extern "C" fn(stream: *mut retro_vfs_file_handle) -> c_int;
pub type retro_vfs_size_t = unsafe extern "C" fn(stream: *mut retro_vfs_file_handle) -> i64;
pub type retro_vfs_tell_t = unsafe extern "C" fn(stream: *mut retro_vfs_file_handle) -> i64;
pub type retro_vfs_seek_t = unsafe extern "C" fn(
    stream: *mut retro_vfs_file_handle,
    offset: i64,
    seek_position: c_int,
) -> i64;
pub type retro_vfs_read_t =
    unsafe extern "C" fn(stream: *mut retro_vfs_file_handle, s: *mut c_void, len: u64) -> i64;
pub type retro_vfs_write_t =
    unsafe extern "C" fn(stream: *mut retro_vfs_file_handle, s: *const c_void, len: u64) -> i64;
pub type retro_vfs_flush_t = unsafe extern "C" fn(stream: *mut retro_vfs_file_handle) -> c_int;
pub type retro_vfs_remove_t = unsafe extern "C" fn(path: *const c_char) -> c_int;
pub type retro_vfs_rename_t =
    unsafe extern "C" fn(old_path: *const c_char, new_path: *const c_char) -> c_int;
pub type retro_vfs_truncate_t =
    unsafe extern "C" fn(stream: *mut retro_vfs_file_handle, length: i64) -> i64;

/// `struct retro_vfs_interface` up to VFS API v2 (the v3 directory functions are not offered).
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_vfs_interface {
    // v1
    pub get_path: Option<retro_vfs_get_path_t>,
    pub open: Option<retro_vfs_open_t>,
    pub close: Option<retro_vfs_close_t>,
    pub size: Option<retro_vfs_size_t>,
    pub tell: Option<retro_vfs_tell_t>,
    pub seek: Option<retro_vfs_seek_t>,
    pub read: Option<retro_vfs_read_t>,
    pub write: Option<retro_vfs_write_t>,
    pub flush: Option<retro_vfs_flush_t>,
    pub remove: Option<retro_vfs_remove_t>,
    pub rename: Option<retro_vfs_rename_t>,
    // v2
    pub truncate: Option<retro_vfs_truncate_t>,
}

/// `GET_VFS_INTERFACE`'s argument: the core sets the version it needs, the frontend overwrites it
/// with its own and points `iface` at its table.
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_vfs_interface_info {
    pub required_interface_version: u32,
    pub iface: *const retro_vfs_interface,
}

// Analog sticks (`RETRO_DEVICE_ANALOG`): index = which stick, id = which axis; -0x8000..=0x7FFF.
pub const RETRO_DEVICE_INDEX_ANALOG_LEFT: c_uint = 0;
pub const RETRO_DEVICE_INDEX_ANALOG_RIGHT: c_uint = 1;
pub const RETRO_DEVICE_INDEX_ANALOG_BUTTON: c_uint = 2;
pub const RETRO_DEVICE_ID_ANALOG_X: c_uint = 0;
pub const RETRO_DEVICE_ID_ANALOG_Y: c_uint = 1;

/// `retro_rumble_effect`: which motor a `set_rumble_state` call is about. The strong one is the
/// heavy, low-frequency motor, the weak one the light, high-frequency one.
pub const RETRO_RUMBLE_STRONG: c_uint = 0;
pub const RETRO_RUMBLE_WEAK: c_uint = 1;

/// `retro_set_rumble_state_t`: `strength` is 0 (off) to 0xFFFF; true when the effect was set.
pub type retro_set_rumble_state_t =
    unsafe extern "C" fn(port: c_uint, effect: c_uint, strength: u16) -> bool;

/// `GET_RUMBLE_INTERFACE`: the frontend fills in the function the core calls to vibrate.
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_rumble_interface {
    pub set_rumble_state: Option<retro_set_rumble_state_t>,
}

/// `retro_sensor_action`: the core turns a sensor on (even values) or off (the odd ones after).
pub const RETRO_SENSOR_ACCELEROMETER_ENABLE: c_uint = 0;
pub const RETRO_SENSOR_ACCELEROMETER_DISABLE: c_uint = 1;
pub const RETRO_SENSOR_GYROSCOPE_ENABLE: c_uint = 2;
pub const RETRO_SENSOR_GYROSCOPE_DISABLE: c_uint = 3;
pub const RETRO_SENSOR_ILLUMINANCE_ENABLE: c_uint = 4;
pub const RETRO_SENSOR_ILLUMINANCE_DISABLE: c_uint = 5;

/// The sensor value ids of `get_sensor_input`: acceleration in m/s² (x right, y up, z towards the
/// user), angular velocity in rad/s around the same axes, illuminance in lux.
pub const RETRO_SENSOR_ACCELEROMETER_X: c_uint = 0;
pub const RETRO_SENSOR_ACCELEROMETER_Y: c_uint = 1;
pub const RETRO_SENSOR_ACCELEROMETER_Z: c_uint = 2;
pub const RETRO_SENSOR_GYROSCOPE_X: c_uint = 3;
pub const RETRO_SENSOR_GYROSCOPE_Y: c_uint = 4;
pub const RETRO_SENSOR_GYROSCOPE_Z: c_uint = 5;
pub const RETRO_SENSOR_ILLUMINANCE: c_uint = 6;

/// `retro_set_sensor_state_t`: `action` is a `retro_sensor_action` (an int-sized C enum), `rate`
/// a hint in Hz; true when the sensor was turned on or off.
pub type retro_set_sensor_state_t =
    unsafe extern "C" fn(port: c_uint, action: c_uint, rate: c_uint) -> bool;

/// `retro_sensor_get_input_t`: the current value of sensor value `id` (0 for an unknown one).
pub type retro_sensor_get_input_t = unsafe extern "C" fn(port: c_uint, id: c_uint) -> f32;

/// `GET_SENSOR_INTERFACE`: the frontend fills in the functions the core calls for its sensors.
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_sensor_interface {
    pub set_sensor_state: Option<retro_set_sensor_state_t>,
    pub get_sensor_input: Option<retro_sensor_get_input_t>,
}

/// `retro_language`: the one EmuDome answers today.
pub const RETRO_LANGUAGE_ENGLISH: c_uint = 0;

/// `retro_log_level`.
pub const RETRO_LOG_DEBUG: c_uint = 0;
pub const RETRO_LOG_INFO: c_uint = 1;
pub const RETRO_LOG_WARN: c_uint = 2;
pub const RETRO_LOG_ERROR: c_uint = 3;

/// `RETRO_SERIALIZATION_QUIRK_*`: what a core's states can and cannot do.
pub const RETRO_SERIALIZATION_QUIRK_INCOMPLETE: u64 = 1 << 0;
pub const RETRO_SERIALIZATION_QUIRK_MUST_INITIALIZE: u64 = 1 << 1;
pub const RETRO_SERIALIZATION_QUIRK_CORE_VARIABLE_SIZE: u64 = 1 << 2;
pub const RETRO_SERIALIZATION_QUIRK_FRONT_VARIABLE_SIZE: u64 = 1 << 3;
pub const RETRO_SERIALIZATION_QUIRK_SINGLE_SESSION: u64 = 1 << 4;
pub const RETRO_SERIALIZATION_QUIRK_ENDIAN_DEPENDENT: u64 = 1 << 5;
pub const RETRO_SERIALIZATION_QUIRK_PLATFORM_DEPENDENT: u64 = 1 << 6;

/// `retro_log_printf_t`: variadic C (`level, fmt, ...`), as in `libretro.h`. Stable Rust can call
/// such a function and hold a pointer to one, not define one: the host's logger is C
/// (`emudome-core`'s `csrc/core_log.c`).
pub type retro_log_printf_t = unsafe extern "C" fn(level: c_uint, fmt: *const c_char, ...);

/// `GET_LOG_INTERFACE`: the frontend fills in its logger.
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_log_callback {
    pub log: Option<retro_log_printf_t>,
}

/// `SET_MESSAGE`: a message the core wants shown for `frames` frames.
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_message {
    pub msg: *const c_char,
    pub frames: c_uint,
}

/// `GET_GAME_INFO_EXT`: valid from `retro_load_game` until `retro_unload_game`.
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_game_info_ext {
    pub full_path: *const c_char,
    pub archive_path: *const c_char,
    pub archive_file: *const c_char,
    pub dir: *const c_char,
    pub name: *const c_char,
    pub ext: *const c_char,
    pub meta: *const c_char,
    pub data: *const c_void,
    pub size: usize,
    pub file_in_archive: bool,
    pub persistent_data: bool,
}

// Hardware rendering (`SET_HW_RENDER` and its interfaces). The experimental ones carry the flag,
// like `GET_INPUT_BITMASKS`; a host that masks the flag off compares against `x & !EXPERIMENTAL`.
pub const RETRO_ENVIRONMENT_SET_HW_RENDER: c_uint = 14;
pub const RETRO_ENVIRONMENT_GET_HW_RENDER_INTERFACE: c_uint = 41 | RETRO_ENVIRONMENT_EXPERIMENTAL;
pub const RETRO_ENVIRONMENT_SET_HW_RENDER_CONTEXT_NEGOTIATION_INTERFACE: c_uint =
    43 | RETRO_ENVIRONMENT_EXPERIMENTAL;
pub const RETRO_ENVIRONMENT_SET_HW_SHARED_CONTEXT: c_uint = 44 | RETRO_ENVIRONMENT_EXPERIMENTAL;
pub const RETRO_ENVIRONMENT_GET_PREFERRED_HW_RENDER: c_uint = 56;
pub const RETRO_ENVIRONMENT_GET_HW_RENDER_CONTEXT_NEGOTIATION_INTERFACE_SUPPORT: c_uint =
    73 | RETRO_ENVIRONMENT_EXPERIMENTAL;

/// `retro_hw_context_type`.
pub const RETRO_HW_CONTEXT_NONE: c_uint = 0;
pub const RETRO_HW_CONTEXT_OPENGL: c_uint = 1;
pub const RETRO_HW_CONTEXT_OPENGLES2: c_uint = 2;
pub const RETRO_HW_CONTEXT_OPENGL_CORE: c_uint = 3;
pub const RETRO_HW_CONTEXT_OPENGLES3: c_uint = 4;
pub const RETRO_HW_CONTEXT_OPENGLES_VERSION: c_uint = 5;
pub const RETRO_HW_CONTEXT_VULKAN: c_uint = 6;
pub const RETRO_HW_CONTEXT_D3D11: c_uint = 7;
pub const RETRO_HW_CONTEXT_D3D10: c_uint = 8;
pub const RETRO_HW_CONTEXT_D3D12: c_uint = 9;
pub const RETRO_HW_CONTEXT_D3D9: c_uint = 10;

/// `retro_hw_render_interface_type` / `retro_hw_render_context_negotiation_interface_type`.
pub const RETRO_HW_RENDER_INTERFACE_VULKAN: c_uint = 0;
pub const RETRO_HW_RENDER_CONTEXT_NEGOTIATION_INTERFACE_VULKAN: c_uint = 0;

/// The `data` a hardware-rendering core passes to `video_refresh` when its frame is in the
/// render target (the GL framebuffer, or the Vulkan image given to `set_image`).
pub const RETRO_HW_FRAME_BUFFER_VALID: *const c_void = usize::MAX as *const c_void;

pub type retro_hw_context_reset_t = unsafe extern "C" fn();
pub type retro_hw_get_current_framebuffer_t = unsafe extern "C" fn() -> usize;
pub type retro_proc_address_t = unsafe extern "C" fn();
pub type retro_hw_get_proc_address_t =
    unsafe extern "C" fn(sym: *const c_char) -> Option<retro_proc_address_t>;

/// `SET_HW_RENDER`: filled by the core (type, version, callbacks), completed by the frontend
/// (`get_current_framebuffer`, `get_proc_address`).
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_hw_render_callback {
    pub context_type: c_uint,
    pub context_reset: Option<retro_hw_context_reset_t>,
    pub get_current_framebuffer: Option<retro_hw_get_current_framebuffer_t>,
    pub get_proc_address: Option<retro_hw_get_proc_address_t>,
    pub depth: bool,
    pub stencil: bool,
    pub bottom_left_origin: bool,
    pub version_major: c_uint,
    pub version_minor: c_uint,
    pub cache_context: bool,
    pub context_destroy: Option<retro_hw_context_reset_t>,
    pub debug_context: bool,
}

/// Size of the fixed `values` array of a core option definition (v1 and v2).
pub const RETRO_NUM_CORE_OPTION_VALUES_MAX: usize = 128;

#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_system_info {
    pub library_name: *const c_char,
    pub library_version: *const c_char,
    pub valid_extensions: *const c_char,
    pub need_fullpath: bool,
    pub block_extract: bool,
}

#[repr(C)]
#[derive(Debug, Clone, Copy, Default)]
pub struct retro_game_geometry {
    pub base_width: c_uint,
    pub base_height: c_uint,
    pub max_width: c_uint,
    pub max_height: c_uint,
    pub aspect_ratio: f32,
}

#[repr(C)]
#[derive(Debug, Clone, Copy, Default)]
pub struct retro_system_timing {
    pub fps: f64,
    pub sample_rate: f64,
}

#[repr(C)]
#[derive(Debug, Clone, Copy, Default)]
pub struct retro_system_av_info {
    pub geometry: retro_game_geometry,
    pub timing: retro_system_timing,
}

#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_game_info {
    pub path: *const c_char,
    pub data: *const c_void,
    pub size: usize,
    pub meta: *const c_char,
}

#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_variable {
    pub key: *const c_char,
    pub value: *const c_char,
}

/// One accepted value of a core option; the list ends with a null `value`.
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_core_option_value {
    pub value: *const c_char,
    pub label: *const c_char,
}

/// Core options v1 (`SET_CORE_OPTIONS`): an array ending with a null `key`.
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_core_option_definition {
    pub key: *const c_char,
    pub desc: *const c_char,
    pub info: *const c_char,
    pub values: [retro_core_option_value; RETRO_NUM_CORE_OPTION_VALUES_MAX],
    pub default_value: *const c_char,
}

/// Core options v1 with translations (`SET_CORE_OPTIONS_INTL`).
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_core_options_intl {
    pub us: *const retro_core_option_definition,
    pub local: *const retro_core_option_definition,
}

#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_core_option_v2_category {
    pub key: *const c_char,
    pub desc: *const c_char,
    pub info: *const c_char,
}

/// Core options v2: an array ending with a null `key`.
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_core_option_v2_definition {
    pub key: *const c_char,
    pub desc: *const c_char,
    pub desc_categorized: *const c_char,
    pub info: *const c_char,
    pub info_categorized: *const c_char,
    pub category_key: *const c_char,
    pub values: [retro_core_option_value; RETRO_NUM_CORE_OPTION_VALUES_MAX],
    pub default_value: *const c_char,
}

/// Core options v2 (`SET_CORE_OPTIONS_V2`).
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_core_options_v2 {
    pub categories: *const retro_core_option_v2_category,
    pub definitions: *const retro_core_option_v2_definition,
}

/// Core options v2 with translations (`SET_CORE_OPTIONS_V2_INTL`).
#[repr(C)]
#[derive(Debug, Clone, Copy)]
pub struct retro_core_options_v2_intl {
    pub us: *const retro_core_options_v2,
    pub local: *const retro_core_options_v2,
}

pub type retro_environment_t = unsafe extern "C" fn(cmd: c_uint, data: *mut c_void) -> bool;
pub type retro_video_refresh_t =
    unsafe extern "C" fn(data: *const c_void, width: c_uint, height: c_uint, pitch: usize);
pub type retro_audio_sample_t = unsafe extern "C" fn(left: i16, right: i16);
pub type retro_audio_sample_batch_t =
    unsafe extern "C" fn(data: *const i16, frames: usize) -> usize;
pub type retro_input_poll_t = unsafe extern "C" fn();
pub type retro_input_state_t =
    unsafe extern "C" fn(port: c_uint, device: c_uint, index: c_uint, id: c_uint) -> i16;

/// The Vulkan interfaces of `SET_HW_RENDER` (`libretro_vulkan.h`).
pub mod vulkan;

/// The functions every libretro core exports, loaded by name.
pub mod symbols {
    use super::{
        c_char, c_uint, c_void, retro_audio_sample_batch_t, retro_audio_sample_t,
        retro_environment_t, retro_game_info, retro_input_poll_t, retro_input_state_t,
        retro_system_av_info, retro_system_info, retro_video_refresh_t,
    };
    pub type RetroInit = unsafe extern "C" fn();
    pub type RetroDeinit = unsafe extern "C" fn();
    pub type RetroApiVersion = unsafe extern "C" fn() -> c_uint;
    pub type RetroGetSystemInfo = unsafe extern "C" fn(info: *mut retro_system_info);
    pub type RetroGetSystemAvInfo = unsafe extern "C" fn(info: *mut retro_system_av_info);
    pub type RetroSetEnvironment = unsafe extern "C" fn(cb: retro_environment_t);
    pub type RetroSetVideoRefresh = unsafe extern "C" fn(cb: retro_video_refresh_t);
    pub type RetroSetAudioSample = unsafe extern "C" fn(cb: retro_audio_sample_t);
    pub type RetroSetAudioSampleBatch = unsafe extern "C" fn(cb: retro_audio_sample_batch_t);
    pub type RetroSetInputPoll = unsafe extern "C" fn(cb: retro_input_poll_t);
    pub type RetroSetInputState = unsafe extern "C" fn(cb: retro_input_state_t);
    pub type RetroSetControllerPortDevice = unsafe extern "C" fn(port: c_uint, device: c_uint);
    pub type RetroReset = unsafe extern "C" fn();
    pub type RetroRun = unsafe extern "C" fn();
    pub type RetroSerializeSize = unsafe extern "C" fn() -> usize;
    pub type RetroSerialize = unsafe extern "C" fn(data: *mut c_void, size: usize) -> bool;
    pub type RetroUnserialize = unsafe extern "C" fn(data: *const c_void, size: usize) -> bool;
    pub type RetroLoadGame = unsafe extern "C" fn(game: *const retro_game_info) -> bool;
    pub type RetroUnloadGame = unsafe extern "C" fn();
    pub type RetroGetMemoryData = unsafe extern "C" fn(id: c_uint) -> *mut c_void;
    pub type RetroGetMemorySize = unsafe extern "C" fn(id: c_uint) -> usize;
    pub type RetroCheatReset = unsafe extern "C" fn();
    pub type RetroCheatSet =
        unsafe extern "C" fn(index: c_uint, enabled: bool, code: *const c_char);
}
