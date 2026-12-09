//! Tests of the patch formats, the patched game and the store. Every ROM and every patch is made
//! here, byte by byte: no ROM and no patch of anyone else's is kept.

use std::path::Path;

use super::crc32::crc32;
use super::store::{self, Found, Link, StoreError};
use super::{
    apply, apply_all, inspect, patched, supported, ApplyError, Format, PatchError, MAX_OUTPUT,
};
use crate::console::ConsoleId;
use crate::core::GameFiles;
use crate::library::identify;
use crate::settings::test_dir::TestDir;
use crate::GameKey;

// ---- Making ROMs and patches ----

/// A GBA-looking ROM (the library accepts it: 0x96 at 0xB2), its bytes from a small generator.
fn gba_rom(len: usize, seed: u8) -> Vec<u8> {
    let mut x = u32::from(seed) + 1;
    let mut rom: Vec<u8> = (0..len)
        .map(|_| {
            x = x.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            (x >> 24) as u8
        })
        .collect();
    rom[0xB2] = 0x96;
    rom
}

fn varint(mut n: u64) -> Vec<u8> {
    let mut out = Vec::new();
    loop {
        let x = (n & 0x7F) as u8;
        n >>= 7;
        if n == 0 {
            out.push(0x80 | x);
            return out;
        }
        out.push(x);
        n -= 1;
    }
}

/// An IPS file: records (offset, bytes), runs (offset, length, byte), an optional truncation.
fn ips(records: &[(usize, &[u8])], runs: &[(usize, u16, u8)], truncate: Option<usize>) -> Vec<u8> {
    let be24 = |n: usize| [(n >> 16) as u8, (n >> 8) as u8, n as u8];
    let mut p = b"PATCH".to_vec();
    for (offset, data) in records {
        p.extend(be24(*offset));
        p.extend((data.len() as u16).to_be_bytes());
        p.extend(*data);
    }
    for (offset, len, byte) in runs {
        p.extend(be24(*offset));
        p.extend([0, 0]);
        p.extend(len.to_be_bytes());
        p.push(*byte);
    }
    p.extend(b"EOF");
    if let Some(len) = truncate {
        p.extend(be24(len));
    }
    p
}

/// The footer of a UPS or BPS file: the source's and the target's CRC-32 given, then the patch's
/// own over everything before it.
fn seal(mut body: Vec<u8>, source_crc: u32, target_crc: u32) -> Vec<u8> {
    body.extend(source_crc.to_le_bytes());
    body.extend(target_crc.to_le_bytes());
    let own = crc32(&body);
    body.extend(own.to_le_bytes());
    body
}

/// A UPS file that turns `source` into `target`.
fn ups(source: &[u8], target: &[u8]) -> Vec<u8> {
    let mut p = b"UPS1".to_vec();
    p.extend(varint(source.len() as u64));
    p.extend(varint(target.len() as u64));
    let at = |i: usize| source.get(i).copied().unwrap_or(0);
    let (mut i, mut last) = (0, 0);
    while i < target.len() {
        if at(i) == target[i] {
            i += 1;
            continue;
        }
        p.extend(varint((i - last) as u64));
        while i < target.len() && at(i) != target[i] {
            p.push(at(i) ^ target[i]);
            i += 1;
        }
        // The 0 that ends the hunk takes one position.
        p.push(0);
        i += 1;
        last = i;
    }
    seal(p, crc32(source), crc32(target))
}

/// What a BPS action does.
enum Act<'a> {
    SourceRead(usize),
    TargetRead(&'a [u8]),
    /// Length and the signed move of the source cursor.
    SourceCopy(usize, i64),
    /// Length and the signed move of the target cursor.
    TargetCopy(usize, i64),
}

fn bps_head(source: &[u8], target_len: usize, metadata: &[u8]) -> Vec<u8> {
    let mut p = b"BPS1".to_vec();
    p.extend(varint(source.len() as u64));
    p.extend(varint(target_len as u64));
    p.extend(varint(metadata.len() as u64));
    p.extend(metadata);
    p
}

fn act(p: &mut Vec<u8>, len: usize, kind: u64) {
    p.extend(varint((((len - 1) as u64) << 2) | kind));
}

fn signed(p: &mut Vec<u8>, delta: i64) {
    p.extend(varint((delta.unsigned_abs() << 1) | u64::from(delta < 0)));
}

