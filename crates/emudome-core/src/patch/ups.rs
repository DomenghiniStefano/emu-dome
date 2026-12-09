//! UPS (byuu): `UPS1`, the source and target sizes, then hunks (the number of bytes to skip, then
//! the bytes to XOR into the output up to a 0 byte, which is itself one position), then the CRC-32
//! of the source, of the target and of the patch without its last four bytes. The patch is
//! symmetric (it can also undo itself); only the forward direction is applied: a ROM that is not
//! the source is refused.

use super::reader::{footer, Reader};
use super::{crc32::crc32, Info, PatchError, MAX_OUTPUT};

pub(super) const MAGIC: &[u8] = b"UPS1";

struct Header<'a> {
    source_size: u64,
    target_size: u64,
    source_crc: u32,
    target_crc: u32,
    /// The hunks.
    hunks: Reader<'a>,
}

fn header(patch: &[u8]) -> Result<Header<'_>, PatchError> {
    if !patch.starts_with(MAGIC) {
        return Err(PatchError::UnknownFormat);
    }
    let f = footer(patch)?;
    let mut r = Reader::new(f.body);
    r.bytes(MAGIC.len())?;
    Ok(Header {
        source_size: r.varint()?,
        target_size: r.varint()?,
        source_crc: f.source,
        target_crc: f.target,
        hunks: r,
    })
}

pub(super) fn info(patch: &[u8]) -> Result<Info, PatchError> {
    let h = header(patch)?;
    Ok(Info {
        format: super::Format::Ups,
        source_size: Some(h.source_size),
        target_size: Some(h.target_size),
        source_crc32: Some(h.source_crc),
    })
}

pub(super) fn apply(rom: &[u8], patch: &[u8]) -> Result<Vec<u8>, PatchError> {
    let Header {
        source_size,
        target_size,
        source_crc,
        target_crc,
        mut hunks,
    } = header(patch)?;
    if u64::try_from(rom.len()) != Ok(source_size) {
        return Err(PatchError::WrongSourceSize);
    }
    if crc32(rom) != source_crc {
        return Err(PatchError::SourceChecksum);
    }
    let target_len = usize::try_from(target_size)
        .ok()
        .filter(|n| *n <= MAX_OUTPUT)
        .ok_or(PatchError::TooLarge)?;
    let mut out = vec![0u8; target_len];
    let shared = rom.len().min(target_len);
    out[..shared].copy_from_slice(&rom[..shared]);
    let mut at: usize = 0;
    while hunks.remaining() > 0 {
        let skip = usize::try_from(hunks.varint()?).map_err(|_| PatchError::Malformed)?;
        at = at.checked_add(skip).ok_or(PatchError::Malformed)?;
        loop {
            let x = hunks.u8()?;
            match out.get_mut(at) {
                Some(byte) => *byte ^= x,
                // The 0 that ends the last hunk may sit one past the end; data may not.
                None if x == 0 => {}
                None => return Err(PatchError::Malformed),
            }
            at += 1;
            if x == 0 {
                break;
            }
        }
    }
    if crc32(&out) != target_crc {
        return Err(PatchError::TargetChecksum);
    }
    Ok(out)
}
