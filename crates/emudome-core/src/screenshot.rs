//! Screenshots (L3 + B, F12, quick menu › Strumenti): the game's frame as a PNG at the core's
//! native resolution, in the game's own screenshots folder, keyed by its [`GameKey`] (engineering
//! rule 2, Trello #85): `<saves root>/screenshots/<console>/<hex>/<YYYY-MM-DD_HH-MM-SS>.png`,
//! the device's local time at the moment of the shot (the name is what the user sees in the
//! folder, Trello #158; [`local_offset`]), `-2`, `-3`... when the name is taken already (two shots
//! within the same second, or the hour repeated when summer time ends). The names sort by time
//! except across that repeated hour or a change of the device's zone; the interface orders and
//! dates the shots by their file's time ([`Shot::taken_ms`]), never by the name. Files named in
//! UTC before #158 keep their names. Outside the game's saves folder on purpose:
//! screenshots are not synced with the saves and never count against a core's path budget.
//!
//! Before #85 they were `<saves root>/screenshots/<ROM file stem> <YYYY-MM-DD HH-MM-SS>.png`;
//! [`legacy_name`] reads those names for the one-time move (`crate::migration::run_screenshots`).
//!
//! The quick menu and the HUD are not in the picture: they are drawn by the webview. A one-screen
//! console's picture is the core's frame; a two-screen console's (DS, 3DS) is **as shown**
//! (Trello #297): both screens in the layout on screen (arrangement, gap, swap, rotation,
//! proportions) at the console's own pixel scale, composed on the CPU by [`picture`] off the
//! emulation thread, with no smoothing and no screen effect. With the default layout that is
//! the core's frame itself. The cover «Da uno screenshot» reads the saved file, so it frames
//! that picture.

use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::frame::Frame;
use crate::screens::{self, Layout};
use crate::GameKey;

/// What a two-screen console's screenshot is composed from: the layout on screen and the window's
/// proportions, as they were when it was asked for.
#[derive(Debug, Clone, PartialEq)]
pub struct AsShown {
    pub layout: Layout,
    /// The window's width and height (only their proportions count: `auto` and the custom and
    /// phone placements depend on them); `None` where it is not known.
    pub window: Option<(f32, f32)>,
}

/// The PNG of a screenshot of `frame`: as shown when `view` is given and the frame holds two
/// screens ([`screens::compose_native`], [`screens::render`]), otherwise the core's frame as it
/// is (one screen, no layout, or a layout that cannot be composed: the screenshot is still
/// taken). Runs on the I/O worker: it copies and encodes the whole picture.
pub fn picture(frame: &Frame, view: Option<&AsShown>) -> Result<Vec<u8>, png::EncodingError> {
    let shown = view.and_then(|view| {
        let screens = frame.screens();
        if screens.len() < 2 {
            return None;
        }
        let composed = screens::compose_native(&view.layout, &screens, view.window)?;
        let rgba = screens::render(&frame.rgba, frame.width, frame.height, &composed)?;
        Some((composed.width, composed.height, rgba))
    });
    match shown {
        Some((width, height, rgba)) => crate::frame::rgba_png(width, height, &rgba),
        None => frame.to_png(),
    }
}

/// The screenshots' root, inside the saves root.
pub fn screenshots_dir(saves_root: &Path) -> PathBuf {
    saves_root.join("screenshots")
}

/// The screenshots of one game.
pub fn game_dir(saves_root: &Path, game: &GameKey) -> PathBuf {
    screenshots_dir(saves_root).join(game.dir())
}

/// `YYYY-MM-DD HH-MM-SS` of a Unix time in seconds, at `offset_secs` from UTC (the local offset
/// at that moment, [`local_offset`]; 0 = UTC). A local time before 1970 reads as
/// 1970-01-01 00-00-00.
pub fn timestamp(unix_secs: u64, offset_secs: i32) -> String {
    let local = i64::try_from(unix_secs)
        .unwrap_or(i64::MAX)
        .saturating_add(i64::from(offset_secs));
    let local = u64::try_from(local).unwrap_or(0);
    let days = local / 86_400;
    let secs = local % 86_400;
    let (y, m, d) = civil_from_days(days);
    format!(
        "{y:04}-{m:02}-{d:02} {:02}-{:02}-{:02}",
        secs / 3600,
        secs / 60 % 60,
        secs % 60
    )
}