/// A BPS file made of `acts`, sealed for `source` and `target`.
fn bps(source: &[u8], target: &[u8], metadata: &[u8], acts: &[Act]) -> Vec<u8> {
    let mut p = bps_head(source, target.len(), metadata);
    for a in acts {
        match a {
            Act::SourceRead(len) => act(&mut p, *len, 0),
            Act::TargetRead(data) => {
                act(&mut p, data.len(), 1);
                p.extend(*data);
            }
            Act::SourceCopy(len, delta) => {
                act(&mut p, *len, 2);
                signed(&mut p, *delta);
            }
            Act::TargetCopy(len, delta) => {
                act(&mut p, *len, 3);
                signed(&mut p, *delta);
            }
        }
    }
    seal(p, crc32(source), crc32(target))
}

/// A BPS file that writes `target` whole with TargetRead.
fn bps_whole(source: &[u8], target: &[u8]) -> Vec<u8> {
    bps(source, target, b"", &[Act::TargetRead(target)])
}

// ---- IPS ----

#[test]
fn an_ips_patch_writes_its_records_runs_and_grows_the_rom() {
    let rom = vec![0u8; 16];
    let patch = ips(&[(2, &[1, 2, 3])], &[(10, 4, 9)], None);
    let mut want = rom.clone();
    want[2..5].copy_from_slice(&[1, 2, 3]);
    want[10..14].fill(9);
    assert_eq!(apply(&rom, &patch).unwrap(), want);
    // A record past the end grows the ROM, the gap is zeros.
    let grown = apply(&rom, &ips(&[(20, &[7])], &[], None)).unwrap();
    assert_eq!(grown.len(), 21);
    assert!(grown[16..20].iter().all(|b| *b == 0) && grown[20] == 7);
}

#[test]
fn an_ips_patch_can_cut_the_rom_to_a_length() {
    let rom = vec![5u8; 16];
    let out = apply(&rom, &ips(&[(0, &[1])], &[], Some(4))).unwrap();
    assert_eq!(out, [1, 5, 5, 5]);
    // A length past the end changes nothing.
    assert_eq!(apply(&rom, &ips(&[], &[], Some(99))).unwrap().len(), 16);
}

#[test]
fn an_ips_patch_without_its_end_or_with_trailing_bytes_is_refused() {
    let rom = vec![0u8; 16];
    let good = ips(&[(2, &[1, 2, 3])], &[], None);
    assert_eq!(
        apply(&rom, &good[..good.len() - 3]),
        Err(PatchError::Truncated)
    );
    let mut trailing = good.clone();
    trailing.extend([1, 2]);
    assert_eq!(apply(&rom, &trailing), Err(PatchError::Malformed));
}

// ---- UPS ----

#[test]
fn a_ups_patch_turns_the_source_into_the_target() {
    let source = gba_rom(0x400, 1);
    let mut target = source.clone();
    target[0x10] ^= 0xFF;
    target[0x11] ^= 0x01;
    target[0x3FF] ^= 0x80;
    assert_eq!(apply(&source, &ups(&source, &target)).unwrap(), target);
}

#[test]
fn a_ups_patch_can_grow_and_shrink_the_rom() {
    let source = gba_rom(0x300, 2);
    let mut bigger = source.clone();
    bigger.extend((0..0x80).map(|i| i as u8 | 1));
    assert_eq!(apply(&source, &ups(&source, &bigger)).unwrap(), bigger);
    let smaller = source[..0x100].to_vec();
    assert_eq!(apply(&source, &ups(&source, &smaller)).unwrap(), smaller);
}

#[test]
fn a_ups_patch_for_another_rom_is_refused() {
    let source = gba_rom(0x400, 1);
    let mut target = source.clone();
    target[0x20] ^= 0x55;
    let patch = ups(&source, &target);
    let mut other = source.clone();
    other[0x300] ^= 1;
    assert_eq!(apply(&other, &patch), Err(PatchError::SourceChecksum));
    assert_eq!(
        apply(&source[..0x3FF], &patch),
        Err(PatchError::WrongSourceSize)
    );
}

#[test]
fn a_ups_patch_with_a_wrong_target_or_a_damaged_body_is_refused() {
    let source = gba_rom(0x400, 1);
    let mut target = source.clone();
    target[0x20] ^= 0x55;
    // The patch is whole, but promises another result.
    let mut body = ups(&source, &target);
    body.truncate(body.len() - 12);
    let lying = seal(body, crc32(&source), crc32(&target) ^ 1);
    assert_eq!(apply(&source, &lying), Err(PatchError::TargetChecksum));
    // A flipped byte: the patch's own CRC says so.
    let mut damaged = ups(&source, &target);
    damaged[8] ^= 0x01;
    assert_eq!(apply(&source, &damaged), Err(PatchError::PatchChecksum));
}

