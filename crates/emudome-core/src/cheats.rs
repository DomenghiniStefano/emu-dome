//! The cheats of each game (L08, Trello #287): codes the user types or imports from a RetroArch
//! `.cht` file, each with a name and an on / off switch, sent to the core while the game runs.
//!
//! Kept in the game's own saves folder ([`GameFiles::cheats`], `cheats.json`,
//! `{ "$schema": 1, "cheats": [{ "name", "code", "enabled" }] }`), keyed by its `GameKey` like
//! everything stored per game, and carried by the Drive sync with the rest of that folder. The
//! shell reads and writes it off the emulation thread ([`read`], [`write`]); the session only
//! sends the codes ([`enabled_codes`]) to the core, at the start and at every change
//! (`Command::SetCheats`). A file that cannot be read is never overwritten: a change is refused
//! until it reads again (engineering rule 1).
//!
//! Which cores take cheats ([`supported`]): mGBA (GB, GBC, GBA) and melonDS DS (NDS) through
//! `retro_cheat_set`; Azahar (3DS) does not implement libretro cheats, so the 3DS has none
//! (shown disabled with the reason). No cheat database ships with EmuDome: the codes are the
//! user's own, typed or imported.
//!
//! Each code carries the format the user chose ([`CheatFormat`], those of its console in
//! [`formats`]). The format drives [`check`], the editor's pure validator, and what the list says;
//! the cores get no hint, since `retro_cheat_set` takes the code alone: mGBA tells the shapes apart
//! itself (on the GBA, GameShark from Action Replay by the first such code of the whole list).
//!
//! The core's form of a code ([`core_code`]): its lines trimmed, blank ones dropped, the words of
//! a line separated by one space, a GBA / DS code written without its space split in two (mGBA's
//! libretro port cuts codes at fixed places), the lines joined by `+` (RetroArch's form). mGBA splits on
//! whitespace and `+`; melonDS DS accepts 8-digit words separated by `+`, `-` and whitespace but
//! refuses a code that ends in a separator, hence nothing trailing.
//!
//! melonDS keeps the codes and runs them each time the emulated ARM7 takes the VBlank interrupt,
//! as a real Action Replay does: a program that never takes it gets no cheat at all, whatever the
//! host sends (the DS test ROM before #413; `tests/nds_cheats_rom.rs` checks it now).

use std::io;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::console::ConsoleId;
use crate::core::GameFiles;
use crate::write_atomic;

/// The layout of `cheats.json` this version writes and reads.
const SCHEMA: u32 = 1;

/// The largest `.cht` file read for an import: RetroArch's biggest are well under this.
pub const MAX_IMPORT_BYTES: u64 = 4 * 1024 * 1024;

/// What a code is written as, the editor's «Formato».
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum CheatFormat {
    /// Any shape the console's core recognises; what a file written before formats reads as, and
    /// what an imported code gets.
    #[default]
    Auto,
    GameShark,
    ActionReplay,
    CodeBreaker,
    GameGenie,
}

/// Why a line of a code is not of its format.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum CheatProblemReason {
    /// A character the format does not use.
    Characters,
    /// The right characters in groups of the wrong length.
    Length,
    /// The first half of a code with no second one.
    Incomplete,
}

/// One malformed line of a code.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
pub struct CheatProblem {
    /// Counted from 1, blank lines included, as the editor shows them.
    pub line: u32,
    pub reason: CheatProblemReason,
}

/// One cheat of a game.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct Cheat {
    /// The user's name for it (may be empty: the interface shows the code then).
    pub name: String,
    /// The code as the user wrote it: one or more lines ([`core_code`] is what the core gets).
    pub code: String,
    pub enabled: bool,
    #[serde(default)]
    pub format: CheatFormat,
}

#[derive(Serialize, Deserialize)]
struct Stored {
    #[serde(rename = "$schema")]
    schema: u32,
    cheats: Vec<Cheat>,
}

/// Whether the core of `console` takes cheats.
pub fn supported(console: ConsoleId) -> bool {
    match console {
        ConsoleId::Gb | ConsoleId::Gbc | ConsoleId::Gba | ConsoleId::Nds => true,
        // Azahar's libretro core has no `retro_cheat_set` support.
        ConsoleId::N3ds => false,
    }
}