/// Year, month, day of a count of days since 1970-01-01 (Howard Hinnant's algorithm).
fn civil_from_days(days: u64) -> (u64, u64, u64) {
    let z = days + 719_468;
    let era = z / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + u64::from(m <= 2);
    (y, m, d)
}

/// The device's offset from UTC at `at`, in seconds, summer time included: the system's time
/// zone as jiff reads it (Windows' zone mapped to the IANA database jiff bundles there, the
/// zoneinfo files on Linux, `persist.sys.timezone` on Android; UTC when it finds none). Reads
/// the system: called on the I/O worker, never on the emulation thread.
pub fn local_offset(at: SystemTime) -> i32 {
    offset_in(&jiff::tz::TimeZone::system(), at)
}

/// The offset of `zone` from UTC at `at`, in seconds; 0 for a time jiff cannot represent.
fn offset_in(zone: &jiff::tz::TimeZone, at: SystemTime) -> i32 {
    jiff::Timestamp::try_from(at)
        .map(|t| zone.to_offset(t).seconds())
        .unwrap_or(0)
}

/// Writes `png` as a new screenshot into the game's folder `dir` and answers its path, named by
/// `now` at `offset_secs` from UTC ([`timestamp`]; the session passes [`local_offset`]). Never
/// replaces a file.
pub fn write(dir: &Path, png: &[u8], now: SystemTime, offset_secs: i32) -> io::Result<PathBuf> {
    std::fs::create_dir_all(dir)?;
    let secs = now
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let base = timestamp(secs, offset_secs).replace(' ', "_");
    for n in 1u32.. {
        let name = if n == 1 {
            format!("{base}.png")
        } else {
            format!("{base}-{n}.png")
        };
        let path = dir.join(name);
        // `create_new`: a screenshot taken at the same moment by another write is not replaced.
        match std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)
        {
            Ok(mut file) => {
                io::Write::write_all(&mut file, png)?;
                return Ok(path);
            }
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists && n < 1000 => {}
            Err(e) => return Err(e),
        }
    }
    Err(io::Error::other("no free screenshot name"))
}

/// Whether `name` can be a screenshot of a game's folder: a plain `.png` file name of ASCII
/// letters, digits, `-`, `_` and `.`, not starting with a dot. For names from the interface or a
/// URL: no separator, drive or `..` gets through.
pub fn is_name(name: &str) -> bool {
    name.len() > 4
        && name.ends_with(".png")
        && !name.starts_with('.')
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.')
}

/// A screenshot of a game, as listed.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Shot {
    /// The file name in the game's folder ([`is_name`]).
    pub name: String,
    /// When it was written, Unix ms (its modification time).
    pub taken_ms: u64,
    /// Its size from the PNG header, `None` if the file is not a readable PNG.
    pub width: Option<u32>,
    pub height: Option<u32>,
}

/// The size in a PNG's header (`IHDR`), without decoding it.
fn png_size(file: &Path) -> Option<(u32, u32)> {
    let mut head = [0u8; 24];
    std::fs::File::open(file).ok()?.read_exact(&mut head).ok()?;
    if &head[..8] != b"\x89PNG\r\n\x1a\n" || &head[12..16] != b"IHDR" {
        return None;
    }
    let w = u32::from_be_bytes([head[16], head[17], head[18], head[19]]);
    let h = u32::from_be_bytes([head[20], head[21], head[22], head[23]]);
    Some((w, h))
}

/// The screenshots in a game's folder `dir`, newest first; a missing folder has none.
pub fn list(dir: &Path) -> io::Result<Vec<Shot>> {
    let entries = match std::fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(e),
    };
    let mut shots: Vec<Shot> = entries
        .filter_map(Result::ok)
        .filter_map(|entry| {
            let name = entry.file_name().into_string().ok()?;
            let meta = entry.metadata().ok()?;
            if !meta.is_file() || !is_name(&name) {
                return None;
            }
            let taken_ms = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .and_then(|d| u64::try_from(d.as_millis()).ok())
                .unwrap_or_default();
            let size = png_size(&entry.path());
            Some(Shot {
                name,
                taken_ms,
                width: size.map(|s| s.0),
                height: size.map(|s| s.1),
            })
        })
        .collect();
    shots.sort_by(|a, b| b.taken_ms.cmp(&a.taken_ms).then(b.name.cmp(&a.name)));
    Ok(shots)
}