#[test]
fn a_ups_patch_with_impossible_fields_is_refused_not_trusted() {
    let source = gba_rom(0x200, 1);
    let crc = crc32(&source);
    // A target of a terabyte.
    let mut huge = b"UPS1".to_vec();
    huge.extend(varint(source.len() as u64));
    huge.extend(varint(1 << 40));
    assert_eq!(
        apply(&source, &seal(huge, crc, 0)),
        Err(PatchError::TooLarge)
    );
    // A number that never ends before overflowing.
    let mut endless = b"UPS1".to_vec();
    endless.extend([0u8; 12]);
    assert_eq!(
        apply(&source, &seal(endless, crc, 0)),
        Err(PatchError::Malformed)
    );
    // A hunk that XORs past the target.
    let mut past = b"UPS1".to_vec();
    past.extend(varint(source.len() as u64));
    past.extend(varint(source.len() as u64));
    past.extend(varint(source.len() as u64 - 1));
    past.extend([5, 5, 0]);
    assert_eq!(
        apply(&source, &seal(past, crc, 0)),
        Err(PatchError::Malformed)
    );
    // A hunk with no ending 0.
    let mut open = b"UPS1".to_vec();
    open.extend(varint(source.len() as u64));
    open.extend(varint(source.len() as u64));
    open.extend(varint(0));
    open.extend([5, 5]);
    assert_eq!(
        apply(&source, &seal(open, crc, 0)),
        Err(PatchError::Truncated)
    );
}

// ---- BPS ----

#[test]
fn a_bps_patch_uses_all_four_actions() {
    let source: Vec<u8> = (10..26).collect();
    // Each action, with what it must write done by hand next to it.
    let mut want: Vec<u8> = Vec::new();
    let mut acts = Vec::new();
    // SourceRead: the source where the output is.
    acts.push(Act::SourceRead(4));
    want.extend(&source[0..4]);
    // TargetRead: bytes of the patch.
    acts.push(Act::TargetRead(&[99, 98]));
    want.extend([99, 98]);
    // SourceCopy forward from the start (cursor 0 + 8), then back (11 - 9 = 2).
    acts.push(Act::SourceCopy(3, 8));
    want.extend(&source[8..11]);
    // TargetCopy of what is written: cursor 0 + 2.
    acts.push(Act::TargetCopy(4, 2));
    for i in 0..4 {
        want.push(want[2 + i]);
    }
    acts.push(Act::SourceCopy(2, -9));
    want.extend(&source[2..4]);
    // The target cursor is at 6: back by 4 is 2.
    acts.push(Act::TargetCopy(3, -4));
    for i in 0..3 {
        want.push(want[2 + i]);
    }
    // The cursor is at 5 and 18 bytes are written: a run from 17 reads bytes it has just made.
    assert_eq!(want.len(), 18);
    acts.push(Act::TargetCopy(5, 12));
    for i in 0..5 {
        want.push(want[17 + i]);
    }
    let patch = bps(&source, &want, b"made in a test", &acts);
    assert_eq!(apply(&source, &patch).unwrap(), want);
}

#[test]
fn a_bps_patch_reads_the_source_where_the_output_is() {
    let source = gba_rom(0x200, 3);
    let mut target = source.clone();
    target[0x80..0x84].copy_from_slice(&[1, 2, 3, 4]);
    let acts = [
        Act::SourceRead(0x80),
        Act::TargetRead(&[1, 2, 3, 4]),
        Act::SourceRead(0x200 - 0x84),
    ];
    assert_eq!(
        apply(&source, &bps(&source, &target, b"", &acts)).unwrap(),
        target
    );
}

#[test]
fn a_bps_patch_for_another_rom_is_refused() {
    let source = gba_rom(0x200, 3);
    let target = gba_rom(0x220, 4);
    let patch = bps_whole(&source, &target);
    assert_eq!(apply(&source, &patch).unwrap(), target);
    let mut other = source.clone();
    other[5] ^= 1;
    assert_eq!(apply(&other, &patch), Err(PatchError::SourceChecksum));
    assert_eq!(
        apply(&source[..0x100], &patch),
        Err(PatchError::WrongSourceSize)
    );
}

