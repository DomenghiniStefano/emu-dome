//! Library tests, on synthetic ROMs built here byte by byte (never real games).

use std::fs;
use std::path::{Path, PathBuf};

use sha1::{Digest, Sha1};

use super::{
    console_of_extension, core_of, cover_colour, identify, identify_cached, open_extensions,
    read_icon, region, scan, CoverKind, DevicePlays, Library, OtherDevices, PlayedGame, Region,
    ScanInput,
};
use crate::settings::test_dir::TestDir;
use crate::settings::ConsoleId;
use crate::{ErrorCode, GameKey};

// ---- Synthetic ROMs ----

fn put(rom: &mut [u8], at: usize, bytes: &[u8]) {
    rom[at..at + bytes.len()].copy_from_slice(bytes);
}

fn put_utf16(rom: &mut [u8], at: usize, text: &str) {
    for (i, unit) in text.encode_utf16().enumerate() {
        put(rom, at + i * 2, &unit.to_le_bytes());
    }
}

fn sha1_hex(bytes: &[u8]) -> String {
    Sha1::digest(bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

fn gba_rom(title: &str, filler: u8) -> Vec<u8> {
    let mut rom = vec![filler; 0x400];
    put(&mut rom, 0xA0, &[0; 0x20]);
    put(&mut rom, 0xA0, title.as_bytes());
    put(&mut rom, 0xAC, b"ZTST");
    rom[0xB2] = 0x96;
    rom[0xBC] = 1;
    rom
}

fn gb_rom(title: &str, cgb_flag: u8) -> Vec<u8> {
    let mut rom = vec![0; 0x8000];
    put(&mut rom, 0x134, title.as_bytes());
    rom[0x143] = cgb_flag;
    let sum = rom[0x134..0x14D]
        .iter()
        .fold(0u8, |x, b| x.wrapping_sub(*b).wrapping_sub(1));
    rom[0x14D] = sum;
    rom
}

const NDS_BANNER: usize = 0x400;
const NDS_USED: usize = NDS_BANNER + 0x840;

/// An NDS ROM with a banner (English title, a 3-colour icon), `NDS_USED` bytes used.
fn nds_rom() -> Vec<u8> {
    nds_rom_titled("Synthetic Game\nHomebrew")
}

/// [`nds_rom`] with `english` as its banner's English text (title lines and publisher).
fn nds_rom_titled(english: &str) -> Vec<u8> {
    let mut rom = vec![0u8; NDS_USED];
    put(&mut rom, 0x00, b"SYNTHETIC");
    put(&mut rom, 0x0C, b"ZSYN");
    rom[0x1E] = 2;
    put(&mut rom, 0x68, &(NDS_BANNER as u32).to_le_bytes());
    put(&mut rom, 0x80, &(NDS_USED as u32).to_le_bytes());
    let crc = nds_crc(&rom[..0x15E]);
    put(&mut rom, 0x15E, &crc.to_le_bytes());
    let b = NDS_BANNER;
    put(&mut rom, b, &1u16.to_le_bytes());
    // Tile 0: pixel (0,0) = colour 1, (1,0) = colour 2, (2,0) = colour 0 (transparent).
    rom[b + 0x20] = 0x21;
    // Tile 1 (x 8..16): pixel (8,0) = colour 2.
    rom[b + 0x20 + 32] = 0x02;
    put(&mut rom, b + 0x220 + 2, &0x001Fu16.to_le_bytes()); // red
    put(&mut rom, b + 0x220 + 4, &0x7C00u16.to_le_bytes()); // blue
    put_utf16(&mut rom, b + 0x240, "Japanese title");
    put_utf16(&mut rom, b + 0x340, english);
    rom
}

fn nds_crc(bytes: &[u8]) -> u16 {
    let mut crc: u16 = 0xFFFF;
    for b in bytes {
        crc ^= u16::from(*b);
        for _ in 0..8 {
            crc = if crc & 1 != 0 {
                (crc >> 1) ^ 0xA001
            } else {
                crc >> 1
            };
        }
    }
    crc
}

/// A decrypted NCCH with an extended header (remaster version 2) and an SMDH in the ExeFS.
fn ncch() -> Vec<u8> {
    let exefs = 0x800;
    let smdh = exefs + 0x200;
    let mut n = vec![0u8; smdh + 0x36C0];
    put(&mut n, 0x100, b"NCCH");
    put(&mut n, 0x118, &0x0004_0000_00AB_CD00u64.to_le_bytes());
    put(&mut n, 0x150, b"CTR-P-ZSYN");
    put(&mut n, 0x180, &0x400u32.to_le_bytes());
    n[0x18F] = 0x04; // NoCrypto
    put(&mut n, 0x1A0, &((exefs / 0x200) as u32).to_le_bytes());
    put(&mut n, 0x1A4, &1u32.to_le_bytes());
    put(&mut n, 0x200 + 0x0E, &2u16.to_le_bytes());
    put(&mut n, exefs, b"icon\0\0\0\0");
    put(&mut n, exefs + 12, &0x36C0u32.to_le_bytes());
    put(&mut n, smdh, b"SMDH");
    put_utf16(&mut n, smdh + 0x08 + 0x200, "Tre De Esse");
    let icon = smdh + 0x24C0;
    put(&mut n, icon, &0xF800u16.to_le_bytes()); // (0,0) red
    put(&mut n, icon + 2, &0x07E0u16.to_le_bytes()); // (1,0) green
    put(&mut n, icon + 4, &0x001Fu16.to_le_bytes()); // (0,1) blue
    n
}

fn ncsd_rom() -> Vec<u8> {
    let mut rom = vec![0u8; 0x200];
    put(&mut rom, 0x100, b"NCSD");
    put(&mut rom, 0x120, &1u32.to_le_bytes()); // partition 0 at media unit 1
    rom.extend(ncch());
    rom
}

fn cia_rom() -> Vec<u8> {
    let content = ncch();
    let mut rom = vec![0u8; 0x2100];
    put(&mut rom, 0x00, &0x2020u32.to_le_bytes());
    put(&mut rom, 0x08, &0x40u32.to_le_bytes());
    put(&mut rom, 0x0C, &0x40u32.to_le_bytes());
    put(&mut rom, 0x10, &0x40u32.to_le_bytes());
    put(&mut rom, 0x18, &(content.len() as u64).to_le_bytes());
    rom.extend(content);
    rom
}

fn write(dir: &TestDir, rel: &str, bytes: &[u8]) -> PathBuf {
    let path = dir.path(rel);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(&path, bytes).unwrap();
    path
}

fn pixel(icon: &super::Icon, x: usize, y: usize) -> [u8; 4] {
    let at = (y * icon.width as usize + x) * 4;
    icon.rgba[at..at + 4].try_into().unwrap()
}

// ---- Identity ----

#[test]
fn gba_identity_is_the_file_hash_and_the_title_is_the_file_name() {
    let dir = TestDir::new("lib-gba");
    // A ROM hack keeps its base game's header: the file name is the better name.
    let rom = gba_rom("POKEMON FIRE", 0);
    let id = identify(&write(&dir, "Pokemon Unbound.gba", &rom)).unwrap();
    assert_eq!(id.id, format!("gba:{}", sha1_hex(&rom)));
    assert_eq!(id.console, ConsoleId::Gba);
    assert_eq!(id.title, "Pokemon Unbound");
    assert_eq!(id.code.as_deref(), Some("ZTST"));
    assert_eq!(id.version, Some(1));
    assert!(!id.has_icon);
}

#[test]
fn the_identity_does_not_depend_on_the_file_name() {
    let dir = TestDir::new("lib-name");
    let rom = gba_rom("EMUTEST", 0);
    let a = identify(&write(&dir, "a.gba", &rom)).unwrap();
    let b = identify(&write(&dir, "renamed copy.GBA", &rom)).unwrap();
    assert_eq!(a.id, b.id);
}

#[test]
fn a_patched_rom_is_another_game() {
    let dir = TestDir::new("lib-hack");
    let a = identify(&write(&dir, "a.gba", &gba_rom("EMUTEST", 0))).unwrap();
    let b = identify(&write(&dir, "b.gba", &gba_rom("EMUTEST", 1))).unwrap();
    assert_ne!(a.id, b.id);
}

#[test]
fn a_rom_in_memory_has_the_identity_it_has_as_a_file() {
    // The identity of a patched ROM (`patch::patched`) is made from its bytes, not from a file.
    let dir = TestDir::new("lib-bytes");
    for (name, rom) in [
        ("g.gba", gba_rom("EMUTEST", 3)),
        ("g.gb", gb_rom("HELLO", 0)),
        ("g.nds", nds_rom()),
    ] {
        let from_file = identify(&write(&dir, name, &rom)).unwrap();
        let from_bytes = super::identify_bytes(Path::new(name), &rom).unwrap();
        assert_eq!(from_bytes, from_file, "{name}");
    }
    assert!(super::identify_bytes(Path::new("g.gba"), &[0; 16]).is_err());
    assert!(super::identify_bytes(Path::new("g.txt"), &gba_rom("X", 0)).is_err());
}

#[test]
fn a_gba_file_without_the_fixed_value_is_not_a_game() {
    let dir = TestDir::new("lib-gba-bad");
    let mut rom = gba_rom("EMUTEST", 0);
    rom[0xB2] = 0;
    assert!(identify(&write(&dir, "bad.gba", &rom)).is_err());
    assert!(identify(&write(&dir, "short.gba", &[0; 16])).is_err());
}

#[test]
fn an_empty_header_title_falls_back_to_the_file_name() {
    let dir = TestDir::new("lib-gba-untitled");
    let id = identify(&write(&dir, "My Homebrew.gba", &gba_rom("", 0))).unwrap();
    assert_eq!(id.title, "My Homebrew");
}

#[test]
fn gb_and_gbc_identity() {
    let dir = TestDir::new("lib-gb");
    let rom = gb_rom("HELLO", 0);
    let id = identify(&write(&dir, "Hello World.gb", &rom)).unwrap();
    assert_eq!(id.id, format!("gb:{}", sha1_hex(&rom)));
    assert_eq!(id.title, "Hello World");
    // CGB-only cartridge: GBC whatever the extension.
    let id = identify(&write(&dir, "c.gb", &gb_rom("COLOUR", 0xC0))).unwrap();
    assert_eq!(id.console, ConsoleId::Gbc);
    assert!(id.id.as_str().starts_with("gbc:"));
    // A broken header checksum is not a game.
    let mut bad = gb_rom("HELLO", 0);
    bad[0x14D] ^= 0xFF;
    assert!(identify(&write(&dir, "bad.gb", &bad)).is_err());
}

/// [`gb_rom`] with a licensee (old 0x14B, new at 0x144 when old is 0x33), a destination (0x14A)
/// and, when given, the 4-letter game code at 0x13F; the header checksum made again.
fn gb_rom_with(
    title: &str,
    cgb_flag: u8,
    old_licensee: u8,
    new_licensee: &[u8; 2],
    destination: u8,
    game_code: Option<&[u8; 4]>,
) -> Vec<u8> {
    let mut rom = vec![0; 0x8000];
    put(&mut rom, 0x134, title.as_bytes());
    if let Some(code) = game_code {
        put(&mut rom, 0x13F, code);
    }
    rom[0x143] = cgb_flag;
    put(&mut rom, 0x144, new_licensee);
    rom[0x14A] = destination;
    rom[0x14B] = old_licensee;
    let sum = rom[0x134..0x14D]
        .iter()
        .fold(0u8, |x, b| x.wrapping_sub(*b).wrapping_sub(1));
    rom[0x14D] = sum;
    rom
}

#[test]
fn a_gb_header_gives_a_code_from_its_title_licensee_and_destination() {
    let dir = TestDir::new("lib-gb-code");
    let code = |name: &str, rom: &[u8]| identify(&write(&dir, name, rom)).unwrap().code;
    // Old licensee 0x01, Japan then overseas: the title and licensee are the same, the flag differs.
    let jp = gb_rom_with("ZELDA", 0, 0x01, b"\0\0", 0, None);
    let os = gb_rom_with("ZELDA", 0, 0x01, b"\0\0", 1, None);
    assert_eq!(code("jp.gb", &jp).as_deref(), Some("ZELDA:01:J"));
    assert_eq!(code("os.gb", &os).as_deref(), Some("ZELDA:01:A"));
    assert_eq!(region(code("os2.gb", &os).as_deref()), Some(Region::World));
    assert_eq!(region(code("jp2.gb", &jp).as_deref()), Some(Region::Japan));
    // The new licensee (0x33 at 0x14B, two characters at 0x144).
    let new = gb_rom_with("ZELDA", 0x80, 0x33, b"01", 1, None);
    assert_eq!(code("new.gbc", &new).as_deref(), Some("ZELDA:N01:A"));
    // A 4-letter game code: the title stops before its last letter, the region's.
    let a = gb_rom_with("GOLDGOLDGOL", 0x80, 0x01, b"\0\0", 0, Some(b"AAXJ"));
    let b = gb_rom_with("GOLDGOLDGOL", 0x80, 0x01, b"\0\0", 1, Some(b"AAXE"));
    assert_eq!(code("a.gbc", &a).as_deref(), Some("GOLDGOLDGOLAAX:01:J"));
    assert_eq!(code("b.gbc", &b).as_deref(), Some("GOLDGOLDGOLAAX:01:A"));
    // No licensee (homebrew), no title, or a destination that is neither: no code.
    assert_eq!(
        code("h.gb", &gb_rom_with("HOMEBREW", 0, 0, b"\0\0", 0, None)),
        None
    );
    assert_eq!(
        code("n.gb", &gb_rom_with("", 0, 0x01, b"\0\0", 0, None)),
        None
    );
    assert_eq!(
        code("d.gb", &gb_rom_with("X", 0, 0x01, b"\0\0", 2, None)),
        None
    );
    assert_eq!(
        code("l.gb", &gb_rom_with("X", 0, 0x33, b"\0\0", 0, None)),
        None
    );
}

#[test]
fn a_cache_entry_of_a_gb_game_from_before_its_code_is_read_again() {
    use super::identity::title_outdated;
    assert!(title_outdated(ConsoleId::Gb, 1));
    assert!(title_outdated(ConsoleId::Gbc, 0));
    assert!(!title_outdated(ConsoleId::Gb, 2));
    assert!(!title_outdated(ConsoleId::Gba, 0));
}

#[test]
fn a_dual_gb_cartridge_follows_its_extension() {
    // CGB flag 0x80: runs on both. As .gb it is a Game Boy game, as .gbc a Game Boy Color one;
    // the identity is the same content hash under the console's prefix.
    let dir = TestDir::new("lib-gb-dual");
    let rom = gb_rom("DUALMODEGAME", 0x80);
    let gb = identify(&write(&dir, "dual.gb", &rom)).unwrap();
    let gbc = identify(&write(&dir, "dual.gbc", &rom)).unwrap();
    assert_eq!(gb.console, ConsoleId::Gb);
    assert_eq!(gbc.console, ConsoleId::Gbc);
    assert_eq!(gb.id, format!("gb:{}", sha1_hex(&rom)));
    assert_eq!(gbc.id, format!("gbc:{}", sha1_hex(&rom)));
    // A CGB-only cartridge named .gbc is GBC too.
    let only = identify(&write(&dir, "only.gbc", &gb_rom("COLOUR", 0xC0))).unwrap();
    assert_eq!(only.console, ConsoleId::Gbc);
}

#[test]
fn nds_trimmed_and_untrimmed_dumps_are_the_same_game() {
    let dir = TestDir::new("lib-nds");
    let trimmed = nds_rom();
    let mut full = trimmed.clone();
    full.resize(0x4000, 0xFF);
    let a = identify(&write(&dir, "trimmed.nds", &trimmed)).unwrap();
    let b = identify(&write(&dir, "full.nds", &full)).unwrap();
    assert_eq!(a.id, b.id);
    assert_eq!(a.id, format!("nds:{}", sha1_hex(&trimmed)));
    assert_eq!(a.console, ConsoleId::Nds);
    // English banner title, without its publisher line.
    assert_eq!(a.title, "Synthetic Game");
    assert_eq!(a.code.as_deref(), Some("ZSYN"));
    assert_eq!(a.version, Some(2));
    assert!(a.has_icon);
}

/// A DSi-enhanced NDS ROM (unit code bit 1) carries its total used size at 0x210, past the
/// first 0x200 bytes: identifying it must read that far, not index out of the 0x200 read (it
/// panicked the scan thread on a real DSi-enhanced game, seen on the S23).
#[test]
fn a_dsi_enhanced_nds_rom_is_identified() {
    let dir = TestDir::new("lib-nds-dsi");
    let mut rom = nds_rom();
    rom[0x12] = 0x02;
    put(&mut rom, 0x210, &(NDS_USED as u32).to_le_bytes());
    let crc = nds_crc(&rom[..0x15E]);
    put(&mut rom, 0x15E, &crc.to_le_bytes());
    let a = identify(&write(&dir, "dsi.nds", &rom)).unwrap();
    assert_eq!(a.title, "Synthetic Game");
    assert_eq!(a.id, format!("nds:{}", sha1_hex(&rom)));
}

#[test]
fn an_nds_title_keeps_its_subtitle_and_drops_its_publisher() {
    let dir = TestDir::new("lib-nds-title");
    let title = |name: &str, english: &str| {
        identify(&write(&dir, name, &nds_rom_titled(english)))
            .unwrap()
            .title
    };
    // 3 lines: title, subtitle, publisher.
    assert_eq!(
        title("w.nds", "Synthetic\nWhite Version\nHomebrew"),
        "Synthetic White Version"
    );
    assert_eq!(
        title("w-crlf.nds", "Synthetic\r\nWhite Version\r\nHomebrew"),
        "Synthetic White Version"
    );
    // Spaces around the lines and blank lines are dropped.
    assert_eq!(
        title("w-spaced.nds", " Synthetic \n\nWhite Version \nHomebrew\n"),
        "Synthetic White Version"
    );
    // 2 lines: title, publisher.
    assert_eq!(title("t.nds", "Synthetic Game\nHomebrew"), "Synthetic Game");
    assert_eq!(
        title("t-crlf.nds", "Synthetic Game\r\nHomebrew"),
        "Synthetic Game"
    );
    // 1 line: the title alone.
    assert_eq!(title("one.nds", "Synthetic Game"), "Synthetic Game");
    // The identity is the content's, whatever the title.
    let a = identify(&write(&dir, "a.nds", &nds_rom_titled("A\nB\nC"))).unwrap();
    let b = identify(&write(&dir, "b.nds", &nds_rom_titled("A\nB\nC"))).unwrap();
    assert_eq!(a.id, b.id);
}

#[test]
fn nds_header_crc_is_checked() {
    let dir = TestDir::new("lib-nds-crc");
    let mut rom = nds_rom();
    rom[0x15E] ^= 0xFF;
    assert!(identify(&write(&dir, "bad.nds", &rom)).is_err());
}

#[test]
fn nds_banner_icon_decodes() {
    let dir = TestDir::new("lib-nds-icon");
    let icon = read_icon(&write(&dir, "a.nds", &nds_rom()))
        .unwrap()
        .unwrap();
    assert_eq!((icon.width, icon.height), (32, 32));
    assert_eq!(pixel(&icon, 0, 0), [0xFF, 0, 0, 0xFF]);
    assert_eq!(pixel(&icon, 1, 0), [0, 0, 0xFF, 0xFF]);
    assert_eq!(pixel(&icon, 2, 0), [0, 0, 0, 0]);
    assert_eq!(pixel(&icon, 8, 0), [0, 0, 0xFF, 0xFF]);
    let png = icon.to_png().unwrap();
    assert_eq!(&png[..8], b"\x89PNG\r\n\x1a\n");
}

#[test]
fn three_ds_identity_is_the_program_id_and_version() {
    let dir = TestDir::new("lib-3ds");
    let id = identify(&write(&dir, "a.3ds", &ncsd_rom())).unwrap();
    assert_eq!(id.id, "3ds:0004000000abcd000002");
    assert_eq!(id.console, ConsoleId::N3ds);
    assert_eq!(id.title, "Tre De Esse");
    assert_eq!(id.code.as_deref(), Some("CTR-P-ZSYN"));
    assert_eq!(id.version, Some(2));
    assert!(id.has_icon);
    // The same game as a bare NCCH and as a CIA.
    assert_eq!(identify(&write(&dir, "a.cxi", &ncch())).unwrap().id, id.id);
    assert_eq!(
        identify(&write(&dir, "a.cia", &cia_rom())).unwrap().id,
        id.id
    );
}

#[test]
fn smdh_icon_decodes() {
    let dir = TestDir::new("lib-3ds-icon");
    let icon = read_icon(&write(&dir, "a.3ds", &ncsd_rom()))
        .unwrap()
        .unwrap();
    assert_eq!((icon.width, icon.height), (48, 48));
    assert_eq!(pixel(&icon, 0, 0), [0xFF, 0, 0, 0xFF]);
    assert_eq!(pixel(&icon, 1, 0), [0, 0xFF, 0, 0xFF]);
    assert_eq!(pixel(&icon, 0, 1), [0, 0, 0xFF, 0xFF]);
}

/// A `.3dsx` with the extended header and its SMDH after the code.
fn homebrew_3dsx(with_smdh: bool) -> Vec<u8> {
    let smdh = 0x100;
    let mut h = vec![0u8; smdh + 0x36C0];
    put(&mut h, 0, b"3DSX");
    put(
        &mut h,
        0x04,
        &(if with_smdh { 0x2Cu16 } else { 0x20 }).to_le_bytes(),
    );
    if with_smdh {
        put(&mut h, 0x20, &(smdh as u32).to_le_bytes());
        put(&mut h, 0x24, &0x36C0u32.to_le_bytes());
        put(&mut h, smdh, b"SMDH");
        put_utf16(&mut h, smdh + 0x08 + 0x200, "Homebrew Tre");
    }
    h
}

#[test]
fn three_ds_homebrew_is_identified_by_its_hash_and_its_smdh() {
    let dir = TestDir::new("lib-3dsx");
    let rom = homebrew_3dsx(true);
    let id = identify(&write(&dir, "game.3dsx", &rom)).unwrap();
    assert_eq!(id.id, format!("3ds:{}", sha1_hex(&rom)));
    assert_eq!(id.console, ConsoleId::N3ds);
    assert_eq!(id.title, "Homebrew Tre");
    assert!(id.has_icon);
    // No SMDH: the file name is the title, no icon.
    let bare = identify(&write(&dir, "Bare One.3dsx", &homebrew_3dsx(false))).unwrap();
    assert_eq!(bare.title, "Bare One");
    assert!(!bare.has_icon);
    // Without the magic it is not a game.
    assert!(identify(&write(&dir, "bad.3dsx", &[0u8; 0x100])).is_err());
}

/// The 3DS input test ROM (`tools/test-rom-3ds`, homebrew written for EmuDome) is a game of the
/// library: keyed by its content, titled and drawn from its own SMDH.
#[test]
fn the_3ds_test_rom_is_a_game_of_the_library() {
    let rom = include_bytes!("../../../../tools/test-rom-3ds/emudome-test.3dsx");
    let dir = TestDir::new("lib-3ds-test-rom");
    let path = write(&dir, "emudome-test.3dsx", rom);
    let id = identify(&path).unwrap();
    assert_eq!(id.id, format!("3ds:{}", sha1_hex(rom)));
    assert_eq!(id.console, ConsoleId::N3ds);
    assert_eq!(id.title, "EmuDome 3DS test");
    assert!(id.has_icon);
    let icon = read_icon(&path).unwrap().expect("the SMDH's icon");
    assert_eq!((icon.width, icon.height), (48, 48));
    // Graphite around an amber ring and dot.
    assert_eq!(pixel(&icon, 0, 0), [33, 32, 33, 0xFF]);
    assert_eq!(pixel(&icon, 30, 18), [255, 166, 8, 0xFF]);
}

/// E10: an encrypted 3DS game is not a game (never added, never opened), in every container.
#[test]
fn an_encrypted_3ds_game_is_not_a_game_and_never_added() {
    let dir = TestDir::new("lib-3ds-enc");
    let encrypted =
        |e: Result<super::Identity, super::NotAGame>| matches!(e, Err(super::NotAGame::Encrypted));
    let mut card = ncsd_rom();
    card[0x200 + 0x18F] = 0;
    assert!(encrypted(identify(&write(&dir, "roms/Card.3ds", &card))));
    let mut bare = ncch();
    bare[0x18F] = 0x20; // seed crypto, NoCrypto clear
    assert!(encrypted(identify(&write(&dir, "roms/Bare.cxi", &bare))));
    // A CIA whose content 0 is unreadable (encrypted with its title key).
    let mut cia = cia_rom();
    let content = 0x2100;
    cia[content + 0x100..content + 0x104].copy_from_slice(&[0x5A; 4]);
    assert!(encrypted(identify(&write(&dir, "roms/Archive.cia", &cia))));
    assert!(read_icon(&dir.path("roms/Card.3ds")).is_err());

    // A scan skips them and adds the decrypted one.
    write(&dir, "roms/Decrypted.3ds", &ncsd_rom());
    let mut lib = Library::open(&dir.path("db"));
    let report = run(&mut lib, &[&dir.path("roms")], 1000);
    assert_eq!((report.found, report.added), (1, 1));
    assert_eq!(lib.games().count(), 1);
    // #127: the scan says what it skipped, by reason.
    assert_eq!(
        report.skipped,
        super::Skipped {
            encrypted: 3,
            unrecognised: 0,
            unavailable: 0
        }
    );
}

/// #127: a decrypted card image is one whose game NCCH has NoCrypto set, whatever else its flags
/// say (the crypto method byte 3 and fixed-key bit 0 that some tools leave behind); a synthetic
/// header, never a real game's bytes.
#[test]
fn a_decrypted_card_with_leftover_crypto_flags_is_a_game() {
    let dir = TestDir::new("lib-3ds-dec");
    let mut card = ncsd_rom();
    card[0x200 + 0x18B] = 0x01; // crypto method: 7.x keys, left by the decrypting tool
    card[0x200 + 0x18F] = 0x04 | 0x01; // NoCrypto, and FixedCryptoKey left set
    let id = identify(&write(&dir, "roms/Game Decrypted.3ds", &card)).unwrap();
    assert_eq!(id.console, ConsoleId::N3ds);
    assert_eq!(id.title, "Tre De Esse");
    let mut lib = Library::open(&dir.path("db"));
    let report = run(&mut lib, &[&dir.path("roms")], 1000);
    assert_eq!(
        (report.added, report.skipped),
        (1, super::Skipped::default())
    );
}

// ---- Scan and store ----

fn input(folders: &[&Path], lib: &Library) -> ScanInput {
    ScanInput {
        folders: folders.iter().map(|f| f.to_path_buf()).collect(),
        trees: Vec::new(),
        files: lib.single_files(),
        documents: Vec::new(),
        cache: lib.cache().clone(),
    }
}

fn run(lib: &mut Library, folders: &[&Path], now: u64) -> super::ScanReport {
    let outcome = scan(input(folders, lib), &mut |_, _, _| {});
    lib.apply_scan(outcome, now).unwrap()
}

#[test]
fn scan_finds_games_and_skips_the_rest() {
    let dir = TestDir::new("lib-scan");
    write(&dir, "roms/a.gba", &gba_rom("ONE", 0));
    write(&dir, "roms/sub/b.nds", &nds_rom());
    write(&dir, "roms/broken.gba", &[1, 2, 3]);
    write(&dir, "roms/notes.txt", b"hello");
    let mut lib = Library::open(&dir.path("db"));
    let mut calls = Vec::new();
    let mut folders = Vec::new();
    let outcome = scan(input(&[&dir.path("roms")], &lib), &mut |c, f, folder| {
        calls.push((c, f));
        folders.push(folder.map(str::to_owned));
    });
    let report = lib.apply_scan(outcome, 1000).unwrap();
    assert_eq!(report.found, 2);
    assert_eq!(report.added, 2);
    assert!(report.unreachable.is_empty());
    // The broken ROM is skipped as not recognised; notes.txt is not a ROM file at all.
    assert_eq!(
        report.skipped,
        super::Skipped {
            encrypted: 0,
            unrecognised: 1,
            unavailable: 0
        }
    );
    // Progress after every ROM file (the broken one counts as checked, not found).
    assert_eq!(calls.last(), Some(&(3, 2)));
    // Each names the library folder it is in, a subfolder's files too.
    let roms = dir.path("roms").to_string_lossy().into_owned();
    assert!(folders.iter().all(|f| f.as_deref() == Some(roms.as_str())));
    let nds = lib.games().find(|g| g.console == ConsoleId::Nds).unwrap();
    assert_eq!(nds.title, "Synthetic Game");
    assert_eq!(nds.cover, CoverKind::Icon);
    assert_eq!(nds.added_at, 1000);
    assert_eq!(
        nds.folder.as_deref(),
        Some(dir.path("roms").to_string_lossy().as_ref())
    );
    let gba = lib.games().find(|g| g.console == ConsoleId::Gba).unwrap();
    assert_eq!(gba.cover, CoverKind::Generated);
    // A second scan adds nothing.
    assert_eq!(run(&mut lib, &[&dir.path("roms")], 2000).added, 0);
    assert_eq!(lib.games().count(), 2);
}

#[test]
fn rescan_uses_the_cache_while_size_and_mtime_hold() {
    let dir = TestDir::new("lib-cache");
    write(&dir, "roms/a.gba", &gba_rom("ONE", 0));
    let mut lib = Library::open(&dir.path("db"));
    run(&mut lib, &[&dir.path("roms")], 0);
    // Keyed by the path as the walk spells it.
    let key = lib.games().next().unwrap().path.clone();
    // Tamper with the cached identity: a rescan that trusts the cache keeps it.
    let mut cache = lib.cache().clone();
    cache.get_mut(&key).unwrap().identity.id = GameKey::parse("gba:cac4ed").unwrap();
    let outcome = scan(
        ScanInput {
            folders: vec![dir.path("roms")],
            trees: Vec::new(),
            files: Vec::new(),
            documents: Vec::new(),
            cache: cache.clone(),
        },
        &mut |_, _, _| {},
    );
    assert_eq!(outcome.found[0].identity.id, "gba:cac4ed");
    // A different size: identified again.
    write(
        &dir,
        "roms/a.gba",
        &[gba_rom("ONE", 0), vec![0; 16]].concat(),
    );
    let outcome = scan(
        ScanInput {
            folders: vec![dir.path("roms")],
            trees: Vec::new(),
            files: Vec::new(),
            documents: Vec::new(),
            cache,
        },
        &mut |_, _, _| {},
    );
    assert!(outcome.found[0].identity.id.as_str().starts_with("gba:"));
    assert_ne!(outcome.found[0].identity.id, "gba:cac4ed");
}

#[test]
fn an_unreachable_folder_keeps_its_games() {
    let dir = TestDir::new("lib-unreachable");
    write(&dir, "roms/a.gba", &gba_rom("ONE", 0));
    let roms = dir.path("roms");
    let mut lib = Library::open(&dir.path("db"));
    run(&mut lib, &[&roms], 0);
    let id = lib.games().next().unwrap().id.clone();
    lib.add_play_time(&id, 60).unwrap();

    fs::rename(&roms, dir.path("elsewhere")).unwrap();
    let report = run(&mut lib, &[&roms], 0);
    assert_eq!(
        report.unreachable,
        vec![roms.to_string_lossy().into_owned()]
    );
    let game = lib.game(&id).unwrap();
    assert!(!game.available);
    assert_eq!(game.play_time_secs, 60);
    // The cache of the unreachable folder is kept.
    assert_eq!(lib.cache().len(), 1);

    fs::rename(dir.path("elsewhere"), &roms).unwrap();
    let report = run(&mut lib, &[&roms], 0);
    assert_eq!(report.added, 0);
    assert!(lib.game(&id).unwrap().available);
}

#[test]
fn a_deleted_file_is_kept_unavailable() {
    let dir = TestDir::new("lib-deleted");
    let path = write(&dir, "roms/a.gba", &gba_rom("ONE", 0));
    let mut lib = Library::open(&dir.path("db"));
    run(&mut lib, &[&dir.path("roms")], 0);
    fs::remove_file(path).unwrap();
    run(&mut lib, &[&dir.path("roms")], 0);
    let game = lib.games().next().unwrap();
    assert!(!game.available);
    assert!(lib.cache().is_empty());
}

/// A picked folder's name survives in the file, for when the provider cannot tell it any more
/// (Trello #141); an older file without names reads, and a removed folder forgets its name.
#[test]
fn a_picked_folder_keeps_its_name_until_it_leaves() {
    let dir = TestDir::new("lib-folder-names");
    let tree = "content://com.android.externalstorage.documents/tree/primary%3ARoms";
    fs::create_dir_all(dir.path("db")).unwrap();
    fs::write(
        dir.path("db/library.json"),
        r#"{ "games": {}, "hashCache": {}, "fromNewer": 1 }"#,
    )
    .unwrap();
    let mut lib = Library::open(&dir.path("db"));
    assert_eq!(lib.folder_name(tree), None);

    lib.remember_folder_name(tree, "Roms").unwrap();
    let lib = Library::open(&dir.path("db"));
    assert_eq!(lib.folder_name(tree), Some("Roms"));
    let text = fs::read_to_string(dir.path("db/library.json")).unwrap();
    assert!(text.contains("\"folderNames\""), "{text}");
    assert!(text.contains("\"fromNewer\""), "unknown keys kept: {text}");

    let mut lib = lib;
    lib.remember_folder_name(tree, "Giochi").unwrap();
    assert_eq!(lib.folder_name(tree), Some("Giochi"));
    lib.unlist_folder(tree, &[]).unwrap();
    let lib = Library::open(&dir.path("db"));
    assert_eq!(lib.folder_name(tree), None);
    let text = fs::read_to_string(dir.path("db/library.json")).unwrap();
    assert!(!text.contains("folderNames"), "{text}");
}

#[test]
fn a_removed_folder_leaves_the_library_and_comes_back_with_its_data() {
    let dir = TestDir::new("lib-removed");
    write(&dir, "roms/a.gba", &gba_rom("ONE", 0));
    let roms = dir.path("roms");
    let mut lib = Library::open(&dir.path("db"));
    run(&mut lib, &[&roms], 0);
    let id = lib.games().next().unwrap().id.clone();
    lib.set_flags(&id, Some(true), None).unwrap();

    lib.unlist_folder(&roms.to_string_lossy(), &[]).unwrap();
    assert_eq!(lib.games().count(), 0);
    assert!(matches!(
        lib.game(&id),
        Err(ErrorCode::LibraryGameUnknown { .. })
    ));
    // Folder gone from the settings without unlist_folder: a scan unlists it too.
    assert_eq!(run(&mut lib, &[&roms], 0).added, 1);
    assert_eq!(run(&mut lib, &[], 0).found, 0);
    assert_eq!(lib.games().count(), 0);

    let report = run(&mut lib, &[&roms], 0);
    assert_eq!(report.added, 1);
    assert!(lib.game(&id).unwrap().favourite);
}

/// #468: with `A` and `A/B` both chosen, a game of `A/B` belongs to `A/B` (the deepest chosen
/// folder that holds it), whatever the order of the folders, and stays there scan after scan.
#[test]
fn a_game_in_nested_folders_belongs_to_the_deepest_one_scan_after_scan() {
    let dir = TestDir::new("lib-nested");
    write(&dir, "a/one.gba", &gba_rom("ONE", 0));
    write(&dir, "a/b/two.gba", &gba_rom("TWO", 1));
    let (a, b) = (dir.path("a"), dir.path("a/b"));
    let folder_of = |lib: &Library, title: &str| {
        lib.games()
            .find(|g| g.title == title)
            .and_then(|g| g.folder.clone())
    };
    let (a_name, b_name) = (a.to_string_lossy(), b.to_string_lossy());
    for order in [[&a, &b], [&b, &a]] {
        let mut lib = Library::open(&dir.path(&format!("db-{}", order[0] == &a)));
        for _ in 0..3 {
            let order: Vec<&Path> = order.iter().map(|p| p.as_path()).collect();
            assert_eq!(run(&mut lib, &order, 0).found, 2);
            assert_eq!(folder_of(&lib, "one").as_deref(), Some(a_name.as_ref()));
            assert_eq!(folder_of(&lib, "two").as_deref(), Some(b_name.as_ref()));
        }
    }
}

/// #468: removing `A/B` keeps the games `A` still holds (now `A`'s), at once, without a scan;
/// removing `A` keeps `A/B`'s and drops only the games no chosen folder holds any more.
#[test]
fn removing_a_nested_folder_keeps_the_games_another_chosen_folder_holds() {
    let dir = TestDir::new("lib-nested-remove");
    write(&dir, "a/one.gba", &gba_rom("ONE", 0));
    write(&dir, "a/b/two.gba", &gba_rom("TWO", 1));
    let (a, b) = (dir.path("a"), dir.path("a/b"));
    let (a_name, b_name) = (
        a.to_string_lossy().into_owned(),
        b.to_string_lossy().into_owned(),
    );
    let folder_of = |lib: &Library, title: &str| {
        lib.games()
            .find(|g| g.title == title)
            .and_then(|g| g.folder.clone())
    };

    let mut lib = Library::open(&dir.path("db1"));
    run(&mut lib, &[&a, &b], 0);
    lib.unlist_folder(&b_name, std::slice::from_ref(&a_name))
        .unwrap();
    assert_eq!(lib.games().count(), 2);
    assert_eq!(folder_of(&lib, "two"), Some(a_name.clone()));
    // Kept in the file too.
    let lib = Library::open(&dir.path("db1"));
    assert_eq!(folder_of(&lib, "two"), Some(a_name.clone()));

    let mut lib = Library::open(&dir.path("db2"));
    run(&mut lib, &[&a, &b], 0);
    lib.unlist_folder(&a_name, std::slice::from_ref(&b_name))
        .unwrap();
    assert_eq!(folder_of(&lib, "one"), None);
    assert_eq!(lib.games().count(), 1);
    assert_eq!(folder_of(&lib, "two"), Some(b_name.clone()));
}

/// #468 on Android: a picked tree holds its own documents only; a tree picked inside another
/// lists the same file under its own URI, so nesting between trees is not guessed.
#[test]
fn a_picked_tree_holds_only_its_own_documents() {
    use super::scan::holds;
    let outer = "content://com.android.externalstorage.documents/tree/primary%3ARoms";
    let inner = "content://com.android.externalstorage.documents/tree/primary%3ARoms%2FGba";
    let doc = |tree: &str| format!("{tree}/document/primary%3ARoms%2FGba%2Fa.gba");
    assert!(holds(outer, &doc(outer)));
    assert!(holds(inner, &doc(inner)));
    assert!(!holds(outer, &doc(inner)));
    assert!(!holds(inner, &doc(outer)));
    assert!(holds("/roms", "/roms/gba/a.gba"));
    assert!(!holds("/roms/gba", "/roms/gbaz/a.gba"));
}

#[test]
fn single_files_are_rechecked_by_every_scan() {
    let dir = TestDir::new("lib-single");
    let path = write(&dir, "loose/a.gba", &gba_rom("ONE", 0));
    let mut lib = Library::open(&dir.path("db"));
    let outcome = scan(
        ScanInput {
            folders: Vec::new(),
            trees: Vec::new(),
            files: vec![path.clone()],
            documents: Vec::new(),
            cache: Default::default(),
        },
        &mut |_, _, _| {},
    );
    assert_eq!(lib.apply_scan(outcome, 0).unwrap().added, 1);
    assert_eq!(lib.games().next().unwrap().folder, None);
    assert_eq!(run(&mut lib, &[], 0).added, 0);
    assert!(lib.games().next().unwrap().available);
    fs::remove_file(path).unwrap();
    run(&mut lib, &[], 0);
    assert!(!lib.games().next().unwrap().available);
}

#[test]
fn a_rescan_refreshes_the_ds_titles_read_under_the_old_rule() {
    // A library written before the title rule was recorded: the DS game's title is the banner's
    // first line (cache and record), the user renamed the GBA game, and no entry says its rule.
    let dir = TestDir::new("lib-title-rule");
    write(
        &dir,
        "roms/w.nds",
        &nds_rom_titled("Synthetic\nWhite Version\nHomebrew"),
    );
    write(&dir, "roms/a.gba", &gba_rom("ONE", 0));
    let (nds_id, gba_id) = {
        let mut lib = Library::open(&dir.path("db"));
        run(&mut lib, &[&dir.path("roms")], 5);
        let id = |c| lib.games().find(|g| g.console == c).unwrap().id.clone();
        let (nds_id, gba_id) = (id(ConsoleId::Nds), id(ConsoleId::Gba));
        lib.set_name(&nds_id, "My White").unwrap();
        (nds_id, gba_id)
    };
    let mut json: serde_json::Value = serde_json::from_str(&dir.read("db/library.json")).unwrap();
    json["games"][nds_id.as_str()]["title"] = "Synthetic".into();
    for entry in json["hashCache"].as_object_mut().unwrap().values_mut() {
        let entry = entry.as_object_mut().unwrap();
        assert_eq!(
            entry.remove("titleRule"),
            Some(super::identity::TITLE_RULE.into())
        );
        if entry["identity"]["console"] == "nds" {
            entry.get_mut("identity").unwrap()["title"] = "Synthetic".into();
        } else {
            // Tampered: a GBA entry still trusted keeps it, so the test sees it was not re-read.
            entry.get_mut("identity").unwrap()["code"] = "OLD!".into();
        }
    }
    dir.write("db/library.json", &json.to_string());

    let mut lib = Library::open(&dir.path("db"));
    assert_eq!(lib.game(&nds_id).unwrap().title, "Synthetic");
    let report = run(&mut lib, &[&dir.path("roms")], 6);
    assert_eq!((report.found, report.added), (2, 0));
    let nds = lib.game(&nds_id).unwrap();
    // The same game (same id), its title read again; the user's name stays over it.
    assert_eq!(nds.title, "Synthetic White Version");
    assert_eq!(nds.shown_title(), "My White");
    // The rule did not change for GBA: its entry still comes from the cache.
    let gba_key = lib.game(&gba_id).unwrap().path.clone();
    assert_eq!(lib.cache()[&gba_key].identity.code.as_deref(), Some("OLD!"));
    // Every entry now records the current rule.
    assert!(lib
        .cache()
        .values()
        .all(|c| c.title_rule == super::identity::TITLE_RULE));
}

#[test]
fn the_store_round_trips_and_keeps_unknown_keys() {
    let dir = TestDir::new("lib-store");
    write(&dir, "roms/a.nds", &nds_rom());
    dir.write("db/library.json", r#"{ "future": [1, 2] }"#);
    let id;
    {
        let mut lib = Library::open(&dir.path("db"));
        run(&mut lib, &[&dir.path("roms")], 5);
        id = lib.games().next().unwrap().id.clone();
        lib.set_flags(&id, Some(true), Some(true)).unwrap();
        lib.mark_played(&id, 77).unwrap();
        lib.add_play_time(&id, 90).unwrap();
        lib.set_cover(&id, CoverKind::User, Some("x.user.png".into()))
            .unwrap();
    }
    let lib = Library::open(&dir.path("db"));
    let game = lib.game(&id).unwrap();
    assert!(game.favourite && game.hidden);
    assert_eq!(game.last_played, Some(77));
    assert_eq!(game.play_time_secs, 90);
    assert_eq!(game.added_at, 5);
    assert_eq!(game.cover, CoverKind::User);
    assert_eq!(game.user_cover.as_deref(), Some("x.user.png"));
    assert_eq!(game.cover_rev, 1);
    assert_eq!(lib.cache().len(), 1);
    let json: serde_json::Value = serde_json::from_str(&dir.read("db/library.json")).unwrap();
    assert_eq!(json["future"], serde_json::json!([1, 2]));
}

#[test]
fn an_unreadable_database_is_moved_aside() {
    let dir = TestDir::new("lib-unreadable");
    dir.write("db/library.json", "{ nope");
    let lib = Library::open(&dir.path("db"));
    assert_eq!(lib.games().count(), 0);
    assert_eq!(dir.read("db/library.json.unreadable"), "{ nope");
}

#[test]
fn a_database_that_cannot_be_read_is_never_written_over() {
    let dir = TestDir::new("lib-read-failed");
    write(&dir, "roms/a.nds", &nds_rom());
    // A folder where library.json should be: reading it fails on every OS.
    dir.write("db/library.json/inside.txt", "kept");
    let mut lib = Library::open(&dir.path("db"));
    assert_eq!(lib.games().count(), 0);
    let outcome = scan(input(&[&dir.path("roms")], &lib), &mut |_, _, _| {});
    assert!(matches!(
        lib.apply_scan(outcome, 1),
        Err(ErrorCode::LibraryReadFailed { .. })
    ));
    assert!(matches!(
        lib.save(),
        Err(ErrorCode::LibraryReadFailed { .. })
    ));
    assert!(matches!(
        lib.unlist_folder("x", &[]),
        Err(ErrorCode::LibraryReadFailed { .. })
    ));
    assert_eq!(dir.read("db/library.json/inside.txt"), "kept");
}

#[test]
fn a_database_made_unreadable_after_it_was_read_is_never_written_over() {
    // Trello #178: read at start, then `chmod 000` or a lock held by another program.
    let dir = TestDir::new("lib-unreadable-later");
    write(&dir, "roms/a.nds", &nds_rom());
    let mut lib = Library::open(&dir.path("db"));
    run(&mut lib, &[&dir.path("roms")], 5);
    let id = lib.games().next().unwrap().id.clone();
    lib.add_play_time(&id, 90).unwrap();
    let before = dir.read("db/library.json");
    {
        let _denied = crate::atomic::deny_reads(&dir.path("db/library.json"));
        for _ in 0..2 {
            assert!(matches!(
                lib.add_play_time(&id, 10),
                Err(ErrorCode::LibraryReadFailed {
                    cause: crate::IoCause::PermissionDenied
                })
            ));
        }
        assert!(matches!(
            lib.set_flags(&id, Some(true), None),
            Err(ErrorCode::LibraryReadFailed { .. })
        ));
        assert_eq!(dir.read("db/library.json"), before);
    }
    // Readable again: the next change starts from the file, the refused ones are not in it.
    lib.add_play_time(&id, 10).unwrap();
    let lib = Library::open(&dir.path("db"));
    let game = lib.game(&id).unwrap();
    assert_eq!(game.play_time_secs, 100);
    assert!(!game.favourite);
}

#[test]
fn a_folder_put_in_place_of_the_database_after_it_was_read_is_not_written_over() {
    // The same without the test seam: a folder fails the check on every OS (Windows: access
    // denied at the open; Linux and Android: the read).
    let dir = TestDir::new("lib-folder-later");
    write(&dir, "roms/a.nds", &nds_rom());
    let mut lib = Library::open(&dir.path("db"));
    run(&mut lib, &[&dir.path("roms")], 5);
    let id = lib.games().next().unwrap().id.clone();
    fs::remove_file(dir.path("db/library.json")).unwrap();
    dir.write("db/library.json/inside.txt", "kept");
    assert!(matches!(
        lib.add_play_time(&id, 10),
        Err(ErrorCode::LibraryReadFailed { .. })
    ));
    assert_eq!(dir.read("db/library.json/inside.txt"), "kept");
}

#[test]
fn library_writes_resume_once_the_database_reads_again() {
    let dir = TestDir::new("lib-read-recovers");
    write(&dir, "roms/a.nds", &nds_rom());
    let id = {
        let mut lib = Library::open(&dir.path("db"));
        run(&mut lib, &[&dir.path("roms")], 5);
        let id = lib.games().next().unwrap().id.clone();
        lib.add_play_time(&id, 90).unwrap();
        id
    };
    let saved = dir.read("db/library.json");
    fs::rename(dir.path("db/library.json"), dir.path("db/away.json")).unwrap();
    dir.write("db/library.json/inside.txt", "kept");
    let mut lib = Library::open(&dir.path("db"));
    assert!(matches!(
        lib.add_play_time(&id, 10),
        Err(ErrorCode::LibraryReadFailed { .. })
    ));
    // The file is back: the next change reads it first, so the play time so far is kept.
    fs::remove_dir_all(dir.path("db/library.json")).unwrap();
    fs::rename(dir.path("db/away.json"), dir.path("db/library.json")).unwrap();
    lib.add_play_time(&id, 10).unwrap();
    let lib = Library::open(&dir.path("db"));
    assert_eq!(lib.game(&id).unwrap().play_time_secs, 100);
    assert_ne!(dir.read("db/library.json"), saved);
}

#[test]
fn covers_are_checked() {
    let dir = TestDir::new("lib-covers");
    write(&dir, "roms/a.gba", &gba_rom("ONE", 0));
    let mut lib = Library::open(&dir.path("db"));
    run(&mut lib, &[&dir.path("roms")], 0);
    let id = lib.games().next().unwrap().id.clone();
    assert!(matches!(
        lib.set_cover(&id, CoverKind::Icon, None),
        Err(ErrorCode::CoverInvalid { .. })
    ));
    assert!(matches!(
        lib.set_cover(
            &GameKey::parse("gba:0e").unwrap(),
            CoverKind::Generated,
            None
        ),
        Err(ErrorCode::LibraryGameUnknown { .. })
    ));
}

#[test]
fn cover_colour_is_stable_and_a_colour() {
    let a = cover_colour("gba:0123");
    assert_eq!(a, cover_colour("gba:0123"));
    assert_eq!(a.len(), 7);
    assert!(a.starts_with('#'));
    assert!(a[1..].chars().all(|c| c.is_ascii_hexdigit()));
}

#[test]
fn a_file_opened_by_path_uses_the_cache_only_while_it_did_not_change() {
    let dir = TestDir::new("lib-identify-cached");
    let rom = gba_rom("ONE", 0);
    let path = write(&dir, "roms/a.gba", &rom);
    let mut lib = Library::open(&dir.path("db"));
    run(&mut lib, &[&dir.path("roms")], 0);
    let mut entry = lib.cache().values().next().unwrap().clone();
    // A cache entry that matches the file is trusted (no hashing).
    entry.identity.id = GameKey::parse("gba:cac4ed").unwrap();
    assert_eq!(
        identify_cached(&path, Some(&entry)).unwrap().id,
        "gba:cac4ed"
    );
    // A stale one (another size) is not: the content decides.
    entry.size += 1;
    assert_eq!(
        identify_cached(&path, Some(&entry)).unwrap().id,
        format!("gba:{}", sha1_hex(&rom))
    );
    assert_eq!(
        identify_cached(&path, None).unwrap().id,
        format!("gba:{}", sha1_hex(&rom))
    );
}

#[test]
fn a_renamed_or_moved_rom_keeps_its_key_and_so_its_saves() {
    let dir = TestDir::new("lib-renamed");
    let rom = gba_rom("ONE", 0);
    let before = identify(&write(&dir, "roms/Lanterna.gba", &rom)).unwrap();
    let after = identify(&write(&dir, "elsewhere/Lanterna (copia).gba", &rom)).unwrap();
    assert_eq!(before.id, after.id);
    let saves = dir.path("saves");
    assert_eq!(
        crate::GameFiles::new(&saves, &before.id).sram,
        crate::GameFiles::new(&saves, &after.id).sram
    );
    // A different ROM with the same file name is another game.
    let other = identify(&write(&dir, "hacks/Lanterna.gba", &gba_rom("ONE", 7))).unwrap();
    assert_ne!(before.id, other.id);
    // ...so the two never share a save file.
    assert_ne!(
        crate::GameFiles::new(&saves, &before.id).sram,
        crate::GameFiles::new(&saves, &other.id).sram
    );
}

#[test]
fn opened_by_path_or_from_the_library_a_game_has_one_settings_file_and_one_save_folder() {
    let dir = TestDir::new("lib-path-vs-library");
    let rom = gba_rom("ONE", 0);
    write(&dir, "roms/Lanterna.gba", &rom);
    // The same content elsewhere, opened by its path (not in the library).
    let outside = write(&dir, "downloads/lanterna-copy.gba", &rom);
    let mut lib = Library::open(&dir.path("db"));
    run(&mut lib, &[&dir.path("roms")], 0);
    let from_library = lib.games().next().unwrap().id.clone();
    let by_path = identify_cached(&outside, None).unwrap().id;
    assert_eq!(from_library, by_path);
    // A value stored while the game ran by path is the library game's value.
    let mut settings = crate::settings::Settings::open(
        dir.path("settings"),
        dir.path("local/device.json"),
        crate::settings::Device::Desktop,
    );
    let scope = |game: &GameKey| crate::settings::Scope::Game {
        console: game.console(),
        game: game.clone(),
    };
    settings
        .set(
            "video.scale",
            &scope(&by_path),
            crate::settings::Value::Text("fill".into()),
        )
        .unwrap();
    assert_eq!(
        settings
            .resolve("video.scale", &scope(&from_library))
            .unwrap()
            .source,
        crate::settings::Level::Game
    );
    assert_eq!(
        crate::GameFiles::new(&dir.path("saves"), &by_path).dir(),
        crate::GameFiles::new(&dir.path("saves"), &from_library).dir()
    );
}

#[test]
fn the_library_names_every_file_it_knows_with_its_key() {
    let dir = TestDir::new("lib-known-files");
    write(&dir, "roms/a.gba", &gba_rom("ONE", 0));
    // A second copy of the same game: one record, two known files.
    write(&dir, "roms/copy/a2.gba", &gba_rom("ONE", 0));
    write(&dir, "roms/b.gba", &gba_rom("TWO", 1));
    let mut lib = Library::open(&dir.path("db"));
    run(&mut lib, &[&dir.path("roms")], 0);
    let known = lib.known_files();
    assert_eq!(known.len(), 3);
    let key_of = |name: &str| {
        known
            .iter()
            .find(|(p, _)| p.ends_with(name))
            .map(|(_, k)| k.clone())
            .unwrap()
    };
    assert_eq!(key_of("a.gba"), key_of("a2.gba"));
    assert_ne!(key_of("a.gba"), key_of("b.gba"));
    assert!(lib.readable().is_ok());
}

#[test]
fn an_unreadable_library_says_so_before_anything_is_decided_from_it() {
    let dir = TestDir::new("lib-readable");
    dir.write("db/library.json/inside.txt", "kept");
    let mut lib = Library::open(&dir.path("db"));
    assert!(matches!(
        lib.readable(),
        Err(ErrorCode::LibraryReadFailed { .. })
    ));
}

#[test]
fn library_errors_serialize_as_the_contract() {
    let json =
        serde_json::to_value(ErrorCode::LibraryGameUnavailable { id: "gba:1".into() }).unwrap();
    assert_eq!(
        json,
        serde_json::json!({ "code": "libraryGameUnavailable", "params": { "id": "gba:1" } })
    );
    let json = serde_json::to_value(ErrorCode::LibraryFolderUnreachable {
        path: "D:/x".into(),
    })
    .unwrap();
    assert_eq!(json["code"], "libraryFolderUnreachable");
    assert_eq!(json["params"]["path"], "D:/x");
}

#[test]
fn the_shown_name_survives_rescans_and_blank_goes_back_to_the_rom_title() {
    let dir = TestDir::new("lib-name");
    write(&dir, "roms/a.gba", &gba_rom("ONE", 0));
    let roms = dir.path("roms");
    let mut lib = Library::open(&dir.path("db"));
    run(&mut lib, &[&roms], 0);
    let id = lib.games().next().unwrap().id.clone();
    let rom_title = lib.game(&id).unwrap().title.clone();

    lib.set_name(&id, "  Cronache di Brina  ").unwrap();
    assert_eq!(lib.game(&id).unwrap().shown_title(), "Cronache di Brina");
    run(&mut lib, &[&roms], 0);
    assert_eq!(lib.game(&id).unwrap().shown_title(), "Cronache di Brina");
    assert_eq!(lib.game(&id).unwrap().title, rom_title);
    // Kept in the file.
    let reopened = Library::open(&dir.path("db"));
    assert_eq!(
        reopened.game(&id).unwrap().shown_title(),
        "Cronache di Brina"
    );

    // The ROM's own title, or nothing, is no name of the user's.
    lib.set_name(&id, &rom_title).unwrap();
    assert_eq!(lib.game(&id).unwrap().name, None);
    lib.set_name(&id, "x").unwrap();
    lib.set_name(&id, "   ").unwrap();
    assert_eq!(lib.game(&id).unwrap().name, None);
    assert_eq!(lib.game(&id).unwrap().shown_title(), rom_title);

    // Too long: cut.
    lib.set_name(&id, &"a".repeat(200)).unwrap();
    assert_eq!(
        lib.game(&id).unwrap().shown_title().chars().count(),
        super::NAME_MAX
    );
    assert!(matches!(
        lib.set_name(&GameKey::parse("gba:0e").unwrap(), "x"),
        Err(ErrorCode::LibraryGameUnknown { .. })
    ));
}

#[test]
fn the_region_is_the_last_letter_of_the_game_code() {
    assert_eq!(region(Some("AXVE")), Some(Region::Usa));
    assert_eq!(region(Some("ABCP")), Some(Region::Europe));
    assert_eq!(region(Some("ABCJ")), Some(Region::Japan));
    assert_eq!(region(Some("ABCI")), Some(Region::Italy));
    assert_eq!(region(Some("CTR-P-ABCD")), Some(Region::Germany));
    assert_eq!(region(Some("abcf")), Some(Region::France));
    assert_eq!(region(Some("0000")), None);
    assert_eq!(region(Some("")), None);
    assert_eq!(region(None), None);
}

#[test]
fn each_console_names_its_core() {
    assert_eq!(core_of(ConsoleId::Gb), "mgba");
    assert_eq!(core_of(ConsoleId::Gbc), "mgba");
    assert_eq!(core_of(ConsoleId::Gba), "mgba");
    assert_eq!(core_of(ConsoleId::Nds), "melondsds");
    assert_eq!(core_of(ConsoleId::N3ds), "azahar");
}

#[test]
fn every_library_extension_has_a_console() {
    for ext in super::EXTENSIONS {
        assert!(console_of_extension(ext).is_some(), "{ext}");
    }
    assert_eq!(console_of_extension("NDS"), Some(ConsoleId::Nds));
    assert_eq!(console_of_extension("cia"), Some(ConsoleId::N3ds));
    assert_eq!(console_of_extension("zip"), None);
}

#[test]
fn the_file_picker_offers_every_console_that_opens_today() {
    // Trello #73: «Apri un file» once offered GB / GBC / GBA only, while DS games opened.
    // 3DS since #46, without `.cia` (Azahar's libretro core does not run installable archives).
    assert_eq!(
        open_extensions(),
        ["gb", "gbc", "gba", "nds", "3ds", "cci", "cxi", "3dsx"]
    );
}

#[test]
fn the_ds_core_is_the_one_the_nds_module_names() {
    assert_eq!(
        core_of(ConsoleId::Nds),
        crate::core_profile::CoreId::MelonDsDs.name()
    );
}

// ---- Families of regional versions (#102) ----

/// A GBA ROM with this game code (a different filler makes another file, another game).
fn gba_coded(code: &str, filler: u8) -> Vec<u8> {
    let mut rom = gba_rom("SYNTH", filler);
    put(&mut rom, 0xAC, code.as_bytes());
    rom
}

/// A library with a European, an American and a Japanese version of one game, and a homebrew.
fn three_regions(dir: &TestDir) -> (Library, [GameKey; 4]) {
    write(dir, "roms/eu.gba", &gba_coded("BSYP", 1));
    write(dir, "roms/us.gba", &gba_coded("BSYE", 2));
    write(dir, "roms/jp.gba", &gba_coded("BSYJ", 3));
    write(dir, "roms/homebrew.gba", &gba_rom("HB", 4));
    let mut lib = Library::open(&dir.path("db"));
    run(&mut lib, &[&dir.path("roms")], 1);
    let id = |code: &str| {
        lib.games()
            .find(|g| g.code.as_deref() == Some(code))
            .unwrap()
            .id
            .clone()
    };
    let ids = [id("BSYP"), id("BSYE"), id("BSYJ"), id("ZTST")];
    (lib, ids)
}

#[test]
fn the_library_groups_regional_versions_and_never_a_homebrew() {
    let dir = TestDir::new("lib-families");
    let (mut lib, [eu, us, jp, homebrew]) = three_regions(&dir);
    lib.mark_played(&jp, 40).unwrap();
    lib.mark_played(&us, 50).unwrap();
    let families = lib.families();
    assert_eq!(families.len(), 1);
    assert_eq!(families[0].id, "gba:BSY");
    assert_eq!(families[0].shown, us, "the version launched last");
    assert_eq!(
        families[0].versions,
        [eu.clone(), us.clone(), jp.clone()],
        "the rows by region, whichever is shown"
    );
    assert!(!families[0].pinned);
    assert!(families.iter().all(|f| !f.versions.contains(&homebrew)));
    // Each version keeps its own row: identity, play time, saves stay per dump.
    assert_eq!(lib.games().count(), 4);
    // Launching another version moves the tile to it.
    lib.mark_played(&eu, 60).unwrap();
    assert_eq!(lib.families()[0].shown, eu);
}

#[test]
fn a_pinned_version_survives_reopening_and_one_pin_per_family() {
    let dir = TestDir::new("lib-pins");
    let (mut lib, [eu, us, jp, homebrew]) = three_regions(&dir);
    lib.mark_played(&eu, 90).unwrap();
    lib.pin_version(&jp, true).unwrap();
    lib.pin_version(&us, true).unwrap();
    drop(lib);
    let mut lib = Library::open(&dir.path("db"));
    assert!(lib.pins().len() == 1 && lib.pins().contains(&us));
    let family = &lib.families()[0];
    assert_eq!(
        family.shown, us,
        "a pin wins over the version launched last"
    );
    assert!(family.pinned);
    assert_eq!(family.versions, [eu.clone(), us.clone(), jp.clone()]);
    // Back to the version launched last.
    lib.pin_version(&eu, false).unwrap();
    let lib2 = Library::open(&dir.path("db"));
    assert!(lib2.pins().is_empty());
    assert_eq!(lib2.families()[0].shown, eu);
    // A game in no family: nothing to pin, nothing written.
    let before = dir.read("db/library.json");
    lib.pin_version(&homebrew, true).unwrap();
    assert_eq!(dir.read("db/library.json"), before);
    assert!(matches!(
        lib.pin_version(&GameKey::new(ConsoleId::Gba, "ab").unwrap(), true),
        Err(ErrorCode::LibraryGameUnknown { .. })
    ));
}

#[test]
fn a_pin_this_version_cannot_read_is_skipped_and_the_file_kept() {
    let dir = TestDir::new("lib-pins-unknown");
    let (lib, [eu, ..]) = three_regions(&dir);
    drop(lib);
    // A newer version's id, or a broken one: skipped, the library still reads.
    let text = dir.read("db/library.json");
    let mut json: serde_json::Value = serde_json::from_str(&text).unwrap();
    json["versionPins"] = serde_json::json!(["not a key", eu.as_str()]);
    dir.write("db/library.json", &json.to_string());
    let lib = Library::open(&dir.path("db"));
    assert_eq!(lib.games().count(), 4);
    assert!(lib.pins().len() == 1 && lib.pins().contains(&eu));
    assert_eq!(lib.families()[0].shown, eu);
}

#[test]
fn a_pin_is_refused_while_the_database_cannot_be_read() {
    let dir = TestDir::new("lib-pins-read-failed");
    let (lib, [eu, ..]) = three_regions(&dir);
    drop(lib);
    fs::rename(dir.path("db/library.json"), dir.path("db/away.json")).unwrap();
    dir.write("db/library.json/inside.txt", "kept");
    let mut lib = Library::open(&dir.path("db"));
    assert!(matches!(
        lib.pin_version(&eu, true),
        Err(ErrorCode::LibraryReadFailed { .. })
    ));
    assert_eq!(dir.read("db/library.json/inside.txt"), "kept");
}

#[test]
fn a_separated_game_stays_its_own_through_reopening_and_rescans() {
    let dir = TestDir::new("lib-separated");
    let (mut lib, [eu, us, jp, homebrew]) = three_regions(&dir);
    lib.mark_played(&us, 50).unwrap();
    lib.pin_version(&jp, true).unwrap();
    // The pinned, shown version leaves: its pin goes, the family shows the one launched last.
    lib.set_separated(&jp, true).unwrap();
    assert!(lib.is_separated(&jp));
    assert!(lib.pins().is_empty());
    let family = &lib.families()[0];
    assert_eq!(family.versions, [eu.clone(), us.clone()]);
    assert_eq!(family.shown, us);
    // A separated game has nothing to pin.
    let before = dir.read("db/library.json");
    lib.pin_version(&jp, true).unwrap();
    assert_eq!(dir.read("db/library.json"), before);
    // Kept by content id: the file moved and the library scanned again, the app reopened.
    fs::create_dir_all(dir.path("roms/moved")).unwrap();
    fs::rename(dir.path("roms/jp.gba"), dir.path("roms/moved/jp.gba")).unwrap();
    drop(lib);
    let mut lib = Library::open(&dir.path("db"));
    run(&mut lib, &[&dir.path("roms")], 2);
    assert!(lib.game(&jp).unwrap().path.contains("moved"));
    assert!(lib.is_separated(&jp));
    assert_eq!(lib.families()[0].versions, [eu.clone(), us.clone()]);
    // The last but one leaves: no family is left, the remaining game's pin harmless.
    lib.pin_version(&eu, true).unwrap();
    lib.set_separated(&us, true).unwrap();
    assert!(lib.families().is_empty());
    assert!(lib.pins().contains(&eu));
    // A game in no family, and a hidden one, can be separated: kept, harmless.
    lib.set_separated(&homebrew, true).unwrap();
    lib.set_flags(&us, None, Some(true)).unwrap();
    assert!(lib.is_separated(&us));
    assert!(lib.families().is_empty());
    // Back to the automatic rule: the family returns, the pin that was kept wins again.
    lib.set_flags(&us, None, Some(false)).unwrap();
    for id in [&eu, &us, &jp] {
        lib.set_separated(id, false).unwrap();
    }
    let family = &lib.families()[0];
    assert_eq!(family.versions, [eu.clone(), us.clone(), jp.clone()]);
    assert_eq!(family.shown, eu);
    assert!(family.pinned);
    assert!(!lib.is_separated(&us));
    assert!(lib.is_separated(&homebrew));
    // Nothing changes, nothing is written; an unknown game is refused.
    let before = dir.read("db/library.json");
    lib.set_separated(&us, false).unwrap();
    assert_eq!(dir.read("db/library.json"), before);
    assert!(matches!(
        lib.set_separated(&GameKey::new(ConsoleId::Gba, "ab").unwrap(), true),
        Err(ErrorCode::LibraryGameUnknown { .. })
    ));
}

#[test]
fn an_older_library_has_no_separations_and_an_id_not_read_is_skipped() {
    let dir = TestDir::new("lib-separated-older");
    let (mut lib, [eu, us, ..]) = three_regions(&dir);
    lib.set_separated(&us, true).unwrap();
    drop(lib);
    let text = dir.read("db/library.json");
    let mut json: serde_json::Value = serde_json::from_str(&text).unwrap();
    assert_eq!(json["separatedGames"], serde_json::json!([us.as_str()]));
    // A file written before #192: no key, nothing separated, the file still reads.
    json.as_object_mut().unwrap().remove("separatedGames");
    dir.write("db/library.json", &json.to_string());
    let lib = Library::open(&dir.path("db"));
    assert_eq!(lib.games().count(), 4);
    assert!(lib.separated().is_empty());
    assert_eq!(lib.families()[0].versions.len(), 3);
    // An id this version cannot parse is skipped, the others kept.
    json["separatedGames"] = serde_json::json!(["not a key", eu.as_str()]);
    dir.write("db/library.json", &json.to_string());
    let lib = Library::open(&dir.path("db"));
    assert!(lib.separated().len() == 1 && lib.is_separated(&eu));
    assert_eq!(lib.families()[0].versions.len(), 2);
}

#[test]
fn a_separation_is_refused_while_the_database_cannot_be_read() {
    let dir = TestDir::new("lib-separated-read-failed");
    let (lib, [eu, ..]) = three_regions(&dir);
    drop(lib);
    fs::rename(dir.path("db/library.json"), dir.path("db/away.json")).unwrap();
    dir.write("db/library.json/inside.txt", "kept");
    let mut lib = Library::open(&dir.path("db"));
    assert!(matches!(
        lib.set_separated(&eu, true),
        Err(ErrorCode::LibraryReadFailed { .. })
    ));
    assert_eq!(dir.read("db/library.json/inside.txt"), "kept");
}

// ---- The time played on the other devices (Trello #185) ----

fn other_devices(game: &GameKey, secs: u64) -> OtherDevices {
    OtherDevices {
        read: vec![DevicePlays {
            device_id: "old-install".into(),
            device: "Galaxy A71".into(),
            games: vec![PlayedGame {
                id: game.clone(),
                play_time_secs: secs,
                last_played: Some(9_000),
            }],
        }],
        present: ["old-install".to_owned()].into(),
    }
}

#[test]
fn the_other_devices_time_survives_reopening_and_adds_to_this_ones() {
    let dir = TestDir::new("lib-elsewhere");
    let (mut lib, [eu, us, ..]) = three_regions(&dir);
    lib.add_play_time(&eu, 600).unwrap();
    lib.mark_played(&eu, 1_000).unwrap();
    // A game not in the library yet (its folder not picked again) keeps its time too.
    let away = GameKey::parse("gba:00ff").unwrap();
    let mut now = other_devices(&eu, 3_600);
    now.read[0].games.push(PlayedGame {
        id: away.clone(),
        play_time_secs: 60,
        last_played: None,
    });
    let changed = lib.set_play_elsewhere(&now).unwrap();
    assert_eq!(changed, {
        let mut both = vec![eu.clone(), away.clone()];
        both.sort();
        both
    });
    drop(lib);
    let mut lib = Library::open(&dir.path("db"));
    let game = lib.game(&eu).unwrap().clone();
    // This device's own time is unchanged: it is what its own list on Drive says.
    assert_eq!(game.play_time_secs, 600);
    assert_eq!(lib.total_play(&game), (4_200, Some(9_000)));
    assert_eq!(lib.play_elsewhere(&away).len(), 1);
    assert!(lib.play_elsewhere(&us).is_empty());
    // The same read again changes and writes nothing.
    let before = dir.read("db/library.json");
    assert!(lib.set_play_elsewhere(&now).unwrap().is_empty());
    assert_eq!(dir.read("db/library.json"), before);
}

#[test]
fn an_older_library_has_no_time_elsewhere() {
    let dir = TestDir::new("lib-elsewhere-older");
    let (lib, [eu, ..]) = three_regions(&dir);
    drop(lib);
    let mut json: serde_json::Value = serde_json::from_str(&dir.read("db/library.json")).unwrap();
    assert!(
        json.get("playElsewhere").is_none(),
        "not written while empty"
    );
    json["playElsewhere"] = serde_json::json!({});
    dir.write("db/library.json", &json.to_string());
    let lib = Library::open(&dir.path("db"));
    let game = lib.game(&eu).unwrap().clone();
    assert_eq!(lib.total_play(&game), (0, None));
}

#[test]
fn the_time_elsewhere_is_refused_while_the_database_cannot_be_read() {
    let dir = TestDir::new("lib-elsewhere-read-failed");
    let (lib, [eu, ..]) = three_regions(&dir);
    drop(lib);
    fs::rename(dir.path("db/library.json"), dir.path("db/away.json")).unwrap();
    dir.write("db/library.json/inside.txt", "kept");
    let mut lib = Library::open(&dir.path("db"));
    assert!(matches!(
        lib.set_play_elsewhere(&other_devices(&eu, 60)),
        Err(ErrorCode::LibraryReadFailed { .. })
    ));
    assert_eq!(dir.read("db/library.json/inside.txt"), "kept");
}

// ---- Document trees (Android's picked folders, Trello #47) ----

/// A folder on disk seen as a document tree: `content://fake/tree/root`, its documents
/// `<tree>/document/<relative path>`. Counts the documents opened; `reachable` off answers every
/// listing with an error (permission given back). `loading` answers a folder's listing (its
/// relative path, "" for the root) «still loading» that many more times; `waits` records the
/// pauses asked for, without pausing.
struct FakeTree {
    root: PathBuf,
    reachable: std::cell::Cell<bool>,
    opened: std::cell::Cell<usize>,
    loading: std::cell::RefCell<std::collections::HashMap<String, usize>>,
    waits: std::cell::RefCell<Vec<std::time::Duration>>,
}

const TREE: &str = "content://fake/tree/root";

impl FakeTree {
    fn new(root: PathBuf) -> Self {
        Self {
            root,
            reachable: std::cell::Cell::new(true),
            opened: std::cell::Cell::new(0),
            loading: Default::default(),
            waits: Default::default(),
        }
    }

    /// The folder `rel` ("" for the root) answers «still loading» `times` more times.
    fn load_slowly(&self, rel: &str, times: usize) {
        self.loading.borrow_mut().insert(rel.to_owned(), times);
    }

    fn file_of(&self, uri: &str) -> PathBuf {
        let rel = uri.strip_prefix(&format!("{TREE}/document/")).unwrap();
        self.root.join(rel)
    }
}

impl super::Documents for FakeTree {
    fn children(
        &self,
        tree: &str,
        dir: Option<&str>,
    ) -> Result<Vec<super::DocEntry>, super::DocumentError> {
        assert_eq!(tree, TREE);
        if !self.reachable.get() {
            return Err(super::DocumentError::other(format!(
                "{tree}: permission gone"
            )));
        }
        let rel = dir.map_or("", |d| {
            d.strip_prefix(&format!("{TREE}/document/")).unwrap()
        });
        if let Some(left) = self.loading.borrow_mut().get_mut(rel).filter(|n| **n > 0) {
            *left -= 1;
            return Err(super::DocumentError {
                kind: std::io::ErrorKind::WouldBlock,
                detail: format!("{tree}: {rel} still loading"),
            });
        }
        let folder = dir.map_or_else(|| self.root.clone(), |d| self.file_of(d));
        let entries = fs::read_dir(&folder).map_err(doc_error)?;
        Ok(entries
            .map(|e| {
                let e = e.unwrap();
                let meta = e.metadata().unwrap();
                let rel = e.path().strip_prefix(&self.root).unwrap().to_owned();
                let rel = rel.to_string_lossy().replace('\\', "/");
                super::DocEntry {
                    uri: format!("{TREE}/document/{rel}"),
                    name: e.file_name().to_string_lossy().into_owned(),
                    size: if meta.is_dir() { 0 } else { meta.len() },
                    mtime: 1000,
                    dir: meta.is_dir(),
                }
            })
            .collect())
    }

    fn entry(&self, uri: &str) -> Result<super::DocEntry, super::DocumentError> {
        if !self.reachable.get() {
            return Err(super::DocumentError {
                kind: std::io::ErrorKind::PermissionDenied,
                detail: format!("{uri}: permission gone"),
            });
        }
        let path = self.file_of(uri);
        let meta = fs::metadata(&path).map_err(doc_error)?;
        Ok(super::DocEntry {
            uri: uri.to_owned(),
            name: path.file_name().unwrap().to_string_lossy().into_owned(),
            size: meta.len(),
            mtime: 1000,
            dir: meta.is_dir(),
        })
    }

    fn wait(&self, pause: std::time::Duration) {
        self.waits.borrow_mut().push(pause);
    }

    fn open(&self, uri: &str) -> Result<super::OpenedDocument, super::DocumentError> {
        self.opened.set(self.opened.get() + 1);
        let file = fs::File::open(self.file_of(uri)).map_err(doc_error)?;
        Ok(super::OpenedDocument {
            file,
            hold: Box::new(()),
        })
    }
}

/// The fake tree's failures as the platform gives them: the kind kept.
fn doc_error(e: std::io::Error) -> super::DocumentError {
    super::DocumentError {
        kind: e.kind(),
        detail: e.to_string(),
    }
}

fn scan_tree(lib: &mut Library, tree: &FakeTree) -> super::ScanReport {
    let outcome = super::scan_with_documents(
        ScanInput {
            folders: Vec::new(),
            trees: vec![TREE.to_owned()],
            files: Vec::new(),
            documents: Vec::new(),
            cache: lib.cache().clone(),
        },
        tree,
        &mut |_, _, _| {},
    );
    lib.apply_scan(outcome, 0).unwrap()
}

#[test]
fn a_document_tree_is_walked_like_a_folder() {
    let dir = TestDir::new("lib-tree");
    write(&dir, "roms/Pocket Quest.gba", &gba_rom("ONE", 0));
    write(&dir, "roms/sub/b.nds", &nds_rom());
    write(&dir, "roms/notes.txt", b"hello");
    write(&dir, "roms/broken.gba", &[1, 2, 3]);
    let tree = FakeTree::new(dir.path("roms"));
    let mut lib = Library::open(&dir.path("db"));
    let report = scan_tree(&mut lib, &tree);
    assert_eq!((report.found, report.added), (2, 2));
    assert!(report.unreachable.is_empty());
    // The text file is never opened; the broken ROM is, and skipped.
    assert_eq!(tree.opened.get(), 3);
    let gba = lib.games().find(|g| g.console == ConsoleId::Gba).unwrap();
    assert_eq!(gba.path, format!("{TREE}/document/Pocket Quest.gba"));
    assert_eq!(gba.folder.as_deref(), Some(TREE));
    // The title comes from the document's name, never from its URI.
    assert_eq!(gba.title, "Pocket Quest");
    let nds = lib.games().find(|g| g.console == ConsoleId::Nds).unwrap();
    assert_eq!(nds.path, format!("{TREE}/document/sub/b.nds"));
    // The same content as a file on disk: the same key.
    assert_eq!(nds.id, identify(&dir.path("roms/sub/b.nds")).unwrap().id);
}

#[test]
fn a_tree_rescan_uses_the_cache_by_uri_size_and_mtime() {
    let dir = TestDir::new("lib-tree-cache");
    write(&dir, "roms/a.gba", &gba_rom("ONE", 0));
    let tree = FakeTree::new(dir.path("roms"));
    let mut lib = Library::open(&dir.path("db"));
    scan_tree(&mut lib, &tree);
    assert_eq!(tree.opened.get(), 1);
    assert!(lib.cache().contains_key(&format!("{TREE}/document/a.gba")));
    scan_tree(&mut lib, &tree);
    assert_eq!(tree.opened.get(), 1, "unchanged: served from the cache");
    write(
        &dir,
        "roms/a.gba",
        &[gba_rom("ONE", 0), vec![0; 16]].concat(),
    );
    scan_tree(&mut lib, &tree);
    assert_eq!(tree.opened.get(), 2, "another size: read again");
    // A document gone from a reachable tree leaves the cache; the game stays, unavailable.
    fs::remove_file(dir.path("roms/a.gba")).unwrap();
    scan_tree(&mut lib, &tree);
    assert!(lib.cache().is_empty());
    assert!(!lib.games().next().unwrap().available);
}

#[test]
fn an_unreachable_tree_keeps_its_games() {
    let dir = TestDir::new("lib-tree-lost");
    write(&dir, "roms/a.gba", &gba_rom("ONE", 0));
    let tree = FakeTree::new(dir.path("roms"));
    let mut lib = Library::open(&dir.path("db"));
    scan_tree(&mut lib, &tree);
    let id = lib.games().next().unwrap().id.clone();
    lib.add_play_time(&id, 60).unwrap();

    tree.reachable.set(false);
    let report = scan_tree(&mut lib, &tree);
    assert_eq!(report.unreachable, vec![TREE.to_owned()]);
    let game = lib.game(&id).unwrap();
    assert!(!game.available);
    assert_eq!(game.play_time_secs, 60);
    assert_eq!(lib.cache().len(), 1, "kept for when it comes back");

    tree.reachable.set(true);
    assert_eq!(scan_tree(&mut lib, &tree).added, 0);
    assert!(lib.game(&id).unwrap().available);
}

#[test]
fn a_listing_still_loading_is_asked_again_after_a_pause() {
    let dir = TestDir::new("lib-tree-loading");
    write(&dir, "roms/a.gba", &gba_rom("ONE", 0));
    let tree = FakeTree::new(dir.path("roms"));
    tree.load_slowly("", 2);
    let mut lib = Library::open(&dir.path("db"));
    let report = scan_tree(&mut lib, &tree);
    assert_eq!((report.found, report.added), (1, 1));
    assert_eq!(*tree.waits.borrow(), secs(&[1, 2]));
}

/// Pauses of whole seconds.
fn secs(each: &[u64]) -> Vec<std::time::Duration> {
    each.iter()
        .map(|s| std::time::Duration::from_secs(*s))
        .collect()
}

#[test]
fn the_folders_of_a_tree_share_one_loading_budget() {
    let dir = TestDir::new("lib-tree-budget");
    write(&dir, "roms/a/a.gba", &gba_rom("ONE", 0));
    write(&dir, "roms/b/b.gba", &gba_rom("TWO", 0));
    let tree = FakeTree::new(dir.path("roms"));
    tree.load_slowly("a", 1);
    tree.load_slowly("b", 1);
    let mut lib = Library::open(&dir.path("db"));
    assert_eq!(scan_tree(&mut lib, &tree).found, 2);
    assert_eq!(*tree.waits.borrow(), secs(&[1, 1]));
}

#[test]
fn a_deep_tree_still_loading_stops_waiting_once_its_budget_is_spent() {
    let dir = TestDir::new("lib-tree-budget-spent");
    let mut lib = Library::open(&dir.path("db"));
    for i in 0..9u8 {
        write(&dir, &format!("roms/f{i}/g.gba"), &gba_rom("ONE", i));
    }
    let tree = FakeTree::new(dir.path("roms"));
    assert_eq!(scan_tree(&mut lib, &tree).found, 9);
    for i in 0..9 {
        tree.load_slowly(&format!("f{i}"), 1);
    }
    let outcome = super::scan_with_documents(
        ScanInput {
            folders: Vec::new(),
            trees: vec![TREE.to_owned()],
            files: Vec::new(),
            documents: Vec::new(),
            cache: lib.cache().clone(),
        },
        &tree,
        &mut |_, _, _| {},
    );
    // One second for each of the first seven folders, then none for the last two.
    assert_eq!(*tree.waits.borrow(), secs(&[1; 7]));
    assert_eq!(outcome.not_ready, vec![TREE.to_owned()]);
    assert_eq!(outcome.found.len(), 7);
    lib.apply_scan(outcome, 0).unwrap();
    assert!(lib.games().all(|g| g.available));
}

#[test]
fn a_tree_still_loading_keeps_its_games_and_is_not_unreachable() {
    let dir = TestDir::new("lib-tree-not-ready");
    write(&dir, "roms/a.gba", &gba_rom("ONE", 0));
    let tree = FakeTree::new(dir.path("roms"));
    let mut lib = Library::open(&dir.path("db"));
    assert_eq!(scan_tree(&mut lib, &tree).found, 1);

    // The library holds the tree's game: a scan while it is still loading loses none.
    tree.load_slowly("", usize::MAX);
    let report = scan_tree(&mut lib, &tree);
    assert!(report.unreachable.is_empty());
    assert_eq!(report.found, 0);
    assert!(lib.games().next().unwrap().available);
    assert_eq!(lib.cache().len(), 1, "kept for the next scan");
    assert_eq!(*tree.waits.borrow(), secs(&[1, 2, 4]));

    // A folder just added while its provider is still loading: no game yet, and no error.
    let empty = TestDir::new("lib-tree-not-ready-new");
    let mut fresh = Library::open(&empty.path("db"));
    let report = scan_tree(&mut fresh, &tree);
    assert_eq!((report.found, report.unreachable.len()), (0, 0));
}

#[test]
fn a_subfolder_still_loading_keeps_the_trees_games() {
    let dir = TestDir::new("lib-tree-sub-not-ready");
    write(&dir, "roms/a.gba", &gba_rom("ONE", 0));
    write(&dir, "roms/sub/b.nds", &nds_rom());
    write(&dir, "roms/sub2/c.gba", &gba_rom("TWO", 0));
    let tree = FakeTree::new(dir.path("roms"));
    let mut lib = Library::open(&dir.path("db"));
    assert_eq!(scan_tree(&mut lib, &tree).found, 3);

    tree.load_slowly("sub", usize::MAX);
    tree.load_slowly("sub2", usize::MAX);
    let outcome = super::scan_with_documents(
        ScanInput {
            folders: Vec::new(),
            trees: vec![TREE.to_owned()],
            files: Vec::new(),
            documents: Vec::new(),
            cache: lib.cache().clone(),
        },
        &tree,
        &mut |_, _, _| {},
    );
    assert_eq!(outcome.not_ready, vec![TREE.to_owned()]);
    assert!(outcome.unreachable.is_empty());
    // The first folder spends the tree's budget: the second is not waited for.
    assert_eq!(*tree.waits.borrow(), secs(&[1, 2, 4]));
    let report = lib.apply_scan(outcome, 0).unwrap();
    assert_eq!(report.found, 1);
    assert!(lib.games().all(|g| g.available));
    assert_eq!(lib.cache().len(), 3);
}

#[test]
fn without_documents_a_tree_is_unreachable() {
    let outcome = scan(
        ScanInput {
            folders: Vec::new(),
            trees: vec![TREE.to_owned()],
            files: Vec::new(),
            documents: Vec::new(),
            cache: Default::default(),
        },
        &mut |_, _, _| {},
    );
    assert_eq!(outcome.unreachable, vec![TREE.to_owned()]);
    assert_eq!(outcome.folders, vec![TREE.to_owned()]);
}

// ---- Documents added on their own (Android: picked with «Aggiungi dei file») ----

/// Scans only the documents `uris`, picked one by one: no folder, no tree.
fn scan_documents(lib: &mut Library, docs: &FakeTree, uris: &[String]) -> super::ScanReport {
    let outcome = super::scan_with_documents(
        ScanInput {
            folders: Vec::new(),
            trees: Vec::new(),
            files: Vec::new(),
            documents: uris.to_vec(),
            cache: lib.cache().clone(),
        },
        docs,
        &mut |_, _, _| {},
    );
    lib.apply_scan(outcome, 0).unwrap()
}

#[test]
fn a_document_added_on_its_own_joins_the_library_with_no_folder() {
    let dir = TestDir::new("lib-doc-single");
    write(&dir, "dl/Pocket Quest.gba", &gba_rom("ONE", 0));
    write(&dir, "dl/notes.txt", b"hello");
    let docs = FakeTree::new(dir.path("dl"));
    let gba = format!("{TREE}/document/Pocket Quest.gba");
    let txt = format!("{TREE}/document/notes.txt");
    let mut lib = Library::open(&dir.path("db"));
    let report = scan_documents(&mut lib, &docs, &[gba.clone(), txt]);
    assert_eq!((report.found, report.added), (1, 1));
    assert!(report.unreachable.is_empty(), "a document is not a folder");
    assert_eq!(docs.opened.get(), 1, "the text file is never opened");
    let game = lib.games().next().unwrap();
    assert_eq!(game.path, gba);
    assert_eq!(game.folder, None);
    assert!(game.available && game.listed);
    // Its title from the document's name; the same key as the file on disk.
    assert_eq!(game.title, "Pocket Quest");
    assert_eq!(
        game.id,
        identify(&dir.path("dl/Pocket Quest.gba")).unwrap().id
    );
    // The next scan finds it among the single files and reads it from the cache.
    let again: Vec<String> = lib
        .single_files()
        .iter()
        .map(|p| p.to_string_lossy().into_owned())
        .collect();
    assert_eq!(again, vec![gba.clone()]);
    scan_documents(&mut lib, &docs, &again);
    assert_eq!(docs.opened.get(), 1, "unchanged: served from the cache");
}

#[test]
fn a_document_on_its_own_that_cannot_be_read_stays_with_its_play_time() {
    let dir = TestDir::new("lib-doc-lost");
    write(&dir, "dl/a.gba", &gba_rom("ONE", 0));
    let docs = FakeTree::new(dir.path("dl"));
    let uri = format!("{TREE}/document/a.gba");
    let mut lib = Library::open(&dir.path("db"));
    scan_documents(&mut lib, &docs, std::slice::from_ref(&uri));
    let id = lib.games().next().unwrap().id.clone();
    lib.add_play_time(&id, 60).unwrap();

    // The permission taken back: unavailable, kept, its cache entry kept for its return.
    docs.reachable.set(false);
    scan_documents(&mut lib, &docs, std::slice::from_ref(&uri));
    let game = lib.game(&id).unwrap();
    assert!(!game.available);
    assert!(game.listed);
    assert_eq!(game.play_time_secs, 60);
    assert!(
        lib.cache().contains_key(&uri),
        "kept for when it comes back"
    );

    docs.reachable.set(true);
    assert_eq!(
        scan_documents(&mut lib, &docs, std::slice::from_ref(&uri)).added,
        0
    );
    assert!(lib.game(&id).unwrap().available);
    assert_eq!(docs.opened.get(), 1, "back unchanged: still from the cache");
}

#[test]
fn without_documents_a_document_on_its_own_is_not_found() {
    let outcome = scan(
        ScanInput {
            folders: Vec::new(),
            trees: Vec::new(),
            files: Vec::new(),
            documents: vec![format!("{TREE}/document/a.gba")],
            cache: Default::default(),
        },
        &mut |_, _, _| {},
    );
    assert!(outcome.found.is_empty());
    assert!(outcome.unreachable.is_empty());
}

// ---- A cloud provider that does not answer (#420) ----

const LOCAL_TREE: &str = "content://com.android.externalstorage.documents/tree/primary%3AROMs";
const CLOUD_TREE: &str = "content://com.google.android.apps.docs.storage/tree/drive";

/// Two picked trees: the device's own storage, and a cloud provider's. While `stuck`, the cloud's
/// `open` waits for a download that never comes and gives up after `WAIT`, as the platform does at
/// its deadline (`DocumentError` of kind `TimedOut`).
struct TwoProviders {
    local: PathBuf,
    cloud: PathBuf,
    stuck: std::cell::Cell<bool>,
    /// The cloud tree answers every listing «still loading».
    cloud_loading: std::cell::Cell<bool>,
    /// The modification time every document shows: bumped, a file counts as changed.
    mtime: std::cell::Cell<u64>,
    cloud_opens: std::cell::Cell<usize>,
    local_opens: std::cell::Cell<usize>,
}

/// The stand-in for the deadline: long enough to be a wait, short enough for a test.
const WAIT: std::time::Duration = std::time::Duration::from_millis(30);

impl TwoProviders {
    fn new(dir: &TestDir) -> Self {
        Self {
            local: dir.path("local"),
            cloud: dir.path("cloud"),
            stuck: std::cell::Cell::new(false),
            cloud_loading: std::cell::Cell::new(false),
            mtime: std::cell::Cell::new(1000),
            cloud_opens: std::cell::Cell::new(0),
            local_opens: std::cell::Cell::new(0),
        }
    }

    fn root_of(&self, tree: &str) -> &Path {
        if tree == CLOUD_TREE {
            &self.cloud
        } else {
            &self.local
        }
    }

    fn file_of(&self, uri: &str) -> PathBuf {
        let (tree, rel) = uri.split_once("/document/").unwrap();
        self.root_of(tree).join(rel)
    }
}

impl super::Documents for TwoProviders {
    fn children(
        &self,
        tree: &str,
        dir: Option<&str>,
    ) -> Result<Vec<super::DocEntry>, super::DocumentError> {
        if tree == CLOUD_TREE && self.cloud_loading.get() {
            return Err(super::DocumentError {
                kind: std::io::ErrorKind::WouldBlock,
                detail: format!("{tree}: still loading"),
            });
        }
        let root = self.root_of(tree);
        let folder = dir.map_or_else(|| root.to_path_buf(), |d| self.file_of(d));
        let mut entries = Vec::new();
        for e in fs::read_dir(&folder).map_err(doc_error)? {
            let e = e.unwrap();
            let meta = e.metadata().unwrap();
            let rel = e.path().strip_prefix(root).unwrap().to_owned();
            entries.push(super::DocEntry {
                uri: format!(
                    "{tree}/document/{}",
                    rel.to_string_lossy().replace('\\', "/")
                ),
                name: e.file_name().to_string_lossy().into_owned(),
                size: if meta.is_dir() { 0 } else { meta.len() },
                mtime: self.mtime.get(),
                dir: meta.is_dir(),
            });
        }
        Ok(entries)
    }

    fn entry(&self, uri: &str) -> Result<super::DocEntry, super::DocumentError> {
        Err(super::DocumentError::other(format!("{uri}: not used here")))
    }

    fn wait(&self, _pause: std::time::Duration) {}

    fn open(&self, uri: &str) -> Result<super::OpenedDocument, super::DocumentError> {
        if uri.starts_with(CLOUD_TREE) {
            self.cloud_opens.set(self.cloud_opens.get() + 1);
            if self.stuck.get() {
                // Nobody ever sends: the wait ends at the deadline.
                let (_never, wait) = std::sync::mpsc::channel::<()>();
                let _ = wait.recv_timeout(WAIT);
                return Err(super::DocumentError {
                    kind: std::io::ErrorKind::TimedOut,
                    detail: format!("{uri}: the provider did not open it in time"),
                });
            }
        } else {
            self.local_opens.set(self.local_opens.get() + 1);
        }
        let file = fs::File::open(self.file_of(uri)).map_err(doc_error)?;
        Ok(super::OpenedDocument {
            file,
            hold: Box::new(()),
        })
    }
}

/// Scans the cloud tree then the local one (the order a user who picked Drive first has).
fn scan_providers(lib: &mut Library, docs: &TwoProviders) -> super::ScanReport {
    let outcome = super::scan_with_documents(
        ScanInput {
            folders: Vec::new(),
            trees: vec![CLOUD_TREE.to_owned(), LOCAL_TREE.to_owned()],
            files: Vec::new(),
            documents: Vec::new(),
            cache: lib.cache().clone(),
        },
        docs,
        &mut |_, _, _| {},
    );
    lib.apply_scan(outcome, 0).unwrap()
}

#[test]
fn a_tree_still_loading_does_not_keep_a_ready_trees_missing_game() {
    let dir = TestDir::new("lib-tree-loading-beside-ready");
    write(&dir, "cloud/c.gba", &gba_rom("ONE", 0));
    write(&dir, "local/l.gba", &gba_rom("TWO", 1));
    let docs = TwoProviders::new(&dir);
    let mut lib = Library::open(&dir.path("db"));
    assert_eq!(scan_providers(&mut lib, &docs).found, 2);

    fs::remove_file(dir.path("local/l.gba")).unwrap();
    docs.cloud_loading.set(true);
    scan_providers(&mut lib, &docs);
    let available = |tree: &str| {
        lib.games()
            .find(|g| g.folder.as_deref() == Some(tree))
            .unwrap()
            .available
    };
    assert!(available(CLOUD_TREE), "still loading: kept");
    assert!(!available(LOCAL_TREE), "ready, and its file gone");
}

#[test]
fn a_document_the_provider_does_not_open_in_time_is_counted_and_the_scan_ends() {
    let dir = TestDir::new("lib-cloud-stuck");
    write(&dir, "cloud/a.gba", &gba_rom("ONE", 0));
    write(&dir, "local/a.gba", &gba_rom("ONE", 0));
    write(&dir, "local/b.gba", &gba_rom("TWO", 1));
    let docs = TwoProviders::new(&dir);
    docs.stuck.set(true);
    let mut lib = Library::open(&dir.path("db"));
    let report = scan_providers(&mut lib, &docs);
    assert_eq!(report.skipped.unavailable, 1);
    assert_eq!(report.skipped.unrecognised, 0, "not a broken file");
    assert!(report.unreachable.is_empty(), "the tree itself listed fine");
    // The local copies are found: the same game, kept at the local path.
    assert_eq!((report.found, report.added), (2, 2));
    let one = identify(&dir.path("local/a.gba")).unwrap().id;
    let game = lib.game(&one).unwrap();
    assert_eq!(game.path, format!("{LOCAL_TREE}/document/a.gba"));
    assert!(game.available);
    assert_eq!(docs.cloud_opens.get(), 1);
}

#[test]
fn a_document_that_timed_out_keeps_its_game_and_its_cache_entry() {
    let dir = TestDir::new("lib-cloud-kept");
    write(&dir, "cloud/a.gba", &gba_rom("ONE", 0));
    write(&dir, "local/b.gba", &gba_rom("TWO", 1));
    let docs = TwoProviders::new(&dir);
    let mut lib = Library::open(&dir.path("db"));
    scan_providers(&mut lib, &docs);
    let cloud_uri = format!("{CLOUD_TREE}/document/a.gba");
    let id = lib.game_at(&cloud_uri).unwrap().id.clone();
    lib.add_play_time(&id, 60).unwrap();
    assert!(lib.cache().contains_key(&cloud_uri));

    // The file changed on Drive (another time: read again) and Drive does not answer.
    docs.mtime.set(2000);
    docs.stuck.set(true);
    let report = scan_providers(&mut lib, &docs);
    assert_eq!(report.skipped.unavailable, 1);
    let game = lib.game(&id).unwrap();
    assert!(game.available, "not known to be gone: left as it was");
    assert_eq!(game.path, cloud_uri);
    assert_eq!(game.play_time_secs, 60);
    assert!(lib.cache().contains_key(&cloud_uri), "kept as it was");

    // Drive answers again: read, found, unchanged identity.
    docs.stuck.set(false);
    let report = scan_providers(&mut lib, &docs);
    assert_eq!((report.skipped.unavailable, report.added), (0, 0));
    assert!(lib.game(&id).unwrap().available);
}

#[test]
fn a_provider_that_keeps_timing_out_is_not_asked_for_every_document() {
    let dir = TestDir::new("lib-cloud-giveup");
    for n in 0..6u8 {
        write(&dir, &format!("cloud/{n}.gba"), &gba_rom("GAME", n));
    }
    fs::create_dir_all(dir.path("local")).unwrap();
    let docs = TwoProviders::new(&dir);
    docs.stuck.set(true);
    let mut lib = Library::open(&dir.path("db"));
    let report = scan_providers(&mut lib, &docs);
    assert_eq!(report.skipped.unavailable, 6);
    assert_eq!(docs.cloud_opens.get(), 3, "the rest are not tried");
    assert_eq!(report.found, 0);
}

#[test]
fn the_local_copy_is_kept_over_a_cloud_one_whatever_the_scan_order() {
    let dir = TestDir::new("lib-cloud-rank");
    write(&dir, "cloud/a.gba", &gba_rom("ONE", 0));
    write(&dir, "local/a.gba", &gba_rom("ONE", 0));
    let docs = TwoProviders::new(&dir);
    let mut lib = Library::open(&dir.path("db"));
    // The cloud copy is found first (its tree comes first) and the game is recorded there.
    let outcome = super::scan_with_documents(
        ScanInput {
            folders: Vec::new(),
            trees: vec![CLOUD_TREE.to_owned()],
            files: Vec::new(),
            documents: Vec::new(),
            cache: lib.cache().clone(),
        },
        &docs,
        &mut |_, _, _| {},
    );
    lib.apply_scan(outcome, 0).unwrap();
    let id = identify(&dir.path("local/a.gba")).unwrap().id;
    assert_eq!(
        lib.game(&id).unwrap().path,
        format!("{CLOUD_TREE}/document/a.gba")
    );
    // Both trees now: the game moves to the local copy, though it was recorded on the cloud one,
    // and stays there on every scan after.
    for trees in [
        [CLOUD_TREE, LOCAL_TREE],
        [LOCAL_TREE, CLOUD_TREE],
        [CLOUD_TREE, LOCAL_TREE],
    ] {
        let outcome = super::scan_with_documents(
            ScanInput {
                folders: Vec::new(),
                trees: trees.iter().map(|t| (*t).to_owned()).collect(),
                files: Vec::new(),
                documents: Vec::new(),
                cache: lib.cache().clone(),
            },
            &docs,
            &mut |_, _, _| {},
        );
        lib.apply_scan(outcome, 0).unwrap();
        assert_eq!(
            lib.game(&id).unwrap().path,
            format!("{LOCAL_TREE}/document/a.gba")
        );
    }
}

#[test]
fn a_location_ranks_by_the_provider_that_serves_it() {
    use super::scan::location_rank;
    assert_eq!(location_rank("/home/me/roms/a.gba"), 0);
    assert_eq!(location_rank(r"C:\roms\a.gba"), 0);
    assert_eq!(location_rank(&format!("{LOCAL_TREE}/document/a.gba")), 0);
    assert_eq!(
        location_rank("content://com.android.providers.downloads.documents/document/msf%3A12"),
        0
    );
    assert_eq!(
        location_rank("content://0@com.android.externalstorage.documents/document/primary%3Aa"),
        0
    );
    assert_eq!(location_rank(&format!("{CLOUD_TREE}/document/a.gba")), 1);
    assert_eq!(location_rank("content://some.other.provider/document/1"), 1);
}