/// The formats the editor offers for `console`, the first one a new code starts with.
pub fn formats(console: ConsoleId) -> &'static [CheatFormat] {
    use CheatFormat::{ActionReplay, Auto, CodeBreaker, GameGenie, GameShark};
    match console {
        ConsoleId::Gb | ConsoleId::Gbc => &[Auto, GameShark, GameGenie],
        ConsoleId::Gba => &[Auto, GameShark, ActionReplay, CodeBreaker],
        ConsoleId::Nds => &[ActionReplay],
        ConsoleId::N3ds => &[],
    }
}

fn is_hex(word: &str) -> bool {
    !word.is_empty() && word.bytes().all(|b| b.is_ascii_hexdigit())
}

/// The lines of `code` that are not `format` codes of `console`, one problem a line, in order. A
/// code with nothing in it has none (it is refused as empty, [`cleaned`]).
pub fn check(console: ConsoleId, format: CheatFormat, code: &str) -> Vec<CheatProblem> {
    match console {
        ConsoleId::Gb | ConsoleId::Gbc => check_words(format, code),
        ConsoleId::Gba => {
            // The digits of a code's second half, after its 8-digit address.
            let second: &[usize] = match format {
                CheatFormat::Auto => &[4, 8],
                CheatFormat::GameShark | CheatFormat::ActionReplay => &[8],
                CheatFormat::CodeBreaker => &[4],
                CheatFormat::GameGenie => &[],
            };
            check_pairs(code, second, &['+'])
        }
        ConsoleId::Nds => check_pairs(code, &[8], &['+', '-']),
        ConsoleId::N3ds => Vec::new(),
    }
}

/// The words of a line: split at whitespace and at `separators`.
fn words<'a>(line: &'a str, separators: &'a [char]) -> impl Iterator<Item = &'a str> {
    line.split(move |c: char| c.is_whitespace() || separators.contains(&c))
        .filter(|word| !word.is_empty())
}

/// GB / GBC: every word is a whole code.
fn check_words(format: CheatFormat, code: &str) -> Vec<CheatProblem> {
    let (shark, genie) = match format {
        CheatFormat::Auto => (true, true),
        CheatFormat::GameShark => (true, false),
        CheatFormat::GameGenie => (false, true),
        CheatFormat::ActionReplay | CheatFormat::CodeBreaker => (false, false),
    };
    let fits = |word: &str| {
        let groups: Vec<&str> = word.split('-').collect();
        (shark && word.len() == 8 && is_hex(word))
            || (genie
                && matches!(groups.len(), 2 | 3)
                && groups.iter().all(|g| g.len() == 3 && is_hex(g)))
    };
    let mut problems = Vec::new();
    for (line, text) in (1..).zip(code.lines()) {
        if let Some(word) = words(text, &['+']).find(|word| !fits(word)) {
            let known = word
                .chars()
                .all(|c| c.is_ascii_hexdigit() || (genie && c == '-'));
            let reason = if known {
                CheatProblemReason::Length
            } else {
                CheatProblemReason::Characters
            };
            problems.push(CheatProblem { line, reason });
        }
    }
    problems
}

/// GBA / NDS: a code is an 8-digit address and a value of one of the `second` lengths, in one word
/// or in two. The two may be on different lines (a `.cht`'s `+` becomes a new line).
fn check_pairs(code: &str, second: &[usize], separators: &[char]) -> Vec<CheatProblem> {
    let mut problems = Vec::new();
    // The line of an address still waiting for its value.
    let mut open: Option<u32> = None;
    for (line, text) in (1..).zip(code.lines()) {
        for word in words(text, separators) {
            let reason = if !is_hex(word) {
                Some(CheatProblemReason::Characters)
            } else if open.is_some() {
                (!second.contains(&word.len())).then_some(CheatProblemReason::Length)
            } else if word.len() == 8 || second.iter().any(|n| word.len() == 8 + n) {
                None
            } else {
                Some(CheatProblemReason::Length)
            };
            if let Some(reason) = reason {
                problems.push(CheatProblem { line, reason });
                open = None;
                break;
            }
            open = match open {
                Some(_) => None,
                None => (word.len() == 8).then_some(line),
            };
        }
    }
    if let Some(line) = open {
        problems.push(CheatProblem {
            line,
            reason: CheatProblemReason::Incomplete,
        });
    }
    problems.sort_by_key(|p| p.line);
    problems
}

/// The first malformed line among the cheats that name a format. An `Auto` one is never refused
/// here: imported and older codes must still be switched, removed and put back (the editor checks
/// what the user types, [`check`]).
pub fn malformed_line(console: ConsoleId, cheats: &[Cheat]) -> Option<u32> {
    cheats
        .iter()
        .filter(|c| c.format != CheatFormat::Auto)
        .find_map(|c| check(console, c.format, &c.code).first().map(|p| p.line))
}