#[test]
fn a_bps_patch_with_a_wrong_target_or_a_damaged_body_is_refused() {
    let source = gba_rom(0x200, 3);
    let target = gba_rom(0x220, 4);
    let mut body = bps_whole(&source, &target);
    body.truncate(body.len() - 12);
    let lying = seal(body, crc32(&source), crc32(&target) ^ 1);
    assert_eq!(apply(&source, &lying), Err(PatchError::TargetChecksum));
    let mut damaged = bps_whole(&source, &target);
    damaged[20] ^= 0x10;
    assert_eq!(apply(&source, &damaged), Err(PatchError::PatchChecksum));
}

#[test]
fn a_bps_patch_with_impossible_actions_is_refused_not_trusted() {
    let source = gba_rom(0x200, 3);
    let crc = crc32(&source);
    let sealed = |p: Vec<u8>| seal(p, crc, 0);
    // A target of a terabyte.
    let huge = bps_head(&source, 1 << 40, b"");
    assert_eq!(apply(&source, &sealed(huge)), Err(PatchError::TooLarge));
    // A source read past the end of the source.
    let mut past = bps_head(&source, 0x300, b"");
    act(&mut past, 0x300, 0);
    assert_eq!(apply(&source, &sealed(past)), Err(PatchError::Malformed));
    // An action longer than what is left of the target.
    let mut long = bps_head(&source, 4, b"");
    act(&mut long, 5, 0);
    assert_eq!(apply(&source, &sealed(long)), Err(PatchError::Malformed));
    // A copy of the target that starts where nothing is written yet.
    let mut unwritten = bps_head(&source, 8, b"");
    act(&mut unwritten, 4, 1);
    unwritten.extend([1, 2, 3, 4]);
    act(&mut unwritten, 4, 3);
    signed(&mut unwritten, 4);
    assert_eq!(
        apply(&source, &sealed(unwritten)),
        Err(PatchError::Malformed)
    );
    // A copy of the source from before its start.
    let mut before = bps_head(&source, 4, b"");
    act(&mut before, 4, 2);
    signed(&mut before, -1);
    assert_eq!(apply(&source, &sealed(before)), Err(PatchError::Malformed));
    // A copy of the source past its end.
    let mut after = bps_head(&source, 4, b"");
    act(&mut after, 4, 2);
    signed(&mut after, 0x1FE);
    assert_eq!(apply(&source, &sealed(after)), Err(PatchError::Malformed));
    // Actions left after the target is full.
    let mut extra = bps_head(&source, 2, b"");
    act(&mut extra, 2, 1);
    extra.extend([1, 2]);
    act(&mut extra, 1, 1);
    extra.push(3);
    assert_eq!(apply(&source, &sealed(extra)), Err(PatchError::Malformed));
    // Actions that stop before the target is full.
    let mut short = bps_head(&source, 4, b"");
    act(&mut short, 2, 1);
    short.extend([1, 2]);
    assert_eq!(apply(&source, &sealed(short)), Err(PatchError::Truncated));
    // A metadata block longer than the file, and a number that overflows.
    let mut meta = b"BPS1".to_vec();
    meta.extend(varint(source.len() as u64));
    meta.extend(varint(4));
    meta.extend(varint(1 << 30));
    assert_eq!(apply(&source, &sealed(meta)), Err(PatchError::Truncated));
    let mut endless = b"BPS1".to_vec();
    endless.extend([0u8; 12]);
    assert_eq!(apply(&source, &sealed(endless)), Err(PatchError::Malformed));
}

// ---- Any patch ----

#[test]
fn a_patch_cut_at_any_length_is_refused_and_never_panics() {
    let source = gba_rom(0x100, 5);
    let mut target = source.clone();
    target[0x10] ^= 0x3C;
    target.extend([1, 2, 3]);
    let patches = [
        ips(&[(2, &[1, 2, 3])], &[(10, 4, 9)], Some(0x80)),
        ups(&source, &target),
        bps_whole(&source, &target),
    ];
    for patch in &patches {
        assert!(apply(&source, patch).is_ok());
        for len in 0..patch.len() {
            let cut = &patch[..len];
            // The truncation record of IPS is optional: cutting it off leaves a whole patch.
            if len == patch.len() - 3 && Format::of(patch) == Some(Format::Ips) {
                continue;
            }
            assert!(
                apply(&source, cut).is_err(),
                "{:?} cut at {len}",
                Format::of(patch)
            );
            assert!(inspect(cut).is_err() || Format::of(cut) == Some(Format::Ips));
        }
    }
}

