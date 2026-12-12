//! The core's memory map (`SET_MEMORY_MAPS`, Trello #412): the ranges of the emulated address
//! space a core describes (mGBA, melonDS DS), copied when it sends them and kept in
//! [`crate::Shared::memory_map`] for the session. Nothing reads them yet: they are there for
//! achievements and memory tools. The cheats do not need them (the cores apply their own codes
//! through `retro_cheat_set`, [`crate::cheats`]).
//!
//! libretro hands the descriptors only for the call: each one is copied, its `addrspace` name
//! into an owned string, never the core's array pointer. `ptr` stays the core's memory, kept as
//! an address: valid only while that session's core is loaded, and read, when something does, on
//! the emulation thread.

use std::ffi::CStr;

use libretro_sys::{retro_memory_descriptor, retro_memory_map};

/// One range of the core's memory map, as its `retro_memory_descriptor` said it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MemoryRegion {
    /// `RETRO_MEMDESC_*` bits (constant, big-endian, system / save / video RAM, alignment).
    pub flags: u64,
    /// The core's memory for this range, as an address (0: none, the range is unmapped).
    pub ptr: usize,
    pub offset: usize,
    pub start: usize,
    pub select: usize,
    pub disconnect: usize,
    pub len: usize,
    /// The address space's name, when the core gives one.
    pub addrspace: Option<String>,
}

impl MemoryRegion {
    /// A copy of `d`, its name included.
    ///
    /// # Safety
    /// `d.addrspace` is null or a NUL-terminated string valid for the call.
    unsafe fn of(d: &retro_memory_descriptor) -> Self {
        Self {
            flags: d.flags,
            ptr: d.ptr as usize,
            offset: d.offset,
            start: d.start,
            select: d.select,
            disconnect: d.disconnect,
            len: d.len,
            // SAFETY: null, or a NUL-terminated string valid for the call (the caller's contract).
            addrspace: (!d.addrspace.is_null())
                .then(|| CStr::from_ptr(d.addrspace).to_string_lossy().into_owned()),
        }
    }
}

/// The regions `map` describes, copied; `None` when it is null, or has descriptors and no array.
///
/// # Safety
/// `map` is null or points to a `retro_memory_map` whose `descriptors` holds `num_descriptors`
/// entries, each valid as [`MemoryRegion::of`] asks, for the duration of the call.
pub(crate) unsafe fn copy(map: *const retro_memory_map) -> Option<Vec<MemoryRegion>> {
    if map.is_null() {
        return None;
    }
    // SAFETY: not null, and valid for the call (the caller's contract).
    let map = &*map;
    let count = map.num_descriptors as usize;
    if count == 0 {
        return Some(Vec::new());
    }
    if map.descriptors.is_null() {
        return None;
    }
    // SAFETY: a non-null array of `count` descriptors, valid for the call (the caller's
    // contract); read only here, nothing of it is kept.
    let descriptors = std::slice::from_raw_parts(map.descriptors, count);
    // SAFETY: each name is null or a string valid for the call (the caller's contract).
    Some(descriptors.iter().map(|d| MemoryRegion::of(d)).collect())
}

#[cfg(test)]
mod tests {
    use std::ffi::{c_void, CString};

    use libretro_sys::{retro_memory_descriptor, retro_memory_map};

    use super::{copy, MemoryRegion};

    fn descriptor(
        flags: u64,
        ptr: *mut c_void,
        start: usize,
        len: usize,
        name: Option<&CString>,
    ) -> retro_memory_descriptor {
        retro_memory_descriptor {
            flags,
            ptr,
            offset: 0,
            start,
            select: 0,
            disconnect: 0,
            len,
            addrspace: name.map_or(std::ptr::null(), |n| n.as_ptr()),
        }
    }

    #[test]
    fn each_descriptor_is_copied_with_its_name_and_the_array_is_not_kept() {
        let mut ram = vec![0u8; 16];
        let name = CString::new("ARM9").unwrap();
        let mut descriptors = vec![
            descriptor(
                1 << 2,
                ram.as_mut_ptr().cast(),
                0x0200_0000,
                16,
                Some(&name),
            ),
            descriptor(0, std::ptr::null_mut(), 0x0300_0000, 0x8000, None),
        ];
        let map = retro_memory_map {
            descriptors: descriptors.as_ptr(),
            num_descriptors: 2,
        };
        // SAFETY: the map, its array and the name live until after the call.
        let regions = unsafe { copy(&map) }.expect("a valid map");
        // The core's array and strings may go once the call returned.
        let ram_at = ram.as_ptr() as usize;
        descriptors.clear();
        drop(name);
        assert_eq!(
            regions,
            [
                MemoryRegion {
                    flags: 1 << 2,
                    ptr: ram_at,
                    offset: 0,
                    start: 0x0200_0000,
                    select: 0,
                    disconnect: 0,
                    len: 16,
                    addrspace: Some("ARM9".into()),
                },
                MemoryRegion {
                    flags: 0,
                    ptr: 0,
                    offset: 0,
                    start: 0x0300_0000,
                    select: 0,
                    disconnect: 0,
                    len: 0x8000,
                    addrspace: None,
                },
            ]
        );
    }

    #[test]
    fn a_null_map_or_a_missing_array_is_refused_and_an_empty_one_is_empty() {
        // SAFETY: null, or maps on the stack whose null array is never read.
        assert_eq!(unsafe { copy(std::ptr::null()) }, None);
        let no_array = retro_memory_map {
            descriptors: std::ptr::null(),
            num_descriptors: 3,
        };
        assert_eq!(unsafe { copy(&no_array) }, None);
        let empty = retro_memory_map {
            descriptors: std::ptr::null(),
            num_descriptors: 0,
        };
        assert_eq!(unsafe { copy(&empty) }, Some(Vec::new()));
    }
}
