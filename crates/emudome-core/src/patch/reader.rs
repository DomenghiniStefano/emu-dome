//! A cursor over a patch file's bytes. Every read is bounds-checked and ends in
//! [`PatchError::Truncated`] instead of a panic: a patch is a file from anywhere.

use super::PatchError;

pub(super) struct Reader<'a> {
    data: &'a [u8],
    pos: usize,
}

impl<'a> Reader<'a> {
    pub(super) fn new(data: &'a [u8]) -> Self {
        Self { data, pos: 0 }
    }

    pub(super) fn remaining(&self) -> usize {
        self.data.len() - self.pos
    }

    pub(super) fn bytes(&mut self, n: usize) -> Result<&'a [u8], PatchError> {
        let end = self.pos.checked_add(n).ok_or(PatchError::Truncated)?;
        let out = self.data.get(self.pos..end).ok_or(PatchError::Truncated)?;
        self.pos = end;
        Ok(out)
    }

    pub(super) fn u8(&mut self) -> Result<u8, PatchError> {
        Ok(self.bytes(1)?[0])
    }

    /// A big-endian number of `N` bytes (IPS).
    pub(super) fn be<const N: usize>(&mut self) -> Result<usize, PatchError> {
        Ok(self
            .bytes(N)?
            .iter()
            .fold(0usize, |n, &b| (n << 8) | usize::from(b)))
    }

    /// The variable-length number of UPS and BPS: seven bits per byte, the last byte has bit 7
    /// set, and each further byte adds one more unit of its own weight so a value has one
    /// spelling only.
    pub(super) fn varint(&mut self) -> Result<u64, PatchError> {
        let mut data: u64 = 0;
        let mut shift: u64 = 1;
        loop {
            let x = self.u8()?;
            let part = u64::from(x & 0x7F)
                .checked_mul(shift)
                .ok_or(PatchError::Malformed)?;
            data = data.checked_add(part).ok_or(PatchError::Malformed)?;
            if x & 0x80 != 0 {
                return Ok(data);
            }
            shift = shift.checked_mul(128).ok_or(PatchError::Malformed)?;
            data = data.checked_add(shift).ok_or(PatchError::Malformed)?;
        }
    }
}

/// The three checksums at the end of a UPS or BPS file (source, target, patch; little-endian),
/// and the patch without them.
pub(super) struct Footer<'a> {
    pub(super) body: &'a [u8],
    pub(super) source: u32,
    pub(super) target: u32,
}

/// Splits the 12-byte footer off `patch` and checks the patch's own CRC (the file but its last
/// four bytes).
pub(super) fn footer(patch: &[u8]) -> Result<Footer<'_>, PatchError> {
    let at = patch.len().checked_sub(12).ok_or(PatchError::Truncated)?;
    let (body, tail) = patch.split_at(at);
    let word = |i: usize| u32::from_le_bytes([tail[i], tail[i + 1], tail[i + 2], tail[i + 3]]);
    if super::crc32::crc32(&patch[..patch.len() - 4]) != word(8) {
        return Err(PatchError::PatchChecksum);
    }
    Ok(Footer {
        body,
        source: word(0),
        target: word(4),
    })
}