#[test]
fn a_patch_with_any_byte_changed_never_panics() {
    let source = gba_rom(0x100, 5);
    let mut target = source.clone();
    target[0x10] ^= 0x3C;
    target.extend([1, 2, 3]);
    for patch in [
        ips(&[(2, &[1, 2, 3])], &[(10, 4, 9)], Some(0x80)),
        ups(&source, &target),
        bps(
            &source,
            &target,
            b"m",
            &[Act::SourceRead(0x10), Act::TargetRead(&target[0x10..])],
        ),
    ] {
        for at in 0..patch.len() {
            for flip in [0x01u8, 0x80, 0xFF] {
                let mut bad = patch.clone();
                bad[at] ^= flip;
                // Whatever it answers, it answers.
                let _ = apply(&source, &bad);
                let _ = inspect(&bad);
            }
        }
    }
}

#[test]
fn what_is_not_a_patch_is_refused() {
    let rom = gba_rom(0x100, 1);
    assert_eq!(apply(&rom, b""), Err(PatchError::UnknownFormat));
    assert_eq!(apply(&rom, b"PAT"), Err(PatchError::UnknownFormat));
    assert_eq!(apply(&rom, b"IPS32EEOF"), Err(PatchError::UnknownFormat));
    assert_eq!(apply(&rom, &rom), Err(PatchError::UnknownFormat));
    assert_eq!(inspect(b"zip"), Err(PatchError::UnknownFormat));
}

#[test]
fn the_format_is_read_from_the_first_bytes() {
    let s = gba_rom(0x100, 1);
    assert_eq!(Format::of(&ips(&[], &[], None)), Some(Format::Ips));
    assert_eq!(Format::of(&ups(&s, &s)), Some(Format::Ups));
    assert_eq!(Format::of(&bps_whole(&s, &s)), Some(Format::Bps));
    assert_eq!(Format::of(b"nope"), None);
}

#[test]
fn a_patch_says_which_rom_it_was_made_for() {
    let source = gba_rom(0x200, 3);
    let target = gba_rom(0x220, 4);
    for patch in [ups(&source, &target), bps_whole(&source, &target)] {
        let info = inspect(&patch).unwrap();
        assert_eq!(info.source_size, Some(0x200));
        assert_eq!(info.target_size, Some(0x220));
        assert_eq!(info.source_crc32, Some(crc32(&source)));
    }
    let info = inspect(&ips(&[(0, &[1])], &[], None)).unwrap();
    assert_eq!(info.format, Format::Ips);
    assert_eq!(info.source_crc32, None);
    // A patch that is damaged does not inspect.
    assert_eq!(
        inspect(&ips(&[(0, &[1])], &[], None)[..8]),
        Err(PatchError::Truncated)
    );
}

#[test]
fn patches_apply_in_order_each_to_the_result_of_the_one_before() {
    let a = gba_rom(0x100, 1);
    let mut b = a.clone();
    b[0x20] ^= 0xFF;
    let mut c = b.clone();
    c[0x30] ^= 0xFF;
    // The second patch only fits what the first one made.
    let first = ups(&a, &b);
    let second = bps_whole(&b, &c);
    assert_eq!(apply_all(&a, &[first.clone(), second.clone()]).unwrap(), c);
    assert_eq!(
        apply_all(&a, &[second, first]).unwrap_err(),
        (0, PatchError::SourceChecksum)
    );
    // No patch: the ROM.
    assert_eq!(apply_all::<Vec<u8>>(&a, &[]).unwrap(), a);
}

#[test]
fn the_size_a_patch_may_make_is_the_biggest_ds_cartridge() {
    assert_eq!(MAX_OUTPUT, 512 * 1024 * 1024);
}

#[test]
fn a_declared_size_past_the_limit_is_refused_before_anything_is_allocated() {
    let source = gba_rom(0x200, 3);
    let crc = crc32(&source);
    for size in [MAX_OUTPUT as u64 + 1, 1 << 60, u64::MAX] {
        let mut u = b"UPS1".to_vec();
        u.extend(varint(source.len() as u64));
        u.extend(varint(size));
        assert_eq!(
            apply(&source, &seal(u, crc, 0)),
            Err(PatchError::TooLarge),
            "ups {size}"
        );
        let mut b = b"BPS1".to_vec();
        b.extend(varint(source.len() as u64));
        b.extend(varint(size));
        b.extend(varint(0));
        assert_eq!(
            apply(&source, &seal(b, crc, 0)),
            Err(PatchError::TooLarge),
            "bps {size}"
        );
    }
}