/// A screenshot of a game's folder by its name ([`is_name`], and a file there); `None` for
/// anything else.
pub fn file(dir: &Path, name: &str) -> Option<PathBuf> {
    let path = is_name(name).then(|| dir.join(name))?;
    path.is_file().then_some(path)
}

/// `true` when `s` is `YYYY-MM-DD HH-MM-SS` as [`timestamp`] writes it.
fn is_old_timestamp(s: &str) -> bool {
    s.len() == 19
        && s.bytes().enumerate().all(|(i, b)| match i {
            4 | 7 | 13 | 16 => b == b'-',
            10 => b == b' ',
            _ => b.is_ascii_digit(),
        })
}

/// An old screenshot name (`<ROM file stem> <YYYY-MM-DD HH-MM-SS>[-N].png`, before #85): the stem
/// and its name in the game's folder.
pub fn legacy_name(name: &str) -> Option<(String, String)> {
    let base = name.strip_suffix(".png")?;
    let split = |base: &str| -> Option<(String, String)> {
        let at = base.len().checked_sub(19)?;
        let (head, time) = (base.get(..at)?, base.get(at..)?);
        let stem = head.strip_suffix(' ')?;
        (is_old_timestamp(time) && !stem.is_empty())
            .then(|| (stem.to_owned(), time.replace(' ', "_")))
    };
    if let Some((rest, n)) = base.rsplit_once('-') {
        let numbered = !n.is_empty() && n.len() <= 4 && n.bytes().all(|b| b.is_ascii_digit());
        if let Some((stem, time)) = split(rest).filter(|_| numbered) {
            return Some((stem, format!("{time}-{n}.png")));
        }
    }
    split(base).map(|(stem, time)| (stem, format!("{time}.png")))
}

#[cfg(test)]
mod tests {
    use std::time::{Duration, UNIX_EPOCH};

    use super::{
        file, game_dir, is_name, legacy_name, list, offset_in, picture, screenshots_dir, timestamp,
        write, AsShown,
    };
    use crate::settings::test_dir::TestDir;
    use crate::GameKey;

    const CET: i32 = 3600;
    const EST: i32 = -5 * 3600;
    const EDT: i32 = -4 * 3600;

    #[test]
    fn timestamps_at_utc_are_utc_dates() {
        assert_eq!(timestamp(0, 0), "1970-01-01 00-00-00");
        // 2000-02-29 (leap day) 12:34:56.
        assert_eq!(timestamp(951_827_696, 0), "2000-02-29 12-34-56");
        // 2026-11-18 23:59:59.
        assert_eq!(timestamp(1_795_046_399, 0), "2026-11-18 23-59-59");
    }

    #[test]
    fn timestamps_are_the_local_time_at_the_offset_given() {
        // Trello #158: 2026-11-24 20:03:26 UTC, taken at 21:03:26 in Italy (CET).
        assert_eq!(timestamp(1_795_550_606, CET), "2026-11-24 21-03-26");
        // New York in winter, the same instant as 23:59:59 UTC.
        assert_eq!(timestamp(1_795_046_399, EST), "2026-11-18 18-59-59");
        // 03:00 UTC is still the day before in New York.
        assert_eq!(timestamp(1_795_057_200, EST), "2026-11-18 22-00-00");
        // 23:30 UTC is already the next day in Italy.
        assert_eq!(timestamp(1_795_044_600, CET), "2026-11-19 00-30-00");
        // A half-hour zone into the next year: 2026-12-31 23:30 UTC in India (+05:30).
        assert_eq!(timestamp(1_798_759_800, 19_800), "2027-01-01 05-00-00");
        // Nothing before 1970.
        assert_eq!(timestamp(0, EST), "1970-01-01 00-00-00");
    }

