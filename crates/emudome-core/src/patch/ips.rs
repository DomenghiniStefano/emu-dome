//! IPS: `PATCH`, then records (3-byte offset, 2-byte size, that many bytes; a size of 0 is a run:
//! 2-byte length, 1 byte to repeat), then `EOF`, then optionally a 3-byte length the result is
//! cut to. Offsets are 24 bits, so IPS reaches 16 MiB; the 32-bit variant (`IPS32`) is not read.
//! No checksums: an IPS patch cannot tell which ROM it was made for.

use super::reader::Reader;
use super::{PatchError, MAX_OUTPUT};

pub(super) const MAGIC: &[u8] = b"PATCH";

/// What a record writes.
enum Payload<'a> {
    /// One byte repeated over the record's length.
    Run(u8),
    Bytes(&'a [u8]),
}

pub(super) fn apply(rom: &[u8], patch: &[u8]) -> Result<Vec<u8>, PatchError> {
    if rom.len() > MAX_OUTPUT {
        return Err(PatchError::TooLarge);
    }
    let mut r = Reader::new(patch);
    if r.bytes(MAGIC.len())? != MAGIC {
        return Err(PatchError::UnknownFormat);
    }
    let mut out = rom.to_vec();
    loop {
        let offset = r.bytes(3)?;
        if offset == b"EOF" {
            break;
        }
        let offset = offset
            .iter()
            .fold(0usize, |n, &b| (n << 8) | usize::from(b));
        let size = r.be::<2>()?;
        let (len, payload) = if size == 0 {
            let run = r.be::<2>()?;
            (run, Payload::Run(r.u8()?))
        } else {
            (size, Payload::Bytes(r.bytes(size)?))
        };
        let end = offset + len;
        if end > MAX_OUTPUT {
            return Err(PatchError::TooLarge);
        }
        if out.len() < end {
            out.resize(end, 0);
        }
        match payload {
            Payload::Run(byte) => out[offset..end].fill(byte),
            Payload::Bytes(data) => out[offset..end].copy_from_slice(data),
        }
    }
    match r.remaining() {
        0 => {}
        3 => {
            let len = r.be::<3>()?;
            out.truncate(len);
        }
        _ => return Err(PatchError::Malformed),
    }
    Ok(out)
}