#[test]
fn the_3ds_takes_no_patches() {
    assert!(!supported(ConsoleId::N3ds));
    for console in [
        ConsoleId::Gb,
        ConsoleId::Gbc,
        ConsoleId::Gba,
        ConsoleId::Nds,
    ] {
        assert!(supported(console));
    }
}

// ---- The patched game ----

#[test]
fn a_patched_game_has_the_identity_of_its_patched_content() {
    let rom = gba_rom(0x400, 7);
    let mut hack = rom.clone();
    hack[0x200] ^= 0xFF;
    let made = patched(Path::new("Game.gba"), &rom, &[ups(&rom, &hack)]).unwrap();
    assert_eq!(made.rom, hack);
    // The key is the library's own for these bytes, not the original's.
    let dir = TestDir::new("patched-identity");
    let file = dir.path("Game.gba");
    std::fs::write(&file, &hack).unwrap();
    let from_file = identify(&file).unwrap();
    assert_eq!(made.identity.id, from_file.id);
    assert_eq!(made.identity.title, from_file.title);
    let original_file = dir.path("Original.gba");
    std::fs::write(&original_file, &rom).unwrap();
    let original = identify(&original_file).unwrap();
    assert_ne!(made.identity.id, original.id);
    assert_eq!(made.original, original.id);
    assert_eq!(made.identity.console, ConsoleId::Gba);
}

#[test]
fn two_patches_in_a_row_make_one_game_and_another_order_another_or_none() {
    let a = gba_rom(0x400, 7);
    let mut b = a.clone();
    b[0x100] ^= 0xFF;
    let mut c = b.clone();
    c[0x108] ^= 0x0F;
    let both = patched(
        Path::new("g.gba"),
        &a,
        &[ips(&[(0x100, &[b[0x100]])], &[], None), ups(&b, &c)],
    )
    .unwrap();
    assert_eq!(both.rom, c);
    let one = patched(
        Path::new("g.gba"),
        &a,
        &[ips(&[(0x100, &[b[0x100]])], &[], None)],
    )
    .unwrap();
    assert_ne!(both.identity.id, one.identity.id);
    assert_eq!(both.original, one.original);
    // The second patch is for the first one's result, not for the original.
    let wrong = patched(Path::new("g.gba"), &a, &[ups(&b, &c)]);
    assert!(matches!(
        wrong,
        Err(ApplyError::Patch {
            index: 0,
            error: PatchError::SourceChecksum
        })
    ));
}

#[test]
fn a_game_is_not_patched_when_it_cannot_be() {
    let rom = gba_rom(0x400, 7);
    let mut hack = rom.clone();
    hack[0x200] ^= 0xFF;
    let patch = ups(&rom, &hack);
    // The 3DS takes no patches, whatever the file is.
    assert!(matches!(
        patched(Path::new("g.3ds"), &rom, &[&patch]),
        Err(ApplyError::Unsupported(ConsoleId::N3ds))
    ));
    assert!(matches!(
        patched(Path::new("g.gba"), &rom, &[] as &[Vec<u8>]),
        Err(ApplyError::NoPatches)
    ));
    assert!(matches!(
        patched(Path::new("g.txt"), &rom, &[&patch]),
        Err(ApplyError::OriginalNotAGame(_))
    ));
    let mut not_gba = rom.clone();
    not_gba[0xB2] = 0;
    assert!(matches!(
        patched(Path::new("g.gba"), &not_gba, &[&patch]),
        Err(ApplyError::OriginalNotAGame(_))
    ));
    // A patch that leaves the ROM as it is makes no other game.
    assert!(matches!(
        patched(
            Path::new("g.gba"),
            &rom,
            &[ips(&[(0x10, &[rom[0x10]])], &[], None)]
        ),
        Err(ApplyError::Unchanged)
    ));
    // A patch that breaks what the library needs of a GBA ROM.
    assert!(matches!(
        patched(Path::new("g.gba"), &rom, &[ips(&[(0xB2, &[0])], &[], None)]),
        Err(ApplyError::PatchedNotAGame(_))
    ));
}

