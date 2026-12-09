//! BPS (byuu): `BPS1`, the source size, the target size, a metadata block (skipped), then actions
//! until the footer: SourceRead (the source's bytes at the output's position), TargetRead (bytes
//! from the patch), SourceCopy and TargetCopy (a run from the source, or from what is already
//! written, at a signed offset relative to the last one of the kind), then the CRC-32 of the
//! source, of the target and of the patch without its last four bytes. A ROM that is not the
//! source is refused.

use super::reader::{footer, Reader};
use super::{crc32::crc32, Info, PatchError, MAX_OUTPUT};

pub(super) const MAGIC: &[u8] = b"BPS1";

struct Header<'a> {
    source_size: u64,
    target_size: u64,
    source_crc: u32,
    target_crc: u32,
    /// The actions.
    actions: Reader<'a>,
}

fn header(patch: &[u8]) -> Result<Header<'_>, PatchError> {
    if !patch.starts_with(MAGIC) {
        return Err(PatchError::UnknownFormat);
    }
    let f = footer(patch)?;
    let mut r = Reader::new(f.body);
    r.bytes(MAGIC.len())?;
    let source_size = r.varint()?;
    let target_size = r.varint()?;
    let metadata = usize::try_from(r.varint()?).map_err(|_| PatchError::Truncated)?;
    r.bytes(metadata)?;
    Ok(Header {
        source_size,
        target_size,
        source_crc: f.source,
        target_crc: f.target,
        actions: r,
    })
}

pub(super) fn info(patch: &[u8]) -> Result<Info, PatchError> {
    let h = header(patch)?;
    Ok(Info {
        format: super::Format::Bps,
        source_size: Some(h.source_size),
        target_size: Some(h.target_size),
        source_crc32: Some(h.source_crc),
    })
}

/// `base` moved by `delta` backwards or forwards, `None` when it leaves `0..=usize::MAX`.
fn moved(base: usize, delta: u64, subtract: bool) -> Option<usize> {
    let delta = usize::try_from(delta).ok()?;
    if subtract {
        base.checked_sub(delta)
    } else {
        base.checked_add(delta)
    }
}

pub(super) fn apply(rom: &[u8], patch: &[u8]) -> Result<Vec<u8>, PatchError> {
    let Header {
        source_size,
        target_size,
        source_crc,
        target_crc,
        mut actions,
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
    let mut written: usize = 0;
    let mut source_at: usize = 0;
    let mut target_at: usize = 0;
    while written < target_len {
        let action = actions.varint()?;
        let len = usize::try_from((action >> 2) + 1).map_err(|_| PatchError::Malformed)?;
        let end = written.checked_add(len).ok_or(PatchError::Malformed)?;
        if end > target_len {
            return Err(PatchError::Malformed);
        }
        match action & 3 {
            // SourceRead
            0 => {
                let from = rom.get(written..end).ok_or(PatchError::Malformed)?;
                out[written..end].copy_from_slice(from);
            }
            // TargetRead
            1 => out[written..end].copy_from_slice(actions.bytes(len)?),
            // SourceCopy, TargetCopy
            kind => {
                let d = actions.varint()?;
                let cursor = if kind == 2 {
                    &mut source_at
                } else {
                    &mut target_at
                };
                *cursor = moved(*cursor, d >> 1, d & 1 != 0).ok_or(PatchError::Malformed)?;
                let from = *cursor;
                let from_end = from.checked_add(len).ok_or(PatchError::Malformed)?;
                if kind == 2 {
                    let run = rom.get(from..from_end).ok_or(PatchError::Malformed)?;
                    out[written..end].copy_from_slice(run);
                } else {
                    // Only what is already written can be copied; a run may overlap itself.
                    if from >= written {
                        return Err(PatchError::Malformed);
                    }
                    for i in 0..len {
                        out[written + i] = out[from + i];
                    }
                }
                *cursor = from_end;
            }
        }
        written = end;
    }
    if actions.remaining() != 0 {
        return Err(PatchError::Malformed);
    }
    if crc32(&out) != target_crc {
        return Err(PatchError::TargetChecksum);
    }
    Ok(out)
}