/// What a game's `cheats.json` says.
#[derive(Debug)]
pub enum Found {
    /// No file: the game has no cheats.
    Missing,
    Cheats(Vec<Cheat>),
    /// There but unreadable (an I/O error, not JSON, a newer layout).
    Unreadable(io::Error),
}

/// Reads a game's cheats file.
pub fn read(files: &GameFiles) -> Found {
    let bytes = match std::fs::read(files.cheats()) {
        Ok(bytes) => bytes,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Found::Missing,
        Err(e) => return Found::Unreadable(e),
    };
    match serde_json::from_slice::<Stored>(&bytes) {
        Ok(s) if s.schema <= SCHEMA => Found::Cheats(s.cheats),
        Ok(s) => Found::Unreadable(io::Error::other(format!(
            "layout {} is newer than {SCHEMA}",
            s.schema
        ))),
        Err(e) => Found::Unreadable(io::Error::new(io::ErrorKind::InvalidData, e)),
    }
}

/// The codes a game starts with: its enabled cheats in the core's form; none when the file is
/// missing or unreadable (logged, left as it is).
pub fn restore(files: &GameFiles) -> Vec<String> {
    match read(files) {
        Found::Cheats(cheats) => enabled_codes(&cheats),
        Found::Missing => Vec::new(),
        Found::Unreadable(e) => {
            log::warn!(
                "cheats of {} unreadable, none applied, file left as it is: {e}",
                files.dir().display()
            );
            Vec::new()
        }
    }
}

/// Records `cheats` as the game's cheats, atomically.
pub fn write(files: &GameFiles, cheats: &[Cheat]) -> io::Result<()> {
    let bytes = serde_json::to_vec_pretty(&Stored {
        schema: SCHEMA,
        cheats: cheats.to_vec(),
    })
    .map_err(io::Error::other)?;
    write_atomic(&files.cheats(), &bytes)
}

/// `code` in the form the cores take (see the module comment); empty when it has no words.
pub fn core_code(code: &str) -> String {
    code.lines()
        .map(|line| {
            line.split_whitespace()
                .map(spaced)
                .collect::<Vec<_>>()
                .join(" ")
        })
        .filter(|line| !line.is_empty())
        .collect::<Vec<_>>()
        .join("+")
}

/// A GBA / DS code written as one word (16 or 12 hex digits) with its space; anything else as it
/// is (no GB code has these lengths).
fn spaced(word: &str) -> String {
    match word.len() {
        12 | 16 if is_hex(word) => format!("{} {}", &word[..8], &word[8..]),
        _ => word.to_owned(),
    }
}

/// The cheats as the user means them: name and code trimmed. `None` when one has no code.
pub fn cleaned(cheats: Vec<Cheat>) -> Option<Vec<Cheat>> {
    cheats
        .into_iter()
        .map(|c| {
            let code = c.code.trim().to_owned();
            (!core_code(&code).is_empty()).then(|| Cheat {
                name: c.name.trim().to_owned(),
                code,
                enabled: c.enabled,
                format: c.format,
            })
        })
        .collect()
}

/// What the core gets: the enabled cheats' codes, in order, in its form.
pub fn enabled_codes(cheats: &[Cheat]) -> Vec<String> {
    cheats
        .iter()
        .filter(|c| c.enabled)
        .map(|c| core_code(&c.code))
        .filter(|code| !code.is_empty())
        .collect()
}