    #[test]
    fn the_offset_follows_the_zone_and_its_summer_time() {
        let at = |secs: u64| UNIX_EPOCH + Duration::from_secs(secs);
        let zone = |name: &str| jiff::tz::TimeZone::get(name).unwrap();
        let rome = zone("Europe/Rome");
        // 2026-11-24 20:03:26 UTC: winter, +01:00.
        assert_eq!(offset_in(&rome, at(1_795_550_606)), CET);
        // 2026-07-01 12:00 UTC: summer, +02:00.
        assert_eq!(offset_in(&rome, at(1_782_907_200)), 2 * 3600);
        let new_york = zone("America/New_York");
        assert_eq!(offset_in(&new_york, at(1_795_550_606)), EST);
        assert_eq!(offset_in(&new_york, at(1_782_907_200)), EDT);
        assert_eq!(offset_in(&jiff::tz::TimeZone::UTC, at(1_795_550_606)), 0);
    }

    #[test]
    fn screenshots_are_named_in_local_time_and_the_repeated_hour_never_replaces() {
        let dir = TestDir::new("screenshot-local");
        let shots = dir.path("shots");
        let at = |secs: u64| UNIX_EPOCH + Duration::from_secs(secs);
        let cet = write(&shots, b"cet", at(951_827_696), CET).unwrap();
        assert!(cet.ends_with("2000-02-29_13-34-56.png"), "{cet:?}");
        // Summer time ends in New York on 2026-11-01: 01:30 comes twice, an hour apart (05:30
        // UTC at -04:00, then 06:30 UTC at -05:00). Same name, the second one numbered.
        let summer = write(&shots, b"edt", at(1_793_511_000), EDT).unwrap();
        let winter = write(&shots, b"est", at(1_793_514_600), EST).unwrap();
        assert!(summer.ends_with("2026-11-01_01-30-00.png"), "{summer:?}");
        assert!(winter.ends_with("2026-11-01_01-30-00-2.png"), "{winter:?}");
        assert_eq!(std::fs::read(&summer).unwrap(), b"edt");
        assert_eq!(std::fs::read(&winter).unwrap(), b"est");
    }

    #[test]
    fn screenshots_go_to_the_games_folder_and_never_replace() {
        let dir = TestDir::new("screenshot");
        let key = GameKey::parse("gba:1a2b").unwrap();
        let shots = game_dir(&dir.path("saves"), &key);
        assert_eq!(
            shots,
            screenshots_dir(&dir.path("saves")).join("gba").join("1a2b")
        );
        let now = UNIX_EPOCH + Duration::from_secs(951_827_696);
        let first = write(&shots, b"one", now, 0).unwrap();
        let second = write(&shots, b"two", now, 0).unwrap();
        assert_eq!(first.parent(), Some(shots.as_path()));
        assert!(first.ends_with("2000-02-29_12-34-56.png"));
        assert!(second.ends_with("2000-02-29_12-34-56-2.png"));
        assert_eq!(std::fs::read(&first).unwrap(), b"one");
        assert_eq!(std::fs::read(&second).unwrap(), b"two");
        // Both listed, their size unknown (not PNGs); the newest name first at the same time.
        let listed = list(&shots).unwrap();
        assert_eq!(listed.len(), 2);
        assert!(listed.iter().all(|s| s.width.is_none()));
        assert_eq!(file(&shots, "2000-02-29_12-34-56.png"), Some(first));
        assert_eq!(file(&shots, "missing.png"), None);
        assert!(list(&dir.path("nothing")).unwrap().is_empty());
    }

    #[test]
    fn the_list_reads_the_png_size_and_skips_other_files() {
        let dir = TestDir::new("screenshot-list");
        let shots = dir.path("shots");
        let png = crate::rgba_png(3, 2, &[0u8; 3 * 2 * 4]).unwrap();
        write(&shots, &png, UNIX_EPOCH, 0).unwrap();
        dir.write("shots/notes.txt", "x");
        dir.write("shots/.hidden.png", "x");
        let listed = list(&shots).unwrap();
        assert_eq!(listed.len(), 1, "{listed:?}");
        assert_eq!(listed[0].name, "1970-01-01_00-00-00.png");
        assert_eq!((listed[0].width, listed[0].height), (Some(3), Some(2)));
    }

    #[test]
    fn names_from_outside_are_plain_png_names_only() {
        assert!(is_name("2026-11-22_10-11-12.png"));
        assert!(is_name("2026-11-22_10-11-12-2.png"));
        for bad in [
            "",
            ".png",
            "../x.png",
            r"..\x.png",
            "C:x.png",
            "/etc/x.png",
            "a b.png",
            "x.jpg",
            ".hidden.png",
        ] {
            assert!(!is_name(bad), "{bad:?}");
        }
    }