// ---- The store ----

fn files(dir: &TestDir) -> GameFiles {
    GameFiles::new(&dir.path("saves"), &GameKey::parse("gba:1a").unwrap())
}

fn small_patches() -> (Vec<u8>, Vec<u8>) {
    (
        ips(&[(0, &[1])], &[], None),
        ips(&[(4, &[2, 2])], &[], None),
    )
}

#[test]
fn added_patches_are_listed_in_order_kept_as_files_and_read_back() {
    let dir = TestDir::new("patch-store");
    let files = files(&dir);
    assert!(matches!(store::read(&files), Found::Missing));
    assert!(store::load(&files).unwrap().is_empty());
    let (a, b) = small_patches();
    let list = store::add(&files, "C:\\Hacks\\Fire Red Plus.ips", &a).unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0].name, "Fire Red Plus.ips");
    assert_eq!(list[0].format, Format::Ips);
    let list = store::add(&files, "second", &b).unwrap();
    assert_eq!(list.len(), 2);
    assert_eq!(list[1].name, "second");
    assert!(matches!(store::read(&files), Found::Patches(l) if l == list));
    assert_eq!(store::load(&files).unwrap(), [a.clone(), b]);
    // Each patch is a file in the game's own folder, named by its content.
    let path = files.patch_file(&list[0].file);
    assert!(path.starts_with(files.dir()));
    assert_eq!(std::fs::read(path).unwrap(), a);
    assert!(dir
        .read("saves/gba/1a/patches.json")
        .contains("\"$schema\": 1"));
}

#[test]
fn a_patch_is_added_once_and_only_when_it_is_a_patch() {
    let dir = TestDir::new("patch-store-refused");
    let files = files(&dir);
    let (a, _) = small_patches();
    store::add(&files, "a.ips", &a).unwrap();
    assert!(matches!(
        store::add(&files, "again.ips", &a),
        Err(StoreError::AlreadyAdded)
    ));
    assert!(matches!(
        store::add(&files, "x.zip", b"not a patch"),
        Err(StoreError::Patch(PatchError::UnknownFormat))
    ));
    // A UPS file with a damaged body does not get in.
    let rom = gba_rom(0x100, 1);
    let mut damaged = ups(&rom, &gba_rom(0x100, 2));
    damaged[7] ^= 1;
    assert!(matches!(
        store::add(&files, "bad.ups", &damaged),
        Err(StoreError::Patch(PatchError::PatchChecksum))
    ));
    assert!(matches!(store::read(&files), Found::Patches(l) if l.len() == 1));
}

#[test]
fn a_removed_patch_leaves_the_list_and_its_file_goes() {
    let dir = TestDir::new("patch-store-remove");
    let files = files(&dir);
    let (a, b) = small_patches();
    let first = store::add(&files, "a", &a).unwrap()[0].file.clone();
    let second = store::add(&files, "b", &b).unwrap()[1].file.clone();
    let list = store::remove(&files, &first).unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0].file, second);
    assert!(!files.patch_file(&first).exists());
    assert!(files.patch_file(&second).exists());
    assert!(matches!(
        store::remove(&files, &first),
        Err(StoreError::NotInList)
    ));
    assert_eq!(store::load(&files).unwrap(), [b]);
}

#[test]
fn the_order_of_the_patches_can_change_but_not_their_number() {
    let dir = TestDir::new("patch-store-order");
    let files = files(&dir);
    let (a, b) = small_patches();
    let first = store::add(&files, "a", &a).unwrap()[0].file.clone();
    let second = store::add(&files, "b", &b).unwrap()[1].file.clone();
    let list = store::reorder(&files, &[second.clone(), first.clone()]).unwrap();
    assert_eq!([&list[0].file, &list[1].file], [&second, &first]);
    assert_eq!(store::load(&files).unwrap(), [b, a]);
    for bad in [
        vec![first.clone()],
        vec![first.clone(), first.clone()],
        vec![first.clone(), second.clone(), second.clone()],
        vec![first.clone(), "other.ips".to_owned()],
    ] {
        assert!(matches!(
            store::reorder(&files, &bad),
            Err(StoreError::NotThePatches)
        ));
    }
    assert!(matches!(store::read(&files), Found::Patches(l) if l == list));
}