/// The cheats of a RetroArch `.cht` file (`cheatN_desc`, `cheatN_code`, `cheatN_enable`), in
/// their numbers' order. Entries without a code (RetroArch's own memory cheats, which set an
/// address and a value instead) are left out; `+` in a code becomes a new line.
pub fn parse_cht(text: &str) -> Vec<Cheat> {
    let mut found: std::collections::BTreeMap<u32, Cheat> = std::collections::BTreeMap::new();
    for line in text.lines() {
        let Some((key, value)) = line.split_once('=') else {
            continue;
        };
        let Some((index, field)) = key
            .trim()
            .strip_prefix("cheat")
            .and_then(|rest| rest.split_once('_'))
        else {
            continue;
        };
        let Ok(index) = index.parse::<u32>() else {
            continue;
        };
        let value = value.trim();
        let value = value
            .strip_prefix('"')
            .and_then(|v| v.strip_suffix('"'))
            .unwrap_or(value);
        let cheat = found.entry(index).or_insert_with(|| Cheat {
            name: String::new(),
            code: String::new(),
            enabled: false,
            format: CheatFormat::Auto,
        });
        match field {
            "desc" => cheat.name = value.trim().to_owned(),
            "code" => {
                cheat.code = value
                    .split('+')
                    .map(str::trim)
                    .collect::<Vec<_>>()
                    .join("\n")
            }
            "enable" => cheat.enabled = value.eq_ignore_ascii_case("true"),
            _ => {}
        }
    }
    found
        .into_values()
        .filter(|c| !core_code(&c.code).is_empty())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::{
        check, cleaned, core_code, enabled_codes, formats, malformed_line, parse_cht, read,
        restore, supported, write, Cheat, CheatFormat, CheatProblem, CheatProblemReason, Found,
    };
    use crate::console::ConsoleId;
    use crate::core::GameFiles;
    use crate::settings::test_dir::TestDir;
    use crate::GameKey;

    fn files(dir: &TestDir) -> GameFiles {
        GameFiles::new(&dir.path("saves"), &GameKey::parse("gba:1a").unwrap())
    }

    fn cheat(name: &str, code: &str, enabled: bool) -> Cheat {
        Cheat {
            name: name.into(),
            code: code.into(),
            enabled,
            format: CheatFormat::Auto,
        }
    }

    fn bad(line: u32, reason: CheatProblemReason) -> CheatProblem {
        CheatProblem { line, reason }
    }

    #[test]
    fn the_cores_get_one_line_per_code_line_joined_by_plus_with_nothing_trailing() {
        assert_eq!(
            core_code("  02000000   00000063 \r\n\n12000004 00000001\n"),
            "02000000 00000063+12000004 00000001"
        );
        assert_eq!(core_code("01FF39D3"), "01FF39D3");
        assert_eq!(core_code("ABC-DEF-GHI"), "ABC-DEF-GHI");
        assert_eq!(core_code(" \n \n"), "");
    }

    #[test]
    fn only_the_enabled_cheats_reach_the_core_in_order() {
        let cheats = [
            cheat("a", "11111111 22222222", true),
            cheat("b", "33333333 44444444", false),
            cheat("c", "55555555\n66666666", true),
        ];
        assert_eq!(
            enabled_codes(&cheats),
            ["11111111 22222222", "55555555+66666666"]
        );
    }

    #[test]
    fn a_cheat_without_a_code_is_refused_and_names_and_codes_are_trimmed() {
        assert_eq!(
            cleaned(vec![cheat("  Soldi  ", " 1234 \n", true)]),
            Some(vec![cheat("Soldi", "1234", true)])
        );
        assert_eq!(cleaned(vec![cheat("x", " \n ", true)]), None);
    }

    #[test]
    fn written_cheats_are_read_back_and_a_game_without_them_has_none() {
        let dir = TestDir::new("cheats-roundtrip");
        let files = files(&dir);
        assert!(matches!(read(&files), Found::Missing));
        assert!(restore(&files).is_empty());
        let cheats = vec![cheat("Soldi", "AAAA", true), cheat("Off", "BBBB", false)];
        write(&files, &cheats).unwrap();
        assert!(matches!(read(&files), Found::Cheats(c) if c == cheats));
        assert_eq!(restore(&files), ["AAAA"]);
        assert!(dir
            .read("saves/gba/1a/cheats.json")
            .contains("\"$schema\": 1"));
    }

    #[test]
    fn an_unreadable_file_gives_no_cheats_and_is_left_as_it_is() {
        let dir = TestDir::new("cheats-unreadable");
        let files = files(&dir);
        for text in [
            "not json",
            r#"{"$schema":2,"cheats":[]}"#,
            r#"{"cheats":3}"#,
        ] {
            dir.write("saves/gba/1a/cheats.json", text);
            assert!(matches!(read(&files), Found::Unreadable(_)), "{text}");
            assert!(restore(&files).is_empty());
            assert_eq!(dir.read("saves/gba/1a/cheats.json"), text);
        }
    }

    #[test]
    fn a_retroarch_file_gives_its_coded_cheats_in_order() {
        let text = r#"cheats = 3

cheat0_desc = "Infinite money"
cheat0_code = "82005274+1F00FFFF"
cheat0_enable = false

cheat2_desc = Rare candies
cheat2_code = "02000000 00000063"
cheat2_enable = true

cheat1_desc = "Memory cheat"
cheat1_address = 1234
cheat1_value = 9
"#;
        assert_eq!(
            parse_cht(text),
            [
                cheat("Infinite money", "82005274\n1F00FFFF", false),
                cheat("Rare candies", "02000000 00000063", true),
            ]
        );
        assert!(parse_cht("nothing here").is_empty());
    }

    #[test]
    fn a_code_written_as_one_word_reaches_the_core_with_its_space() {
        assert_eq!(
            core_code("0200000000000063\n82005274FFFF"),
            "02000000 00000063+82005274 FFFF"
        );
    }

    #[test]
    fn each_format_accepts_its_shape() {
        use CheatFormat::{ActionReplay, Auto, CodeBreaker, GameGenie, GameShark};
        use ConsoleId::{Gb, Gba, Gbc, Nds};
        for (console, format, code) in [
            (Gb, GameShark, "01FF39D3\n010138CD"),
            (Gbc, GameGenie, "00A-17B\n00A-17B-C49"),
            (Gb, Auto, "01FF39D3+00A-17B-C49"),
            (Gba, GameShark, "02000000 00000063\n1200000400000001"),
            (Gba, ActionReplay, "02000000+00000063"),
            (Gba, CodeBreaker, "82005274 FFFF\n82005276FFFF"),
            (Gba, Auto, "82005274\n1F00FFFF\n\n82005274 0063"),
            (Nds, ActionReplay, "94000130 FFFB0000\n02000000-00000063"),
            (Gba, CodeBreaker, " \n"),
        ] {
            assert!(
                check(console, format, code).is_empty(),
                "{format:?} {code:?}"
            );
        }
    }

    #[test]
    fn a_malformed_line_is_named_with_its_reason() {
        use CheatFormat::{ActionReplay, CodeBreaker, GameGenie, GameShark};
        use CheatProblemReason::{Characters, Incomplete, Length};
        use ConsoleId::{Gb, Gba, Nds};
        assert_eq!(
            check(Gb, GameShark, "01FF39D3\n\n00A-17B\n01FF39"),
            [bad(3, Characters), bad(4, Length)]
        );
        assert_eq!(
            check(Gb, GameGenie, "00A-17\n00A:17B"),
            [bad(1, Length), bad(2, Characters)]
        );
        assert_eq!(
            check(Gba, GameShark, "0200000 00000063\n02000000 0063"),
            [bad(1, Length), bad(2, Length)]
        );
        assert_eq!(
            check(Gba, CodeBreaker, "82005274 G000"),
            [bad(1, Characters)]
        );
        assert_eq!(
            check(Gba, CodeBreaker, "82005274 FFFF\n82005274"),
            [bad(2, Incomplete)]
        );
        assert_eq!(check(Nds, ActionReplay, "02000000"), [bad(1, Incomplete)]);
    }

    #[test]
    fn only_a_cheat_that_names_a_format_is_refused_for_a_malformed_line() {
        let odd = cheat("odd", "AAAA", true);
        assert_eq!(
            malformed_line(ConsoleId::Gba, std::slice::from_ref(&odd)),
            None
        );
        let named = Cheat {
            format: CheatFormat::CodeBreaker,
            ..odd.clone()
        };
        assert_eq!(malformed_line(ConsoleId::Gba, &[odd, named]), Some(1));
    }

    #[test]
    fn each_console_offers_its_formats() {
        assert_eq!(formats(ConsoleId::Nds), [CheatFormat::ActionReplay]);
        assert_eq!(formats(ConsoleId::Gba).len(), 4);
        assert!(!formats(ConsoleId::Gbc).contains(&CheatFormat::CodeBreaker));
        assert!(formats(ConsoleId::N3ds).is_empty());
    }

    #[test]
    fn a_file_without_formats_reads_as_before_and_a_format_is_kept() {
        let dir = TestDir::new("cheats-format");
        let files = files(&dir);
        dir.write(
            "saves/gba/1a/cheats.json",
            r#"{"$schema":1,"cheats":[{"name":"a","code":"AAAA","enabled":true}]}"#,
        );
        assert!(matches!(read(&files), Found::Cheats(c) if c == [cheat("a", "AAAA", true)]));
        let kept = vec![Cheat {
            format: CheatFormat::GameShark,
            ..cheat("a", "AAAA", true)
        }];
        write(&files, &kept).unwrap();
        assert!(dir
            .read("saves/gba/1a/cheats.json")
            .contains("\"format\": \"gameShark\""));
        assert!(matches!(read(&files), Found::Cheats(c) if c == kept));
    }

    #[test]
    fn the_3ds_has_no_cheats() {
        assert!(!supported(ConsoleId::N3ds));
        assert!(supported(ConsoleId::Gba) && supported(ConsoleId::Nds));
    }
}