    /// A frame of `width` × `height` whose pixel (x, y) is `[x, y, 0, 255]`, laid out as `split`.
    fn frame(width: u32, height: u32, split: crate::screens::Split) -> crate::frame::Frame {
        let rgba = (0..height)
            .flat_map(|y| (0..width).flat_map(move |x| [x as u8, y as u8, 0, 255]))
            .collect();
        crate::frame::Frame {
            width,
            height,
            rgba: std::sync::Arc::new(rgba),
            seq: 1,
            split,
        }
    }

    /// A PNG's size and RGBA pixels.
    fn decode(png: &[u8]) -> (u32, u32, Vec<u8>) {
        let mut reader = png::Decoder::new(std::io::Cursor::new(png))
            .read_info()
            .unwrap();
        let mut buf = vec![0; reader.output_buffer_size().unwrap()];
        let info = reader.next_frame(&mut buf).unwrap();
        buf.truncate(info.buffer_size());
        (info.width, info.height, buf)
    }

    fn view(layout: crate::screens::Layout) -> AsShown {
        AsShown {
            layout,
            window: None,
        }
    }

    #[test]
    fn two_screens_are_saved_as_shown_and_the_default_layout_is_the_core_frame() {
        use crate::screens::{Arrangement, Layout, Split};
        let ds = frame(256, 384, Split::DsStacked { gap: 0 });
        // The default layout: byte for byte the core's own picture.
        assert_eq!(
            picture(&ds, Some(&view(Layout::default()))).unwrap(),
            ds.to_png().unwrap()
        );
        // Side by side: the two screens across, the top one first.
        let side = Layout {
            arrangement: Arrangement::SideBySide,
            ..Layout::default()
        };
        let (w, h, px) = decode(&picture(&ds, Some(&view(side))).unwrap());
        assert_eq!((w, h), (512, 192));
        let at = |x: usize, y: usize| px[(y * 512 + x) * 4..(y * 512 + x) * 4 + 3].to_vec();
        assert_eq!(at(0, 0), vec![0, 0, 0], "the top screen's first pixel");
        assert_eq!(at(255, 191), vec![255, 191, 0]);
        assert_eq!(at(256, 0), vec![0, 192, 0], "the bottom screen's first");
        assert_eq!(at(511, 191), vec![255, 127, 0]);
    }

    #[test]
    fn one_screen_and_no_layout_are_the_core_frame() {
        use crate::screens::{Arrangement, Layout, Split};
        let gba = frame(240, 160, Split::Whole);
        let rotated = Layout {
            arrangement: Arrangement::SideBySide,
            rotation: crate::screens::Rotation::Left,
            ..Layout::default()
        };
        assert_eq!(
            picture(&gba, Some(&view(rotated.clone()))).unwrap(),
            gba.to_png().unwrap()
        );
        let ds = frame(256, 384, Split::DsStacked { gap: 0 });
        assert_eq!(picture(&ds, None).unwrap(), ds.to_png().unwrap());
        // A layout with nothing to show: the frame is saved as it is, not nothing.
        let nothing = Layout {
            arrangement: Arrangement::Custom(Vec::new()),
            ..Layout::default()
        };
        assert_eq!(
            picture(&ds, Some(&view(nothing))).unwrap(),
            ds.to_png().unwrap()
        );
    }

    #[test]
    fn old_names_give_the_rom_stem_and_the_new_name() {
        let s = |stem: &str, new: &str| Some((stem.to_owned(), new.to_owned()));
        assert_eq!(
            legacy_name("Lanterna 2026-11-18 23-59-59.png"),
            s("Lanterna", "2026-11-18_23-59-59.png")
        );
        assert_eq!(
            legacy_name("Pokemon v1.2 - Hack 2026-11-18 23-59-59-3.png"),
            s("Pokemon v1.2 - Hack", "2026-11-18_23-59-59-3.png")
        );
        assert_eq!(legacy_name("Lanterna 2026.png"), None);
        assert_eq!(legacy_name(" 2026-11-18 23-59-59.png"), None);
        assert_eq!(legacy_name("2026-11-18 23-59-59.png"), None);
        assert_eq!(legacy_name("Lanterna 2026-11-18 23-59-59.jpg"), None);
    }
}