#[test]
fn an_unreadable_list_is_never_written_over() {
    let dir = TestDir::new("patch-store-unreadable");
    let files = files(&dir);
    let (a, _) = small_patches();
    let hash = "0123456789abcdef0123456789abcdef01234567";
    let named = |file: &str| {
        format!(r#"{{"$schema":1,"patches":[{{"file":"{file}","name":"x","format":"ips"}}]}}"#)
    };
    for text in [
        "not json".to_owned(),
        r#"{"$schema":2,"patches":[]}"#.to_owned(),
        r#"{"patches":3}"#.to_owned(),
        // A file name that is not one of ours is never joined to the folder.
        named("../../outside.ips"),
        named("..\\outside.ips"),
        named(&format!("{hash}.ups")),
        named(&format!("{}.ips", hash.to_uppercase())),
    ] {
        dir.write("saves/gba/1a/patches.json", &text);
        assert!(
            matches!(store::read(&files), Found::Unreadable(_)),
            "{text}"
        );
        assert!(matches!(
            store::add(&files, "a.ips", &a),
            Err(StoreError::Unreadable(_))
        ));
        assert!(matches!(
            store::remove(&files, "x"),
            Err(StoreError::Unreadable(_))
        ));
        assert!(matches!(
            store::reorder(&files, &[]),
            Err(StoreError::Unreadable(_))
        ));
        assert!(matches!(
            store::load(&files),
            Err(StoreError::Unreadable(_))
        ));
        assert_eq!(dir.read("saves/gba/1a/patches.json"), text);
    }
    // The patch file was not written either: the list is written after it, and only if it reads.
    assert!(!files.dir().join("patches").exists());
}

#[test]
fn a_patch_file_that_went_missing_is_an_error_not_a_game_opened_without_it() {
    let dir = TestDir::new("patch-store-missing");
    let files = files(&dir);
    let (a, _) = small_patches();
    let list = store::add(&files, "a", &a).unwrap();
    std::fs::remove_file(files.patch_file(&list[0].file)).unwrap();
    assert!(matches!(store::load(&files), Err(StoreError::Io(_))));
    // The list is still there, and the entry can still be taken out.
    assert!(store::remove(&files, &list[0].file).unwrap().is_empty());
}

#[test]
fn a_patch_larger_than_the_limit_is_refused_before_it_is_read() {
    assert_eq!(super::MAX_PATCH_BYTES, 64 * 1024 * 1024);
    let dir = TestDir::new("patch-store-big");
    let files = files(&dir);
    let (a, _) = small_patches();
    let list = store::add(&files, "a", &a).unwrap();
    // A file that came through the sync, grown past the limit: not read.
    let file = std::fs::OpenOptions::new()
        .write(true)
        .open(files.patch_file(&list[0].file))
        .unwrap();
    file.set_len(super::MAX_PATCH_BYTES + 1).unwrap();
    drop(file);
    assert!(matches!(store::load(&files), Err(StoreError::TooLarge)));
}

#[test]
fn the_link_to_the_original_is_kept_in_the_patched_games_own_folder() {
    let dir = TestDir::new("patch-link");
    let patched_files = GameFiles::new(&dir.path("saves"), &GameKey::parse("gba:bb").unwrap());
    let original = GameKey::parse("gba:aa").unwrap();
    assert!(matches!(store::read_link(&patched_files), Link::Missing));
    store::write_link(&patched_files, &original).unwrap();
    assert!(matches!(store::read_link(&patched_files), Link::Original(k) if k == original));
    assert!(dir
        .read("saves/gba/bb/patched-from.json")
        .contains("\"original\": \"gba:aa\""));
    // Nothing of the patched game is under the original's key.
    assert!(!dir.path("saves/gba/aa").exists());
}

#[test]
fn an_unreadable_link_is_left_as_it_is() {
    let dir = TestDir::new("patch-link-unreadable");
    let files = GameFiles::new(&dir.path("saves"), &GameKey::parse("gba:bb").unwrap());
    let original = GameKey::parse("gba:aa").unwrap();
    for text in [
        "not json",
        r#"{"$schema":2,"original":"gba:aa"}"#,
        r#"{"$schema":1,"original":"not a key"}"#,
    ] {
        dir.write("saves/gba/bb/patched-from.json", text);
        assert!(
            matches!(store::read_link(&files), Link::Unreadable(_)),
            "{text}"
        );
        assert!(store::write_link(&files, &original).is_err());
        assert_eq!(dir.read("saves/gba/bb/patched-from.json"), text);
    }
}
