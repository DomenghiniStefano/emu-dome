//! Engine tests: precedence, refused levels, device axis, session, schema invariants.
//! Option ids are read from the schema, so the tests do not depend on the catalogue's wording.

use std::collections::HashSet;

use serde_json::json;

use super::catalog::{CURRENT_PHASE, ENTRIES, GROUPS, PAGES, SECTIONS};
use super::test_dir::TestDir;
use super::{
    entry, CommitTarget, ConsoleId, DefaultValue, GameKey, Kind, Level, Scope, Settings, Value,
};
use crate::core_profile::CoreId;
use crate::settings::schema::{ChoiceStyle, Device, Platform};
use crate::ErrorCode;

fn settings(dir: &TestDir) -> Settings {
    Settings::open(
        dir.path("synced"),
        dir.path("local/device.json"),
        Device::Desktop,
    )
}

fn game() -> GameKey {
    GameKey::parse("gba:7e57").unwrap()
}

fn game_scope() -> Scope {
    Scope::Game {
        console: ConsoleId::Gba,
        game: game(),
    }
}

fn console_scope() -> Scope {
    Scope::Console {
        console: ConsoleId::Gba,
    }
}

/// The `i`-th option id of a choice entry.
fn option(key: &str, i: usize) -> Value {
    match entry(key).map(|e| e.kind) {
        Some(Kind::Choice { options, .. }) => Value::Text(options[i].to_owned()),
        other => panic!("{key} is not a choice: {other:?}"),
    }
}

fn value_of(s: &mut Settings, key: &str, scope: &Scope) -> (Option<Value>, Level) {
    let r = s.resolve(key, scope).unwrap();
    (r.value, r.source)
}

/// All the text written under the synced folder.
fn synced_text(dir: &TestDir) -> String {
    fn walk(path: &std::path::Path, out: &mut String) {
        if path.is_dir() {
            for e in std::fs::read_dir(path).unwrap() {
                walk(&e.unwrap().path(), out);
            }
        } else if path.is_file() {
            out.push_str(&std::fs::read_to_string(path).unwrap());
        }
    }
    let mut out = String::new();
    walk(&dir.path("synced"), &mut out);
    out
}

// ---- Precedence ----

#[test]
fn each_level_overrides_the_weaker_ones() {
    let dir = TestDir::new("precedence");
    let mut s = settings(&dir);
    s.begin_session(ConsoleId::Gba, game());
    let key = "video.scale";
    let default = entry(key).unwrap().default_value();

    assert_eq!(
        value_of(&mut s, key, &Scope::Session),
        (default, Level::Default)
    );

    // Option 0, not 1: option 1 is the default, which the Global level does not store.
    s.set(key, &Scope::Global, option(key, 0)).unwrap();
    assert_eq!(
        value_of(&mut s, key, &Scope::Session),
        (Some(option(key, 0)), Level::Global)
    );

    s.set(key, &console_scope(), option(key, 2)).unwrap();
    assert_eq!(
        value_of(&mut s, key, &Scope::Session),
        (Some(option(key, 2)), Level::Console)
    );

    s.set(key, &game_scope(), option(key, 0)).unwrap();
    assert_eq!(
        value_of(&mut s, key, &Scope::Session),
        (Some(option(key, 0)), Level::Game)
    );

    s.set(key, &Scope::Session, option(key, 1)).unwrap();
    assert_eq!(
        value_of(&mut s, key, &Scope::Session),
        (Some(option(key, 1)), Level::Session)
    );

    // Weaker scopes do not see the stronger levels.
    assert_eq!(
        value_of(&mut s, key, &game_scope()),
        (Some(option(key, 0)), Level::Game)
    );
    assert_eq!(
        value_of(&mut s, key, &console_scope()),
        (Some(option(key, 2)), Level::Console)
    );
    assert_eq!(
        value_of(&mut s, key, &Scope::Global),
        (Some(option(key, 0)), Level::Global)
    );
    // Another console does not see GBA's value.
    let gb = Scope::Console {
        console: ConsoleId::Gb,
    };
    assert_eq!(
        value_of(&mut s, key, &gb),
        (Some(option(key, 0)), Level::Global)
    );
}

#[test]
fn reset_lets_the_weaker_level_show_through() {
    let dir = TestDir::new("reset");
    let mut s = settings(&dir);
    let key = "video.scale";
    // Option 0, not 1: option 1 is the default, which the Global level does not store.
    s.set(key, &Scope::Global, option(key, 0)).unwrap();
    s.set(key, &game_scope(), option(key, 2)).unwrap();
    assert_eq!(s.reset(key, &game_scope()), Ok(Level::Game));
    assert_eq!(
        value_of(&mut s, key, &game_scope()),
        (Some(option(key, 0)), Level::Global)
    );
}

#[test]
fn levels_the_entry_does_not_accept_are_skipped_when_resolving() {
    let dir = TestDir::new("skip-levels");
    // `video.fps` is global only: a value in a game file (hand-edited) is ignored.
    dir.write(
        &format!("synced/game/{}.json", game().file_stem()),
        r#"{ "video.fps": true }"#,
    );
    let mut s = settings(&dir);
    assert_eq!(
        value_of(&mut s, "video.fps", &game_scope()),
        (Some(Value::Bool(false)), Level::Default)
    );
}

#[test]
fn a_key_stored_at_a_level_its_entry_refuses_is_reported_and_still_ignored() {
    use super::store::{refused_keys, Layer};

    let dir = TestDir::new("refused-level-report");
    // `perf.shcache` accepts only Console: in global.json it is ignored.
    dir.write(
        "synced/global.json",
        r#"{ "perf.shcache": false, "video.fps": true, "unknown.key": 1, "$schema": 4 }"#,
    );
    let layer: Layer = serde_json::from_str(&dir.read("synced/global.json")).unwrap();
    assert_eq!(refused_keys(&layer, Level::Global), vec!["perf.shcache"]);
    assert!(refused_keys(&layer, Level::Console).contains(&"video.fps"));

    let mut s = settings(&dir);
    let (value, source) = value_of(&mut s, "perf.shcache", &console_scope());
    assert_eq!(source, Level::Default);
    assert_eq!(value, Some(Value::Bool(true)));
    // Reading never rewrites the file.
    assert!(dir
        .read("synced/global.json")
        .contains("\"perf.shcache\": false"));
}

#[test]
fn an_invalid_stored_value_falls_back_to_the_weaker_levels() {
    let dir = TestDir::new("invalid-stored");
    let key = "video.scale";
    let global = serde_json::to_string(&option(key, 2)).unwrap();
    dir.write("synced/global.json", &format!(r#"{{ "{key}": {global} }}"#));
    dir.write(
        "synced/console/gba.json",
        r#"{ "video.scale": "not_an_option" }"#,
    );
    let mut s = settings(&dir);
    assert_eq!(
        value_of(&mut s, key, &console_scope()),
        (Some(option(key, 2)), Level::Global)
    );
}

// ---- A value equal to the weaker levels is not stored (Trello #151) ----

/// An option of `key` other than `not`.
fn other_option(key: &str, not: &Value) -> Value {
    (0..).map(|i| option(key, i)).find(|v| v != not).unwrap()
}

fn stored_json(dir: &TestDir, rel: &str) -> serde_json::Value {
    serde_json::from_str(&dir.read(rel)).unwrap()
}

#[test]
fn a_per_device_switch_set_back_to_its_default_leaves_the_level() {
    let dir = TestDir::new("eq-below-device");
    let mut s = Settings::open(
        dir.path("synced"),
        dir.path("local/device.json"),
        Device::Phone,
    );
    s.set("touch.thapt", &Scope::Global, Value::Int(60))
        .unwrap();
    s.set("touch.tvib", &Scope::Global, Value::Bool(false))
        .unwrap();
    assert_eq!(
        value_of(&mut s, "touch.tvib", &Scope::Global),
        (Some(Value::Bool(false)), Level::Global)
    );
    s.set("touch.tvib", &Scope::Global, Value::Bool(true))
        .unwrap();
    assert_eq!(
        value_of(&mut s, "touch.tvib", &Scope::Global),
        (Some(Value::Bool(true)), Level::Default)
    );
    let file = stored_json(&dir, "local/device.json");
    assert!(file["global"].get("touch.tvib").is_none(), "{file}");
    assert_eq!(file["global"]["touch.thapt"], json!(60), "{file}");
    // A settings page shows the row as not changed here.
    let row = s
        .page(entry("touch.tvib").unwrap().page, &Scope::Global)
        .unwrap()
        .into_iter()
        .find(|r| r.key == "touch.tvib")
        .unwrap();
    assert_eq!((row.source, row.changed), (Level::Default, false));
}

/// The two rows went from segments to a list: the form only, what a file already holds is read.
#[test]
fn the_slots_and_the_resume_choice_saved_as_segments_are_read_as_a_list() {
    let dir = TestDir::new("segments-to-list");
    dir.write(
        "synced/global.json",
        r#"{ "$schema": 5, "saves.slots": "5", "saves.resume": "ask" }"#,
    );
    let mut s = settings(&dir);
    for (key, stored, options, default) in [
        ("saves.slots", "5", ["3", "5", "10"], "10"),
        ("saves.resume", "ask", ["ask", "always", "ingame"], "always"),
    ] {
        assert_eq!(
            value_of(&mut s, key, &Scope::Global),
            (Some(Value::Text(stored.to_owned())), Level::Global)
        );
        let e = entry(key).unwrap();
        assert_eq!(
            e.default_for(Device::Desktop, None),
            Some(Value::Text(default.to_owned()))
        );
        let Kind::Choice {
            style,
            options: offered,
            ..
        } = e.kind
        else {
            panic!("{key} is a choice");
        };
        assert_eq!((style, offered), (ChoiceStyle::List, options.as_slice()));
    }
}

/// Ridisegno 25g: the speeds became a slider with marks and «Interfaccia» cards: the form only,
/// the same options, defaults and stored values.
#[test]
fn the_speeds_and_the_interface_keep_their_options_in_their_new_form() {
    let dir = TestDir::new("speeds-to-marks");
    dir.write(
        "synced/global.json",
        r#"{ "$schema": 5, "speed.ffval": "max", "speed.slow": "0.25" }"#,
    );
    let mut s = settings(&dir);
    s.set("general.ui", &Scope::Global, Value::Text("tv".to_owned()))
        .unwrap();
    for (key, stored, style, options, default) in [
        (
            "speed.ffval",
            "max",
            ChoiceStyle::Marks,
            &["2", "3", "4", "max"][..],
            "4",
        ),
        (
            "speed.slow",
            "0.25",
            ChoiceStyle::Marks,
            &["0.25", "0.5", "0.75"][..],
            "0.5",
        ),
        (
            "general.ui",
            "tv",
            ChoiceStyle::Cards,
            &["auto", "desktop", "tv"][..],
            "auto",
        ),
    ] {
        assert_eq!(
            value_of(&mut s, key, &Scope::Global),
            (Some(Value::Text(stored.to_owned())), Level::Global)
        );
        let e = entry(key).unwrap();
        assert_eq!(
            e.default_for(Device::Desktop, None),
            Some(Value::Text(default.to_owned()))
        );
        let Kind::Choice {
            style: shown,
            options: offered,
            ..
        } = e.kind
        else {
            panic!("{key} is a choice");
        };
        assert_eq!((shown, offered), (style, options));
    }
}

#[test]
fn a_synced_value_set_back_to_its_default_leaves_the_file_with_the_others() {
    let dir = TestDir::new("eq-below-synced");
    let mut s = settings(&dir);
    let key = "video.scale";
    let default = entry(key)
        .unwrap()
        .default_for(Device::Desktop, None)
        .unwrap();
    s.set(key, &Scope::Global, other_option(key, &default))
        .unwrap();
    s.set("video.fps", &Scope::Global, Value::Bool(true))
        .unwrap();
    s.set(key, &Scope::Global, default.clone()).unwrap();
    assert_eq!(
        value_of(&mut s, key, &Scope::Global),
        (Some(default), Level::Default)
    );
    let file = stored_json(&dir, "synced/global.json");
    assert!(file.get(key).is_none(), "{file}");
    assert_eq!(file.get("video.fps"), Some(&json!(true)));
}

#[test]
fn a_game_back_to_the_default_over_another_global_value_is_kept() {
    let dir = TestDir::new("eq-below-game");
    let mut s = settings(&dir);
    let key = PORTABLE;
    let default = entry(key)
        .unwrap()
        .default_for(Device::Desktop, Some(ConsoleId::Gba))
        .unwrap();
    let other = other_option(key, &default);
    s.set(key, &Scope::Global, other.clone()).unwrap();
    // The default differs from what Global gives the game: the Game level keeps it.
    s.set(key, &game_scope(), default.clone()).unwrap();
    assert_eq!(
        value_of(&mut s, key, &game_scope()),
        (Some(default.clone()), Level::Game)
    );
    // The Global value written at the console: nothing of the console's own.
    s.set(key, &console_scope(), other.clone()).unwrap();
    assert_eq!(
        value_of(&mut s, key, &console_scope()),
        (Some(other.clone()), Level::Global)
    );
    // The game set to what its console gives: its key goes.
    s.set(key, &game_scope(), other.clone()).unwrap();
    assert_eq!(
        value_of(&mut s, key, &game_scope()),
        (Some(other), Level::Global)
    );
    let file = stored_json(&dir, &format!("synced/game/{}.json", game().file_stem()));
    assert!(file.get(key).is_none(), "{file}");
}

#[test]
fn a_console_value_equal_to_its_console_default_rule_is_not_stored() {
    let dir = TestDir::new("eq-below-rule");
    let mut s = settings(&dir);
    let n3ds = Scope::Console {
        console: ConsoleId::N3ds,
    };
    // Rewind is on by default on a computer, off for 3DS by its rule.
    s.set("speed.rew", &n3ds, Value::Bool(false)).unwrap();
    assert_eq!(
        value_of(&mut s, "speed.rew", &n3ds),
        (Some(Value::Bool(false)), Level::Default)
    );
    // On for 3DS is a real difference from its rule: stored.
    s.set("speed.rew", &n3ds, Value::Bool(true)).unwrap();
    assert_eq!(
        value_of(&mut s, "speed.rew", &n3ds),
        (Some(Value::Bool(true)), Level::Console)
    );
}

#[test]
fn a_committed_session_value_equal_to_the_console_is_not_stored_for_the_game() {
    let dir = TestDir::new("eq-below-commit");
    let mut s = settings(&dir);
    let key = "video.scale";
    let default = entry(key)
        .unwrap()
        .default_for(Device::Desktop, Some(ConsoleId::Gba))
        .unwrap();
    s.set(key, &game_scope(), other_option(key, &default))
        .unwrap();
    s.begin_session(ConsoleId::Gba, game());
    s.set(key, &Scope::Session, default.clone()).unwrap();
    s.commit_session(CommitTarget::Game).unwrap();
    assert_eq!(
        value_of(&mut s, key, &game_scope()),
        (Some(default), Level::Default)
    );
}

// ---- Refused levels and values ----

#[test]
fn a_level_the_entry_does_not_accept_is_refused() {
    let dir = TestDir::new("refused");
    let mut s = settings(&dir);
    s.begin_session(ConsoleId::Gba, game());
    // Global only.
    assert_eq!(
        s.set("video.fps", &game_scope(), Value::Bool(true)),
        Err(ErrorCode::SettingLevelRefused {
            key: "video.fps".into(),
            level: Level::Game,
            levels: vec![Level::Global],
        })
    );
    assert_eq!(
        s.set("video.fps", &Scope::Session, Value::Bool(true)),
        Err(ErrorCode::SettingLevelRefused {
            key: "video.fps".into(),
            level: Level::Session,
            levels: vec![Level::Global],
        })
    );
    // Console and game only.
    assert_eq!(
        s.reset("video.orient", &Scope::Global),
        Err(ErrorCode::SettingLevelRefused {
            key: "video.orient".into(),
            level: Level::Global,
            levels: vec![Level::Console, Level::Game],
        })
    );
    assert!(!dir.path("synced").exists(), "nothing written");
}

#[test]
fn values_that_do_not_fit_are_refused() {
    let dir = TestDir::new("invalid-values");
    let mut s = settings(&dir);
    let invalid = |key: &str| Err(ErrorCode::SettingInvalidValue { key: key.into() });
    assert_eq!(
        s.set("video.fps", &Scope::Global, Value::Int(1)),
        invalid("video.fps")
    );
    assert_eq!(
        s.set("video.scale", &Scope::Global, Value::Text("nope".into())),
        invalid("video.scale")
    );
    assert_eq!(
        s.set("audio.vol", &Scope::Global, Value::Int(1000)),
        invalid("audio.vol")
    );
    assert_eq!(
        s.set(
            "general.accent",
            &Scope::Global,
            Value::Text("purple".into())
        ),
        invalid("general.accent")
    );
    // An action holds no value.
    assert_eq!(
        s.set("about.log", &Scope::Global, Value::Bool(true)),
        invalid("about.log")
    );
    assert_eq!(
        s.set("video.nope", &Scope::Global, Value::Bool(true)),
        Err(ErrorCode::SettingUnknown {
            key: "video.nope".into()
        })
    );
}

#[test]
fn slider_values_must_sit_on_the_step_grid() {
    let dir = TestDir::new("slider-grid");
    let mut s = settings(&dir);
    let Some(Kind::Slider { min, max, step, .. }) = entry("audio.vol").map(|e| e.kind) else {
        panic!("audio.vol is a slider")
    };
    assert_eq!(
        s.set("audio.vol", &Scope::Global, Value::Int(min)),
        Ok(Level::Global)
    );
    assert_eq!(
        s.set("audio.vol", &Scope::Global, Value::Int(max)),
        Ok(Level::Global)
    );
    if step > 1 {
        assert!(s
            .set("audio.vol", &Scope::Global, Value::Int(min + 1))
            .is_err());
    }
}

// ---- Device axis ----

#[test]
fn per_device_values_never_reach_the_synced_files() {
    let dir = TestDir::new("per-device");
    let mut s = settings(&dir);
    s.begin_session(ConsoleId::Gba, game());
    let key = "video.vsync";
    assert!(entry(key).unwrap().per_device);
    s.set(key, &Scope::Global, Value::Bool(false)).unwrap();
    s.set(key, &console_scope(), Value::Bool(true)).unwrap();
    s.set(key, &game_scope(), Value::Bool(false)).unwrap();
    s.set(key, &Scope::Session, Value::Bool(true)).unwrap();
    s.commit_session(CommitTarget::Console).unwrap();
    // A portable value next to them, so the synced files exist.
    s.set(PORTABLE, &Scope::Global, option(PORTABLE, 1))
        .unwrap();

    assert!(!synced_text(&dir).contains(key));
    let device: serde_json::Value = serde_json::from_str(&dir.read("local/device.json")).unwrap();
    assert_eq!(device["global"][key], json!(false));
    assert_eq!(device["console"]["gba"][key], json!(true));
    // Saved for the console, the game's own value went with it.
    assert!(device["game"][game().file_stem()].get(key).is_none());
    // And it reads back from a fresh start.
    let mut fresh = settings(&dir);
    assert_eq!(
        value_of(&mut fresh, key, &game_scope()),
        (Some(Value::Bool(true)), Level::Console)
    );
}

#[test]
fn touch_layouts_stay_on_this_device_per_console_and_survive_a_restart() {
    // Trello #29: a phone's touch layout fits that phone, so it never syncs; it is the console's.
    let dir = TestDir::new("touch-layouts");
    let mut s = settings(&dir);
    let key = "touch.tedit";
    assert!(entry(key).unwrap().per_device);
    let layout = Value::List(vec![
        "landscape/a:0.93,0.6,120,80,turbo".to_owned(),
        "landscape/menu:0.9,0.25,100,100,tap".to_owned(),
    ]);
    // Only at the console's level: not for all games, not per game.
    assert!(s.set(key, &Scope::Global, layout.clone()).is_err());
    assert!(s.set(key, &game_scope(), layout.clone()).is_err());
    s.set(key, &console_scope(), layout.clone()).unwrap();
    // An invalid layout (no menu) is refused, and the saved one kept.
    let broken = Value::List(vec!["landscape/a:0.5,0.5,100,100,tap".to_owned()]);
    assert!(s.set(key, &console_scope(), broken).is_err());
    s.set(PORTABLE, &Scope::Global, option(PORTABLE, 1))
        .unwrap();

    assert!(!synced_text(&dir).contains(key));
    let device: serde_json::Value = serde_json::from_str(&dir.read("local/device.json")).unwrap();
    assert_eq!(
        device["console"]["gba"][key],
        json!([
            "landscape/a:0.93,0.6,120,80,turbo",
            "landscape/menu:0.9,0.25,100,100,tap"
        ])
    );
    let mut fresh = settings(&dir);
    assert_eq!(
        value_of(&mut fresh, key, &console_scope()),
        (Some(layout), Level::Console)
    );
}

#[test]
fn touch_screens_stay_on_this_device_at_the_console_level() {
    // Trello #134: the screens' placement goes beside the touch layout, on this device only.
    let dir = TestDir::new("touch-screens");
    let mut s = settings(&dir);
    let key = "touch.tscreens";
    let e = entry(key).unwrap();
    assert!(e.per_device);
    assert!(matches!(e.kind, Kind::TouchScreens));
    let placed = Value::List(vec!["portrait/main:0,0,1,0.5".to_owned()]);
    assert!(s.set(key, &Scope::Global, placed.clone()).is_err());
    assert!(s.set(key, &game_scope(), placed.clone()).is_err());
    s.set(key, &console_scope(), placed).unwrap();
    let outside = Value::List(vec!["portrait/main:0,0,2,0.5".to_owned()]);
    assert!(s.set(key, &console_scope(), outside).is_err());
    s.set(PORTABLE, &Scope::Global, option(PORTABLE, 1))
        .unwrap();
    assert!(!synced_text(&dir).contains(key));
}

// ---- Sync rules (before Drive sync, #20 / #31) ----
//
// What the synced files carry and who wins, as the engine does it today. Rules not decided yet
// are tested as today's behaviour and named `today_…`: changing one is a decision, made by
// changing its test.

/// A portable entry and a per-device one, for the rules below.
const PORTABLE: &str = "video.filter";
const PER_DEVICE: &str = "video.vsync";

#[test]
fn sync_rule_portable_values_are_in_the_synced_files_at_every_level_and_never_in_device_json() {
    let dir = TestDir::new("sync-portable");
    assert!(!entry(PORTABLE).unwrap().per_device);
    let mut s = settings(&dir);
    // Each value differs from the level below it (option 1 is the default): an equal one is not
    // stored.
    s.set(PORTABLE, &Scope::Global, option(PORTABLE, 0))
        .unwrap();
    s.set(PORTABLE, &console_scope(), option(PORTABLE, 2))
        .unwrap();
    s.set(PORTABLE, &game_scope(), option(PORTABLE, 1)).unwrap();
    // A per-device value too, so device.json exists.
    s.set(PER_DEVICE, &Scope::Global, Value::Bool(false))
        .unwrap();

    let global: serde_json::Value = serde_json::from_str(&dir.read("synced/global.json")).unwrap();
    let console: serde_json::Value =
        serde_json::from_str(&dir.read("synced/console/gba.json")).unwrap();
    let game_file: serde_json::Value =
        serde_json::from_str(&dir.read(&format!("synced/game/{}.json", game().file_stem())))
            .unwrap();
    for (file, i) in [(&global, 0), (&console, 2), (&game_file, 1)] {
        assert_eq!(
            serde_json::to_value(option(PORTABLE, i)).unwrap(),
            file[PORTABLE]
        );
        // Each synced file says its layout and when its values changed.
        assert_eq!(file["$schema"], json!(6));
        assert!(file["$changed"][PORTABLE].is_u64());
    }
    assert!(!dir.read("local/device.json").contains(PORTABLE));
}

#[test]
fn sync_rule_the_stronger_level_wins_whichever_file_it_is_in() {
    let dir = TestDir::new("sync-precedence");
    let mut s = settings(&dir);
    s.begin_session(ConsoleId::Gba, game());
    // Per-device: Global and Game in device.json; the Game value wins for the game.
    s.set(PER_DEVICE, &Scope::Global, Value::Bool(false))
        .unwrap();
    s.set(PER_DEVICE, &game_scope(), Value::Bool(true)).unwrap();
    assert_eq!(
        value_of(&mut s, PER_DEVICE, &Scope::Session),
        (Some(Value::Bool(true)), Level::Game)
    );
    // Portable: the console's synced file over the global one.
    s.set(PORTABLE, &Scope::Global, option(PORTABLE, 1))
        .unwrap();
    s.set(PORTABLE, &console_scope(), option(PORTABLE, 2))
        .unwrap();
    assert_eq!(
        value_of(&mut s, PORTABLE, &Scope::Session),
        (Some(option(PORTABLE, 2)), Level::Console)
    );
}

#[test]
fn sync_rule_today_a_per_device_value_found_in_a_synced_file_is_ignored() {
    // A per-device entry is per-device on every OS today (`Entry::per_device` is one flag): a
    // value of it in a synced file (another version, a hand edit) is never read on any device,
    // and kept in the file as an unknown key.
    let dir = TestDir::new("sync-device-in-synced");
    dir.write(
        "synced/global.json",
        &format!(r#"{{ "{PER_DEVICE}": false, "{PORTABLE}": "soft" }}"#),
    );
    let mut s = settings(&dir);
    let (value, level) = value_of(&mut s, PER_DEVICE, &Scope::Global);
    assert_eq!(level, Level::Default);
    assert_eq!(value, Some(Value::Bool(true)));
    s.set(PORTABLE, &Scope::Global, option(PORTABLE, 1))
        .unwrap();
    assert!(dir.read("synced/global.json").contains(PER_DEVICE));
}

#[test]
fn sync_rule_today_a_portable_value_found_in_device_json_is_ignored() {
    let dir = TestDir::new("sync-portable-in-device");
    dir.write(
        "local/device.json",
        &format!(r#"{{ "global": {{ "{PORTABLE}": "soft" }} }}"#),
    );
    let mut s = settings(&dir);
    let (_, level) = value_of(&mut s, PORTABLE, &Scope::Global);
    assert_eq!(level, Level::Default);
}

#[test]
fn sync_rule_the_side_background_image_stays_on_its_device() {
    // #126: the image is a file of this device's `backgrounds/` folder, never synced, so the
    // name of it is per device too: another device never gets a name with no file.
    let key = "video.surroundImg";
    assert!(entry(key).unwrap().per_device);
    let dir = TestDir::new("sync-surround-img");
    let mut s = settings(&dir);
    s.begin_session(ConsoleId::Gba, game());
    s.set(key, &Scope::Global, Value::Text("ab12.png".into()))
        .unwrap();
    s.set(key, &game_scope(), Value::Text("cd34.png".into()))
        .unwrap();
    assert!(!synced_text(&dir).contains(key));
    assert!(dir.read("local/device.json").contains("cd34.png"));
    assert_eq!(
        value_of(&mut s, key, &Scope::Session),
        (Some(Value::Text("cd34.png".into())), Level::Game)
    );
}

// ---- Screen layouts and the touch look on this device only (Trello #196, layout 4) ----

fn nds_scope() -> Scope {
    Scope::Console {
        console: ConsoleId::Nds,
    }
}

fn nds_game() -> GameKey {
    GameKey::parse("nds:0a1b").unwrap()
}

fn nds_game_scope() -> Scope {
    Scope::Game {
        console: ConsoleId::Nds,
        game: nds_game(),
    }
}

/// The JSON of a file under the test folder.
fn json_file(dir: &TestDir, rel: &str) -> serde_json::Value {
    serde_json::from_str(&dir.read(rel)).unwrap()
}

/// The synced files an older version (layout 3) wrote on this device: a value of the moved keys
/// at each level, with its change time, beside a portable one.
fn write_layout_3_files(dir: &TestDir) {
    dir.write(
        "synced/global.json",
        r#"{ "$schema": 3, "video.scale": "fill", "touch.tskin": "outline",
             "video.filter": "soft",
             "$changed": { "video.scale": 1111, "video.filter": 1112 } }"#,
    );
    dir.write(
        "synced/console/nds.json",
        r#"{ "$schema": 3, "screens.gap": 90, "screens.cycle": ["side", "top_only"],
             "video.aspect": "16_9", "$changed": { "screens.gap": 2222 } }"#,
    );
    dir.write(
        &format!("synced/game/{}.json", nds_game().file_stem()),
        r#"{ "$schema": 3, "screens.rot": "left", "audio.vol": 30 }"#,
    );
}

#[test]
fn screen_layouts_and_the_touch_look_are_per_device_and_controls_stay_synced() {
    for key in super::store::DEVICE_KEYS_AT_4 {
        assert!(entry(key).is_some_and(|e| e.per_device), "{key}");
    }
    // Already per device: the touch layouts.
    for key in [
        "touch.tedit",
        "touch.tscreens",
        "touch.tport",
        "touch.tland",
    ] {
        assert!(entry(key).is_some_and(|e| e.per_device), "{key}");
    }
    // The controller's settings keep syncing.
    // (The key table's placement and the input display's switch and place are the `pad.` values
    // that depend on the screen.)
    for e in ENTRIES.iter().filter(|e| {
        e.key.starts_with("pad.")
            && ![
                "pad.ktplace",
                "pad.inputdisp",
                "pad.idplace",
                "pad.toolbar",
                "pad.tbedge",
                "pad.tblock",
                "pad.tbtools",
            ]
            .contains(&e.key)
    }) {
        assert!(!e.per_device, "{}", e.key);
    }
    // Set now, they are written on this device only, at their level.
    let dir = TestDir::new("device-screens-set");
    let mut s = settings(&dir);
    s.set("screens.gap", &nds_scope(), Value::Int(40)).unwrap();
    s.set("video.scale", &Scope::Global, option("video.scale", 0))
        .unwrap();
    s.set("screens.rot", &nds_game_scope(), option("screens.rot", 1))
        .unwrap();
    s.set(PORTABLE, &Scope::Global, option(PORTABLE, 2))
        .unwrap();
    let synced = synced_text(&dir);
    for key in ["screens.gap", "video.scale", "screens.rot"] {
        assert!(!synced.contains(key), "{key}: {synced}");
    }
    let device = json_file(&dir, "local/device.json");
    assert_eq!(device["console"]["nds"]["screens.gap"], json!(40));
    assert_eq!(device["global"]["video.scale"], json!("fit"));
    assert_eq!(
        device["game"][nds_game().file_stem()]["screens.rot"],
        json!("left")
    );
}

#[test]
fn values_saved_before_layout_4_are_read_back_on_this_device_and_the_synced_files_kept() {
    let dir = TestDir::new("device-screens-move");
    write_layout_3_files(&dir);
    dir.write(
        "local/device.json",
        r#"{ "$schema": 3, "global": { "video.vsync": false } }"#,
    );
    let synced_before = synced_text(&dir);
    let mut s = settings(&dir);
    let text = |v: &str| (Some(Value::Text(v.into())), Level::Global);
    assert_eq!(
        value_of(&mut s, "video.scale", &Scope::Global),
        text("fill")
    );
    assert_eq!(
        value_of(&mut s, "touch.tskin", &Scope::Global),
        text("outline")
    );
    assert_eq!(
        value_of(&mut s, "screens.gap", &nds_scope()),
        (Some(Value::Int(90)), Level::Console)
    );
    assert_eq!(
        value_of(&mut s, "video.aspect", &nds_scope()),
        (Some(option("video.aspect", 2)), Level::Console)
    );
    assert_eq!(
        value_of(&mut s, "screens.rot", &nds_game_scope()),
        (Some(option("screens.rot", 1)), Level::Game)
    );
    // Portable values are still read from the synced files.
    assert_eq!(value_of(&mut s, PORTABLE, &Scope::Global), text("soft"));
    assert_eq!(
        value_of(&mut s, "audio.vol", &nds_game_scope()),
        (Some(Value::Int(30)), Level::Game)
    );
    // Moved into device.json at the same levels, with their change times; its own value kept.
    let device = json_file(&dir, "local/device.json");
    assert_eq!(device["$schema"], json!(6));
    assert_eq!(device["global"]["video.vsync"], json!(false));
    assert_eq!(device["global"]["video.scale"], json!("fill"));
    assert_eq!(device["global"]["$changed"]["video.scale"], json!(1111));
    assert_eq!(device["global"].get("video.filter"), None);
    assert_eq!(device["console"]["nds"]["screens.gap"], json!(90));
    assert_eq!(
        device["console"]["nds"]["$changed"]["screens.gap"],
        json!(2222)
    );
    assert_eq!(
        device["console"]["nds"]["screens.cycle"],
        json!(["side", "top_only"])
    );
    assert_eq!(
        device["game"][nds_game().file_stem()]["screens.rot"],
        json!("left")
    );
    // The synced files are only read: an older version on another device still finds its values.
    assert_eq!(synced_text(&dir), synced_before);
    // A restart reads them from device.json; «Modificate di recente» keeps the moved time.
    let mut fresh = settings(&dir);
    assert_eq!(
        value_of(&mut fresh, "video.scale", &Scope::Global),
        text("fill")
    );
    assert!(fresh
        .recent(20)
        .iter()
        .any(|r| r.key == "video.scale" && r.at == 1111));
}

#[test]
fn the_move_happens_once_and_never_overrides_this_devices_values() {
    let dir = TestDir::new("device-screens-once");
    write_layout_3_files(&dir);
    // A value this device already holds wins over the synced one.
    dir.write(
        "local/device.json",
        r#"{ "$schema": 3, "console": { "nds": { "screens.gap": 12 } } }"#,
    );
    let mut s = settings(&dir);
    assert_eq!(
        value_of(&mut s, "screens.gap", &nds_scope()),
        (Some(Value::Int(12)), Level::Console)
    );
    // Reset here: the synced value does not come back, at once or after a restart.
    s.reset("video.scale", &Scope::Global).unwrap();
    assert_eq!(
        value_of(&mut s, "video.scale", &Scope::Global).1,
        Level::Default
    );
    let mut fresh = settings(&dir);
    assert_eq!(
        value_of(&mut fresh, "video.scale", &Scope::Global).1,
        Level::Default
    );
    assert_eq!(json_file(&dir, "local/device.json")["$schema"], json!(6));
}

#[test]
fn a_new_device_never_takes_the_values_another_device_syncs() {
    let dir = TestDir::new("device-screens-fresh");
    // First start with this version: nothing synced yet. The first read settles the device.
    let mut s = settings(&dir);
    assert_eq!(
        value_of(&mut s, "video.scale", &Scope::Global).1,
        Level::Default
    );
    assert_eq!(json_file(&dir, "local/device.json")["$schema"], json!(6));
    // Drive then brings another device's files, an older version's (layout 3) and this one's.
    write_layout_3_files(&dir);
    for mut s in [settings(&dir), s] {
        for (key, scope) in [
            ("video.scale", Scope::Global),
            ("touch.tskin", Scope::Global),
            ("screens.gap", nds_scope()),
            ("screens.cycle", nds_scope()),
            ("screens.rot", nds_game_scope()),
        ] {
            assert_eq!(value_of(&mut s, key, &scope).1, Level::Default, "{key}");
        }
        // The synced values of the other settings are this device's too.
        assert_eq!(
            value_of(&mut s, PORTABLE, &Scope::Global),
            (Some(option(PORTABLE, 2)), Level::Global)
        );
    }
}

#[test]
fn an_unreadable_synced_file_moves_nothing_and_is_tried_again() {
    let dir = TestDir::new("device-screens-unreadable");
    write_layout_3_files(&dir);
    // A folder where the console's file should be: it cannot be read.
    std::fs::rename(
        dir.path("synced/console/nds.json"),
        dir.path("nds.json.real"),
    )
    .unwrap();
    dir.write("synced/console/nds.json/inside.txt", "kept");
    let mut s = settings(&dir);
    assert_eq!(
        value_of(&mut s, "video.scale", &Scope::Global).1,
        Level::Default
    );
    assert!(!dir.path("local/device.json").exists());
    // A per-device value set meanwhile is saved, and the file stays below layout 4.
    s.set("video.vsync", &Scope::Global, Value::Bool(false))
        .unwrap();
    let device = json_file(&dir, "local/device.json");
    assert_eq!(device["$schema"], json!(3));
    assert_eq!(device["global"].get("video.scale"), None);
    assert_eq!(dir.read("synced/console/nds.json/inside.txt"), "kept");
    // Readable again: the next start moves everything, nothing lost.
    std::fs::remove_dir_all(dir.path("synced/console/nds.json")).unwrap();
    std::fs::rename(
        dir.path("nds.json.real"),
        dir.path("synced/console/nds.json"),
    )
    .unwrap();
    let mut fresh = settings(&dir);
    assert_eq!(
        value_of(&mut fresh, "video.scale", &Scope::Global),
        (Some(Value::Text("fill".into())), Level::Global)
    );
    assert_eq!(
        value_of(&mut fresh, "screens.gap", &nds_scope()),
        (Some(Value::Int(90)), Level::Console)
    );
    let device = json_file(&dir, "local/device.json");
    assert_eq!(device["$schema"], json!(6));
    assert_eq!(device["global"]["video.vsync"], json!(false));
}

#[test]
fn an_unreadable_device_file_is_never_written_and_moves_nothing() {
    let dir = TestDir::new("device-screens-device-unreadable");
    write_layout_3_files(&dir);
    dir.write("local/device.json/inside.txt", "kept");
    let synced_before = synced_text(&dir);
    let mut s = settings(&dir);
    assert_eq!(
        value_of(&mut s, "video.scale", &Scope::Global).1,
        Level::Default
    );
    assert!(matches!(
        s.set("screens.gap", &nds_scope(), Value::Int(40)),
        Err(ErrorCode::SettingsReadFailed { .. })
    ));
    assert_eq!(dir.read("local/device.json/inside.txt"), "kept");
    assert_eq!(synced_text(&dir), synced_before);
}

#[test]
fn a_device_file_made_unreadable_after_the_move_is_never_written_over() {
    let dir = TestDir::new("device-screens-denied");
    write_layout_3_files(&dir);
    let mut s = settings(&dir);
    assert_eq!(
        value_of(&mut s, "screens.gap", &nds_scope()),
        (Some(Value::Int(90)), Level::Console)
    );
    let before = dir.read("local/device.json");
    let _denied = crate::atomic::deny_reads(&dir.path("local/device.json"));
    assert!(matches!(
        s.set("screens.gap", &nds_scope(), Value::Int(40)),
        Err(ErrorCode::SettingsReadFailed { .. })
    ));
    assert_eq!(dir.read("local/device.json"), before);
}

#[test]
fn old_game_files_named_by_path_move_under_their_name() {
    // The game key migration (#70) renames `path-…` in device.json too, so it may run after.
    let dir = TestDir::new("device-screens-path-game");
    dir.write(
        "synced/game/path-0123456789abcdef.json",
        r#"{ "video.scale": "fill" }"#,
    );
    let mut s = settings(&dir);
    assert_eq!(
        value_of(&mut s, "video.scale", &Scope::Global).1,
        Level::Default
    );
    let device = json_file(&dir, "local/device.json");
    assert_eq!(
        device["game"]["path-0123456789abcdef"]["video.scale"],
        json!("fill")
    );
}

#[test]
fn sync_rule_today_a_synced_file_changed_elsewhere_wins_whole_no_merge_yet() {
    // Today the last write of a file wins as a whole: a file changed by another device replaces
    // what this one read; a value set here before it, and not written again, is gone. The merge
    // by key is the sync's, for a file changed on both sides (`settings::merge_files`).
    let dir = TestDir::new("sync-last-write");
    let mut s = settings(&dir);
    s.set(PORTABLE, &Scope::Global, option(PORTABLE, 1))
        .unwrap();
    s.set("audio.vol", &Scope::Global, Value::Int(40)).unwrap();
    // The other device's file: only `audio.vol`, newer.
    dir.write(
        "synced/global.json",
        r#"{ "$schema": 1, "audio.vol": 70, "$changed": { "audio.vol": 99999999999999 } }"#,
    );
    assert_eq!(
        value_of(&mut s, "audio.vol", &Scope::Global),
        (Some(Value::Int(70)), Level::Global)
    );
    assert_eq!(value_of(&mut s, PORTABLE, &Scope::Global).1, Level::Default);
}

#[test]
fn sync_rule_per_device_values_keep_their_change_times_on_this_device() {
    let dir = TestDir::new("sync-device-times");
    let mut s = settings(&dir);
    s.set(PER_DEVICE, &console_scope(), Value::Bool(false))
        .unwrap();
    let device: serde_json::Value = serde_json::from_str(&dir.read("local/device.json")).unwrap();
    assert!(device["console"]["gba"]["$changed"][PER_DEVICE].is_u64());
    assert_eq!(device["$schema"], json!(6));
    assert!(!dir.path("synced/console/gba.json").exists());
}

// ---- Session ----

#[test]
fn session_values_stay_in_memory_until_committed() {
    let dir = TestDir::new("session-memory");
    let mut s = settings(&dir);
    s.begin_session(ConsoleId::Gba, game());
    s.set("video.scale", &Scope::Session, option("video.scale", 2))
        .unwrap();
    s.set("audio.vol", &Scope::Session, Value::Int(50)).unwrap();
    assert!(!dir.path("synced").exists());
    assert!(!dir.path("local").exists());
    assert_eq!(
        value_of(&mut s, "audio.vol", &Scope::Session),
        (Some(Value::Int(50)), Level::Session)
    );
}

#[test]
fn commit_to_the_game_saves_and_empties_the_session() {
    let dir = TestDir::new("session-commit-game");
    let mut s = settings(&dir);
    s.begin_session(ConsoleId::Gba, game());
    s.set("audio.vol", &Scope::Session, Value::Int(50)).unwrap();
    s.set("video.scale", &Scope::Session, option("video.scale", 2))
        .unwrap();
    let (level, keys) = s.commit_session(CommitTarget::Game).unwrap();
    assert_eq!(level, Level::Game);
    assert_eq!(keys, vec!["audio.vol", "video.scale"]);
    assert_eq!(
        value_of(&mut s, "audio.vol", &Scope::Session),
        (Some(Value::Int(50)), Level::Game)
    );
    let mut fresh = settings(&dir);
    assert_eq!(
        value_of(&mut fresh, "video.scale", &game_scope()),
        (Some(option("video.scale", 2)), Level::Game)
    );
}

#[test]
fn commit_to_the_console_saves_for_every_game_of_it() {
    let dir = TestDir::new("session-commit-console");
    let mut s = settings(&dir);
    s.begin_session(ConsoleId::Gba, game());
    s.set("video.scale", &Scope::Session, option("video.scale", 2))
        .unwrap();
    assert_eq!(
        s.commit_session(CommitTarget::Console).map(|(l, _)| l),
        Ok(Level::Console)
    );
    let other = Scope::Game {
        console: ConsoleId::Gba,
        game: GameKey::parse("gba:0de7").unwrap(),
    };
    assert_eq!(
        value_of(&mut s, "video.scale", &other),
        (Some(option("video.scale", 2)), Level::Console)
    );
}

#[test]
fn saving_for_every_game_also_holds_for_the_game_that_saved() {
    let dir = TestDir::new("session-commit-console-own");
    let mut s = settings(&dir);
    s.begin_session(ConsoleId::Gba, game());
    // The game had values of its own: saving for every game must not leave them in the way.
    s.set("video.scale", &game_scope(), option("video.scale", 1))
        .unwrap();
    s.set("audio.vol", &game_scope(), Value::Int(30)).unwrap();
    s.set("video.scale", &Scope::Session, option("video.scale", 2))
        .unwrap();
    // `audio.vol` has no console level: it is saved for every game instead.
    s.set("audio.vol", &Scope::Session, Value::Int(50)).unwrap();
    // `screens.rot` is one game's only: it stays with the game.
    s.set("screens.rot", &Scope::Session, option("screens.rot", 1))
        .unwrap();
    assert_eq!(
        s.commit_session(CommitTarget::Console),
        Ok((
            Level::Console,
            vec!["audio.vol", "screens.rot", "video.scale"]
        ))
    );
    assert_eq!(
        value_of(&mut s, "screens.rot", &game_scope()),
        (Some(option("screens.rot", 1)), Level::Game)
    );
    assert_eq!(
        value_of(&mut s, "video.scale", &game_scope()),
        (Some(option("video.scale", 2)), Level::Console)
    );
    assert_eq!(
        value_of(&mut s, "audio.vol", &game_scope()),
        (Some(Value::Int(50)), Level::Global)
    );
    let other = Scope::Game {
        console: ConsoleId::Gba,
        game: GameKey::parse("gba:0de7").unwrap(),
    };
    assert_eq!(
        value_of(&mut s, "audio.vol", &other),
        (Some(Value::Int(50)), Level::Global)
    );
    // Nothing left «in prova».
    assert!(s.discard_session().unwrap().is_empty());
}

#[test]
fn a_commit_is_all_or_nothing() {
    let dir = TestDir::new("session-commit-refused");
    let mut s = settings(&dir);
    s.begin_session(ConsoleId::Gba, game());
    // `consoles.dsname` is the console's only, never one game's.
    s.set(
        "consoles.dsname",
        &Scope::Session,
        Value::Text("Ada".into()),
    )
    .unwrap();
    s.set("video.scale", &Scope::Session, option("video.scale", 2))
        .unwrap();
    assert_eq!(
        s.commit_session(CommitTarget::Game),
        Err(ErrorCode::SettingLevelRefused {
            key: "consoles.dsname".into(),
            level: Level::Game,
            levels: vec![Level::Console],
        })
    );
    assert!(!dir.path("synced").exists());
    // The session keeps its changes.
    assert_eq!(
        value_of(&mut s, "video.scale", &Scope::Session),
        (Some(option("video.scale", 2)), Level::Session)
    );
}

#[test]
fn discard_and_close_drop_the_changes() {
    let dir = TestDir::new("session-discard");
    let mut s = settings(&dir);
    s.begin_session(ConsoleId::Gba, game());
    s.set("audio.vol", &Scope::Session, Value::Int(50)).unwrap();
    assert_eq!(s.discard_session(), Ok(vec!["audio.vol"]));
    assert_eq!(
        value_of(&mut s, "audio.vol", &Scope::Session).1,
        Level::Default
    );

    s.set("audio.vol", &Scope::Session, Value::Int(40)).unwrap();
    assert_eq!(s.end_session(), vec!["audio.vol"]);
    assert_eq!(
        s.resolve("audio.vol", &Scope::Session),
        Err(ErrorCode::NoGame)
    );
    assert_eq!(
        s.set("audio.vol", &Scope::Session, Value::Int(40)),
        Err(ErrorCode::NoGame)
    );
    assert!(!dir.path("synced").exists());
}

#[test]
fn opening_another_game_starts_a_fresh_session() {
    let dir = TestDir::new("session-fresh");
    let mut s = settings(&dir);
    s.begin_session(ConsoleId::Gba, game());
    s.set("audio.vol", &Scope::Session, Value::Int(50)).unwrap();
    s.begin_session(ConsoleId::Gba, GameKey::parse("gba:0de8").unwrap());
    assert_eq!(
        value_of(&mut s, "audio.vol", &Scope::Session).1,
        Level::Default
    );
}

// ---- Pages ----

#[test]
fn a_page_lists_its_entries_with_source_and_changed() {
    let dir = TestDir::new("page");
    let mut s = settings(&dir);
    let rows = s.page("general", &Scope::Global).unwrap();
    let expected: Vec<&str> = ENTRIES
        .iter()
        .filter(|e| e.page() == "general")
        .map(|e| e.key)
        .collect();
    assert_eq!(rows.iter().map(|r| r.key).collect::<Vec<_>>(), expected);
    let theme = rows.iter().find(|r| r.key == "general.theme").unwrap();
    assert_eq!(theme.value, Some(Value::Text("system".into())));
    assert_eq!((theme.source, theme.changed), (Level::Default, false));

    s.set("general.theme", &Scope::Global, Value::Text("black".into()))
        .unwrap();
    let rows = s.page("general", &Scope::Global).unwrap();
    let theme = rows.iter().find(|r| r.key == "general.theme").unwrap();
    assert_eq!((theme.source, theme.changed), (Level::Global, true));

    assert_eq!(
        s.page("nope", &Scope::Global),
        Err(ErrorCode::SettingUnknown { key: "nope".into() })
    );
}

// ---- Defaults by device and console (Trello #89) ----

fn scope_of(console: ConsoleId) -> Scope {
    Scope::Game {
        console,
        game: GameKey::parse(&format!("{}:7e57", console.id())).unwrap(),
    }
}

#[test]
fn rewind_is_on_by_default_on_a_computer_but_for_3ds_and_off_on_a_phone() {
    let dir = TestDir::new("rewind-defaults");
    for (device, console, on) in [
        (Device::Desktop, ConsoleId::Gb, true),
        (Device::Desktop, ConsoleId::Gbc, true),
        (Device::Desktop, ConsoleId::Gba, true),
        (Device::Desktop, ConsoleId::Nds, true),
        (Device::Desktop, ConsoleId::N3ds, false),
        (Device::Phone, ConsoleId::Gb, false),
        (Device::Phone, ConsoleId::Gbc, false),
        (Device::Phone, ConsoleId::Gba, false),
        (Device::Phone, ConsoleId::Nds, false),
        (Device::Phone, ConsoleId::N3ds, false),
    ] {
        let mut s = Settings::open(dir.path("synced"), dir.path("local/device.json"), device);
        let expect = (Some(Value::Bool(on)), Level::Default);
        for scope in [Scope::Console { console }, scope_of(console)] {
            assert_eq!(
                value_of(&mut s, "speed.rew", &scope),
                expect,
                "{device:?} {console:?} {scope:?}"
            );
        }
        s.begin_session(console, GameKey::parse("gba:7e57").unwrap());
        assert_eq!(
            value_of(&mut s, "speed.rew", &Scope::Session),
            expect,
            "{device:?} {console:?} session"
        );
        // The rows of a page: the resolved default is not «changed».
        let row = s
            .page("speed", &Scope::Console { console })
            .unwrap()
            .into_iter()
            .find(|r| r.key == "speed.rew")
            .unwrap();
        assert_eq!((row.value, row.changed), (Some(Value::Bool(on)), false));
    }
    // The Global level has no console: the device's default.
    let mut desktop = settings(&dir);
    assert_eq!(
        value_of(&mut desktop, "speed.rew", &Scope::Global),
        (Some(Value::Bool(true)), Level::Default)
    );
    let mut phone = phone_settings(&dir);
    assert_eq!(
        value_of(&mut phone, "speed.rew", &Scope::Global),
        (Some(Value::Bool(false)), Level::Default)
    );
    // The schema the interface gets says the device's default.
    let default_of = |s: &Settings| {
        s.schema()
            .entries
            .into_iter()
            .find(|e| e.key == "speed.rew")
            .and_then(|e| e.default)
    };
    assert_eq!(default_of(&desktop), Some(Value::Bool(true)));
    assert_eq!(default_of(&phone), Some(Value::Bool(false)));
}

#[test]
fn the_library_is_a_list_on_a_phone_and_a_grid_on_a_computer() {
    // #29 (owner, 2026-11-22): `library.view`, per device, its default by the device.
    let dir = TestDir::new("library-view");
    let text = |v: &str| (Some(Value::Text(v.into())), Level::Default);
    let mut desktop = settings(&dir);
    assert_eq!(
        value_of(&mut desktop, "library.view", &Scope::Global),
        text("grid")
    );
    let mut phone = phone_settings(&dir);
    assert_eq!(
        value_of(&mut phone, "library.view", &Scope::Global),
        text("list")
    );
    assert!(entry("library.view").unwrap().per_device);
    // The choice stays on the device: never in the synced files.
    phone
        .set("library.view", &Scope::Global, Value::Text("grid".into()))
        .unwrap();
    assert_eq!(
        value_of(&mut phone, "library.view", &Scope::Global),
        (Some(Value::Text("grid".into())), Level::Global)
    );
    assert!(!synced_text(&dir).contains("library.view"));
}

#[test]
fn games_are_as_large_as_fits_on_a_phone_and_whole_pixels_on_a_computer() {
    // Trello #105 (owner, 2026-11-22): `video.scale` by the device, every console and level.
    let dir = TestDir::new("scale-defaults");
    let text = |v: &str| (Some(Value::Text(v.into())), Level::Default);
    let mut desktop = settings(&dir);
    let mut phone = phone_settings(&dir);
    for console in [
        ConsoleId::Gb,
        ConsoleId::Gba,
        ConsoleId::Nds,
        ConsoleId::N3ds,
    ] {
        for scope in [Scope::Console { console }, scope_of(console)] {
            assert_eq!(
                value_of(&mut desktop, "video.scale", &scope),
                text("integer")
            );
            assert_eq!(value_of(&mut phone, "video.scale", &scope), text("fit"));
        }
    }
    assert_eq!(
        value_of(&mut phone, "video.scale", &Scope::Global),
        text("fit")
    );
    // The user's «Pixel interi» on the phone holds.
    phone
        .set("video.scale", &Scope::Global, Value::Text("integer".into()))
        .unwrap();
    assert_eq!(
        value_of(&mut phone, "video.scale", &scope_of(ConsoleId::Gba)),
        (Some(Value::Text("integer".into())), Level::Global)
    );
}

#[test]
fn a_user_value_wins_over_a_default_rule_at_every_level() {
    let dir = TestDir::new("rewind-user");
    let mut s = phone_settings(&dir);
    let n3ds = ConsoleId::N3ds;
    let console = Scope::Console { console: n3ds };
    let game = scope_of(n3ds);

    // Global on: every console of the phone, 3DS included, follows it.
    s.set("speed.rew", &Scope::Global, Value::Bool(true))
        .unwrap();
    assert_eq!(
        value_of(&mut s, "speed.rew", &game),
        (Some(Value::Bool(true)), Level::Global)
    );
    s.reset("speed.rew", &Scope::Global).unwrap();

    // Console on, shown as changed on its page.
    s.set("speed.rew", &console, Value::Bool(true)).unwrap();
    assert_eq!(
        value_of(&mut s, "speed.rew", &game),
        (Some(Value::Bool(true)), Level::Console)
    );
    let row = s
        .page("speed", &console)
        .unwrap()
        .into_iter()
        .find(|r| r.key == "speed.rew")
        .unwrap();
    assert_eq!((row.source, row.changed), (Level::Console, true));
    s.reset("speed.rew", &console).unwrap();

    // Game on.
    s.set("speed.rew", &game, Value::Bool(true)).unwrap();
    assert_eq!(
        value_of(&mut s, "speed.rew", &game),
        (Some(Value::Bool(true)), Level::Game)
    );
    s.reset("speed.rew", &game).unwrap();

    // Session on.
    s.begin_session(n3ds, GameKey::parse("3ds:7e57").unwrap());
    s.set("speed.rew", &Scope::Session, Value::Bool(true))
        .unwrap();
    assert_eq!(
        value_of(&mut s, "speed.rew", &Scope::Session),
        (Some(Value::Bool(true)), Level::Session)
    );

    // And off on a computer, where the default is on.
    let mut desktop = settings(&dir);
    let gba = scope_of(ConsoleId::Gba);
    desktop.set("speed.rew", &gba, Value::Bool(false)).unwrap();
    assert_eq!(
        value_of(&mut desktop, "speed.rew", &gba),
        (Some(Value::Bool(false)), Level::Game)
    );
}

#[test]
fn a_default_rule_holds_by_device_and_console() {
    use super::schema::{DefaultRule, DefaultValue};
    let phone = DefaultRule {
        device: Some(Device::Phone),
        consoles: &[],
        value: DefaultValue::Bool(false),
    };
    assert!(phone.holds(Device::Phone, None));
    assert!(phone.holds(Device::Phone, Some(ConsoleId::Gba)));
    assert!(!phone.holds(Device::Desktop, Some(ConsoleId::Gba)));
    let n3ds = DefaultRule {
        device: None,
        consoles: &[ConsoleId::N3ds],
        value: DefaultValue::Bool(false),
    };
    assert!(n3ds.holds(Device::Desktop, Some(ConsoleId::N3ds)));
    assert!(n3ds.holds(Device::Phone, Some(ConsoleId::N3ds)));
    assert!(!n3ds.holds(Device::Desktop, Some(ConsoleId::Nds)));
    // The Global level has no console: a console rule does not hold there.
    assert!(!n3ds.holds(Device::Desktop, None));
}

// ---- Identity and wire format ----

#[test]
fn scopes_and_errors_have_the_interface_shape() {
    let scope: Scope =
        serde_json::from_value(json!({ "level": "game", "console": "gba", "game": "gba:1" }))
            .unwrap();
    assert_eq!(
        scope,
        Scope::Game {
            console: ConsoleId::Gba,
            game: GameKey::parse("gba:1").unwrap()
        }
    );
    let scope: Scope = serde_json::from_value(json!({ "level": "session" })).unwrap();
    assert_eq!(scope, Scope::Session);
    assert!(serde_json::from_value::<Scope>(
        json!({ "level": "game", "console": "gba", "game": "../x" })
    )
    .is_err());
    assert_eq!(serde_json::to_value(ConsoleId::N3ds).unwrap(), json!("3ds"));
    assert_eq!(
        serde_json::to_value(ErrorCode::SettingLevelRefused {
            key: "video.fps".into(),
            level: Level::Game,
            levels: vec![Level::Global],
        })
        .unwrap(),
        json!({ "code": "settingLevelRefused",
            "params": { "key": "video.fps", "level": "game", "levels": ["global"] } })
    );
}

// ---- Schema invariants ----

/// The design's final option ids: lowercase letters, digits, `_` and `.` (speeds like `0.5`),
/// starting and ending with a letter or digit. The interface turns `.` into `_` in i18n keys.
fn is_option_id(id: &str) -> bool {
    let edge = |c: char| c.is_ascii_lowercase() || c.is_ascii_digit();
    id.chars().next().is_some_and(edge)
        && id.chars().last().is_some_and(edge)
        && id.chars().all(|c| edge(c) || c == '_' || c == '.')
}

#[test]
fn the_catalogue_has_the_entries_of_the_design_and_the_bios_rows() {
    // 157 of the design, less `speed.splist` and `general.qmorder` (owner, 18/11), plus the
    // GB, GBC, DSi ARM7, DSi ARM9 and DSi firmware rows (owner, 2026-11-21, Trello #89), plus
    // the game clock's offset and date rows (Trello #102), and `library.versions` in place of
    // `library.region` (owner, 2026-11-22, #102), plus «Se il controller si scollega»
    // (`touch.tlost`, E14, owner 2026-11-22, #29), plus the library's Lista / Griglia
    // (`library.view`, owner 2026-11-22, #29), plus «Libera spazio» (`saves.space`, #29),
    // plus «Quando» of the Drive sync as five rows in place of `cloud.sauto`, plus
    // «Dimensione dell’interfaccia» (`general.uiscale`, #240), plus «Modalità streamer»
    // (`general.streamer`, #243), plus the input display's switch and place (`pad.inputdisp`,
    // `pad.idplace`, #242), plus the toolbar's three rows (`pad.toolbar`, `pad.tbedge`,
    // `pad.tblock`, #245), plus its pinned tools (`pad.tbtools`), plus the touchpad's
    // `touch.tfree` and `touch.tbpad` (#244), less `adv.inputs` (#353: `pad.inputdisp` is the input display),
    // less the touchpad's two again (dropped by the redesign, settings layout 6), less the ten
    // rows of later phases that no frame draws and `library.group` (Trello #375).
    assert_eq!(ENTRIES.len(), 174);
}

#[test]
fn keys_are_unique_and_belong_to_a_page() {
    let mut seen = HashSet::new();
    for e in ENTRIES {
        assert!(seen.insert(e.key), "duplicate key {}", e.key);
        let (prefix, key) = e.key.split_once('.').expect("key is <prefix>.<key>");
        assert!(PAGES.contains(&e.page()), "{}: unknown page", e.key);
        // The key's prefix is its page, but where a page took rows of another and the keys stayed
        // (Ridisegno 2 · 11): «Motore di emulazione», «Schermi e immagine» (the effect, the
        // picture and the sides), «Velocità di gioco» («Audio fuori da 1×»), «Generale» (the
        // presets).
        let kept = match e.page() {
            "engine" => ["perf", "cores"].contains(&prefix),
            "screens" => ["fx", "video"].contains(&prefix),
            "speed" => e.key == "audio.ff",
            "general" => prefix == "presets",
            _ => false,
        };
        assert!(prefix == e.page() || kept, "{}: page {}", e.key, e.page());
        assert!(
            !key.is_empty() && key.chars().all(|c| c.is_ascii_alphanumeric()),
            "{}: key part",
            e.key
        );
    }
    for page in PAGES {
        assert!(
            ENTRIES.iter().any(|e| e.page() == *page),
            "empty page {page}"
        );
    }
    let unique_pages: HashSet<_> = PAGES.iter().collect();
    assert_eq!(unique_pages.len(), PAGES.len());
}

#[test]
fn every_default_is_valid_for_its_kind() {
    for e in ENTRIES {
        match e.default_value() {
            Some(v) => assert!(
                e.has_value() && e.accepts_value(&v),
                "{}: default {v:?}",
                e.key
            ),
            None => assert!(!e.has_value(), "{}: no default", e.key),
        }
        // A rule's default has the entry's kind (the typed readers rely on it) and is offered
        // on the rule's devices.
        for rule in e.default_rules {
            let v = rule.value.to_value();
            let devices: &[Device] = match rule.device {
                Some(Device::Desktop) => &[Device::Desktop],
                Some(Device::Phone) => &[Device::Phone],
                None => &[Device::Desktop, Device::Phone],
            };
            for d in devices {
                assert!(
                    e.has_value() && v.as_ref().is_some_and(|v| e.accepts_value_on(v, *d)),
                    "{}: rule default {v:?} on {d:?}",
                    e.key
                );
            }
        }
    }
}

#[test]
fn choices_have_unique_well_formed_options() {
    for e in ENTRIES {
        let options: &[&str] = match e.kind {
            Kind::Choice { options, .. } | Kind::Multi { options } => options,
            Kind::Toggle
            | Kind::Slider { .. }
            | Kind::File
            | Kind::Folders
            | Kind::Colour { .. }
            | Kind::Text
            | Kind::Action { .. }
            | Kind::Bindings { .. }
            | Kind::ScreenLayout
            | Kind::TouchLayout
            | Kind::TouchScreens
            | Kind::KeyTable
            | Kind::DateTime { .. } => continue,
            Kind::Apply { options } => options,
        };
        assert!(!options.is_empty(), "{}: no options", e.key);
        let unique: HashSet<_> = options.iter().collect();
        assert_eq!(unique.len(), options.len(), "{}: duplicate options", e.key);
        for id in options {
            assert!(is_option_id(id), "{}: option {id:?}", e.key);
            assert!(
                !options.contains(&id.replace('.', "_").as_str()) || !id.contains('.'),
                "{}: {id:?} collides with its i18n key",
                e.key
            );
        }
    }
}

#[test]
fn the_groups_list_every_page_once_in_page_order() {
    let grouped: Vec<_> = GROUPS
        .iter()
        .flat_map(|g| g.pages.iter().copied())
        .collect();
    assert_eq!(grouped, PAGES.to_vec());
}

#[test]
fn the_tree_is_the_packages() {
    // SCHERMATE.md «11 · Impostazioni» (Ridisegno 2 · 11): Cloud on top, untitled; Gioco,
    // Controlli, App; «Avanzate» one row at the end of App, its four pages opened from there.
    let ids: Vec<&str> = GROUPS.iter().map(|g| g.id).collect();
    assert_eq!(ids, ["top", "game", "controls", "app", "advanced"]);
    let pages: Vec<Vec<&str>> = GROUPS.iter().map(|g| g.pages.to_vec()).collect();
    assert_eq!(
        pages,
        [
            vec!["cloud"],
            vec!["screens", "video", "audio", "speed", "saves"],
            vec!["touch", "pad"],
            vec!["general", "library", "a11y", "about"],
            vec!["bios", "consoles", "engine", "online"],
        ]
    );
    let flags: Vec<(bool, bool)> = GROUPS.iter().map(|g| (g.untitled, g.folded)).collect();
    assert_eq!(
        flags,
        [
            (true, false),
            (false, false),
            (false, false),
            (false, false),
            (false, true)
        ]
    );
    // Only the first is untitled and only the last folded: the interface draws them by the flag.
    assert!(GROUPS.iter().skip(1).all(|g| !g.untitled));
    assert!(GROUPS.iter().rev().skip(1).all(|g| !g.folded));
}

#[test]
fn the_rows_read_at_a_games_start_say_so() {
    // DS.md §3, class C (frames a11-008, a11-038, a11-050): «Vale dal prossimo avvio di un
    // gioco.»; the schema carries it only where it holds.
    let next: Vec<&str> = ENTRIES
        .iter()
        .filter(|e| e.next_game)
        .map(|e| e.key)
        .collect();
    // `video.api`: the GPU is opened again on a changed API when a game starts (frames a11-004,
    // a11-007).
    assert_eq!(next, ["video.api", "speed.spstart", "saves.resume"]);
    let json = serde_json::to_value(super::schema(Device::Desktop)).expect("schema serializes");
    let rows = json["entries"].as_array().expect("entries");
    let flag = |key: &str| {
        rows.iter()
            .find(|r| r["key"] == key)
            .map(|r| r.get("nextGame").cloned())
    };
    assert_eq!(flag("speed.spstart"), Some(Some(json!(true))));
    assert_eq!(flag("video.api"), Some(Some(json!(true))));
    assert_eq!(flag("video.fps"), Some(None));
}

#[test]
fn screens_and_picture_is_one_page_in_the_quick_menus_order() {
    // «Schermi e immagine» in place of Video › Immagine, Effetti schermo and Schermi di DS e 3DS.
    let sections = |page: &str| -> Vec<(&str, Vec<&str>)> {
        SECTIONS
            .iter()
            .filter(|s| s.page == page)
            .map(|s| (s.id, s.keys.to_vec()))
            .collect()
    };
    let screens = sections("screens");
    let ids: Vec<&str> = screens.iter().map(|(id, _)| *id).collect();
    // The quick menu's order (SCHERMATE.md T01): the DS / 3DS layout, the effect, the picture, the
    // rest of the two screens, the sides.
    assert_eq!(ids, ["layout", "effect", "image", "screens", "surround"]);
    assert_eq!(screens[0].1, ["screens.cycle", "screens.custom"]);
    assert_eq!(
        screens[1].1,
        ["fx.fxpick", "fx.fxint", "fx.fxbright", "fx.fxfile"]
    );
    assert_eq!(
        screens[2].1,
        ["video.scale", "video.filter", "video.aspect"]
    );
    // Video keeps the window, the counter and the graphics, not the picture.
    let video: Vec<&str> = sections("video")
        .into_iter()
        .flat_map(|(_, keys)| keys)
        .collect();
    assert!(!video
        .iter()
        .any(|k| k.starts_with("video.surround") || screens[2].1.contains(k)));
    // «Audio fuori da 1×» moved to «Velocità di gioco», under the two speeds.
    let speed = sections("speed");
    assert_eq!(&speed[0].1[..3], ["speed.ffval", "speed.slow", "audio.ff"]);
    assert!(!sections("audio")[0].1.contains(&"audio.ff"));
    // The presets close «Generale»; no page of their own.
    let general: Vec<&str> = sections("general").iter().map(|(id, _)| *id).collect();
    assert_eq!(general, ["look", "behaviour", "presets", "file"]);
    for gone in ["fx", "presets", "advanced"] {
        assert!(!PAGES.contains(&gone), "{gone} is still a page");
    }
}

#[test]
fn every_entry_is_in_one_section_of_its_page_in_catalogue_order() {
    let mut seen = HashSet::new();
    let mut order = Vec::new();
    for s in SECTIONS {
        assert!(PAGES.contains(&s.page), "section {} of unknown page", s.id);
        assert!(!s.keys.is_empty(), "empty section {}.{}", s.page, s.id);
        for key in s.keys {
            let e = entry(key).expect("section key is an entry");
            assert_eq!(e.page(), s.page, "{key} is not on page {}", s.page);
            assert!(seen.insert(*key), "{key} is in two sections");
            order.push(*key);
        }
    }
    let catalogue: Vec<_> = ENTRIES.iter().map(|e| e.key).collect();
    assert_eq!(order, catalogue, "sections follow the catalogue order");
}

#[test]
fn sliders_levels_and_phases_are_sane() {
    for e in ENTRIES {
        if let Kind::Slider { min, max, step, .. } = e.kind {
            assert!(min < max && step > 0, "{}: range", e.key);
        }
        assert!(!e.levels.list().is_empty(), "{}: no level", e.key);
        assert!(
            (1..=CURRENT_PHASE).contains(&e.phase),
            "{}: phase {}",
            e.key,
            e.phase
        );
    }
    assert_eq!(CURRENT_PHASE, 3);
}

#[test]
fn the_jit_row_is_shown_and_found_by_its_synonyms() {
    // Phase 2 is behind the current phase: the DS rows are on the pages and in both searches.
    let jit = entry("perf.jit").expect("the JIT row");
    assert!(jit.phase <= CURRENT_PHASE && jit.wired);
    let synonyms = super::catalog::SYNONYMS
        .iter()
        .find(|(key, _)| *key == "perf.jit")
        .map(|(_, words)| *words)
        .unwrap_or(&[]);
    assert!(synonyms.contains(&"dynarec"));
}

#[test]
fn the_3ds_rows_are_shown_and_read() {
    // Phase 3: the rows Azahar's options follow are on the pages.
    for key in [
        "video.texf",
        "consoles.n3dsmodel",
        "consoles.n3dsreg",
        "perf.shcache",
        "perf.cpuclock",
        "cores.azaudio",
    ] {
        let e = entry(key).expect(key);
        assert!(e.phase <= CURRENT_PHASE && e.wired, "{key}");
    }
}

#[test]
fn the_theme_entry_matches_the_interface() {
    let theme = entry("general.theme").unwrap();
    assert!(matches!(
        theme.kind,
        Kind::Choice {
            options: &["system", "dark", "black", "light"],
            ..
        }
    ));
    assert_eq!(theme.default_value(), Some(Value::Text("system".into())));
    assert!(theme.levels.accepts(Level::Global) && !theme.levels.accepts(Level::Game));
}

// ---- Options offered per device, presets, search synonyms ----

fn phone_settings(dir: &TestDir) -> Settings {
    Settings::open(
        dir.path("synced"),
        dir.path("local/device.json"),
        Device::Phone,
    )
}

#[test]
fn option_platforms_name_real_options_and_spare_the_default() {
    for e in ENTRIES {
        let Kind::Choice {
            options,
            option_platforms,
            ..
        } = e.kind
        else {
            continue;
        };
        for (id, _) in option_platforms {
            assert!(options.contains(id), "{}: unknown option {id:?}", e.key);
        }
        for device in [Device::Desktop, Device::Phone] {
            if !e.platform.includes(device) {
                continue;
            }
            let Some(Value::Text(default)) = e.default_value() else {
                panic!("{}: a choice without a text default", e.key)
            };
            assert!(
                e.offers(&default, device),
                "{}: default {default:?} not offered on {device:?}",
                e.key
            );
        }
    }
}

#[test]
fn keyboard_rows_are_left_out_of_the_phones_schema() {
    // «Veloce con la tastiera» (#118): the keyboard's Tab, nothing on a phone. A «solo
    // PC» row stays in the phone's schema (shown disabled with the reason); a keyboard row does
    // not reach it at all.
    let keyboard: Vec<&str> = ENTRIES
        .iter()
        .filter(|e| e.platform == Platform::Keyboard)
        .map(|e| e.key)
        .collect();
    assert_eq!(
        keyboard,
        [
            "speed.ffmode",
            "pad.keytable",
            "pad.ktplace",
            "pad.inputdisp",
            "pad.idplace",
            "pad.toolbar",
            "pad.tbedge",
            "pad.tblock",
            "pad.tbtools",
        ]
    );
    let listed =
        |device: Device, key: &str| super::schema(device).entries.iter().any(|e| e.key == key);
    assert!(listed(Device::Desktop, "speed.ffmode"));
    assert!(!listed(Device::Phone, "speed.ffmode"));
    // The key table (G12) is the keyboard's too: no row, no value on a phone.
    assert!(listed(Device::Desktop, "pad.keytable"));
    assert!(!listed(Device::Phone, "pad.keytable"));
    assert!(!listed(Device::Phone, "pad.ktplace"));
    assert!(listed(Device::Phone, "audio.out"), "a «solo PC» row stays");
    assert!(listed(Device::Desktop, "touch.tedit"), "a phone row stays");
    assert!(Platform::Keyboard.includes(Device::Desktop));
    assert!(!Platform::Keyboard.includes(Device::Phone));
}

#[test]
fn options_of_another_device_are_hidden_refused_and_skipped() {
    let surround = entry("video.surround").unwrap();
    assert_eq!(surround.hidden_options(Device::Phone), vec!["blur"]);
    assert!(surround.hidden_options(Device::Desktop).is_empty());
    assert_eq!(
        entry("pad.gyro").unwrap().hidden_options(Device::Desktop),
        vec!["phone"]
    );
    assert_eq!(
        entry("pad.gyro").unwrap().hidden_options(Device::Phone),
        vec!["mouse"]
    );
    assert_eq!(
        entry("pad.pointer")
            .unwrap()
            .hidden_options(Device::Desktop),
        vec!["touch"]
    );
    assert!(entry("pad.pointer")
        .unwrap()
        .hidden_options(Device::Phone)
        .is_empty());
    let schema = super::schema(Device::Phone);
    let dto = schema.entries.iter().find(|e| e.key == "video.surround");
    assert_eq!(dto.map(|e| e.hidden_options.clone()), Some(vec!["blur"]));

    // The desktop stores «blur» in the synced global file; the phone reads the same files.
    let dir = TestDir::new("option-platform");
    let blur = Value::Text("blur".into());
    let mut desktop = settings(&dir);
    desktop
        .set("video.surround", &Scope::Global, blur.clone())
        .unwrap();
    assert_eq!(
        value_of(&mut desktop, "video.surround", &Scope::Global),
        (Some(blur.clone()), Level::Global)
    );
    let mut phone = phone_settings(&dir);
    assert_eq!(
        value_of(&mut phone, "video.surround", &Scope::Global),
        (Some(Value::Text("black".into())), Level::Default)
    );
    // A weaker level that the phone can use shows through.
    phone
        .set(
            "video.surround",
            &Scope::Global,
            Value::Text("cover".into()),
        )
        .unwrap();
    desktop
        .set("video.surround", &console_scope(), blur.clone())
        .unwrap();
    assert_eq!(
        value_of(&mut phone, "video.surround", &console_scope()),
        (Some(Value::Text("cover".into())), Level::Global)
    );
    assert_eq!(
        phone.set("video.surround", &Scope::Global, blur),
        Err(ErrorCode::SettingInvalidValue {
            key: "video.surround".into()
        })
    );
}

#[test]
fn presets_are_actions_without_a_value() {
    let preset = entry("presets.preset").unwrap();
    assert!(matches!(preset.kind, Kind::Apply { options } if !options.is_empty()));
    assert!(!preset.has_value());
    assert_eq!(preset.default_value(), None);
    let dir = TestDir::new("presets");
    let mut s = settings(&dir);
    assert_eq!(
        s.set(
            "presets.preset",
            &Scope::Global,
            Value::Text("faithful".into())
        ),
        Err(ErrorCode::SettingInvalidValue {
            key: "presets.preset".into()
        })
    );
    assert_eq!(
        value_of(&mut s, "presets.preset", &Scope::Global),
        (None, Level::Default)
    );
}

#[test]
fn synonyms_point_at_entries_and_reach_the_schema() {
    for (pattern, words) in super::catalog::SYNONYMS {
        match pattern.strip_suffix(".*") {
            Some(page) => assert!(PAGES.contains(&page), "{pattern}: unknown page"),
            None => assert!(entry(pattern).is_some(), "{pattern}: unknown entry"),
        }
        assert!(!words.is_empty(), "{pattern}: no words");
        for w in *words {
            assert_eq!(w.to_lowercase(), *w, "{pattern}: {w:?} is not lower case");
        }
    }
    assert!(super::synonyms("bios.bds7").contains(&"firmware"));
    assert!(super::synonyms("video.vsync").contains(&"tearing"));
    // Its name lost «(V-Sync)» (Ridisegno 25b): the search still finds it by that word.
    assert!(super::synonyms("video.vsync").contains(&"vsync"));
    assert!(super::synonyms("video.fps").is_empty());
    let schema = super::schema(Device::Desktop);
    let vsync = schema.entries.iter().find(|e| e.key == "video.vsync");
    assert!(vsync.is_some_and(|e| e.synonyms.contains(&"strappo")));
}

#[test]
fn the_engine_page_holds_performance_engines_and_tools_with_their_keys() {
    // T14 (#59 item 10): «Prestazioni» and «Opzioni avanzate dell'emulatore» are one page,
    // «Motore di emulazione» (Ridisegno 2 · 11), under «Avanzate» between «Opzioni per console»
    // and «Online e integrazioni».
    let keys: Vec<&str> = ENTRIES
        .iter()
        .filter(|e| e.page() == "engine")
        .map(|e| e.key)
        .collect();
    let count = |prefix: &str| keys.iter().filter(|k| k.starts_with(prefix)).count();
    assert_eq!(keys.len(), 14);
    assert_eq!((count("perf."), count("cores.")), (4, 10));
    let sections: Vec<&str> = SECTIONS
        .iter()
        .filter(|s| s.page == "engine")
        .map(|s| s.id)
        .collect();
    assert_eq!(sections, ["mgba", "perf", "melonds", "azahar"]);
    let advanced = GROUPS.iter().find(|g| g.id == "advanced").map(|g| g.pages);
    assert_eq!(
        advanced,
        Some(&["bios", "consoles", "engine", "online"][..])
    );
    // 16 pages of entries; «Impostazioni più usate», «Spazio» and the «Avanzate» row's page are
    // the interface's own.
    assert_eq!(PAGES.len(), 16);
    for gone in ["cores", "perf", "adv"] {
        assert!(!PAGES.contains(&gone), "{gone} is still a page");
    }
    // Not a «Tutti i giochi» only page: the scope bar shows there.
    assert!(ENTRIES
        .iter()
        .any(|e| e.page() == "engine" && e.levels.console));
}

#[test]
fn show_if_names_a_choice_of_the_same_page_and_its_options() {
    let mut conditional = Vec::new();
    for e in ENTRIES {
        let Some(cond) = e.show_if else { continue };
        conditional.push(e.key);
        let other = entry(cond.key).expect("show_if names an entry");
        assert_eq!(other.page(), e.page(), "{}", e.key);
        assert!(!cond.values.is_empty(), "{}", e.key);
        // A switch is named by its value as text: `true` or `false`.
        let options: &[&str] = if let Kind::Choice { options, .. } = other.kind {
            options
        } else if matches!(other.kind, Kind::Toggle) {
            &["true", "false"]
        } else {
            panic!("{}: show_if on a {:?}", e.key, other.kind)
        };
        for v in cond.values {
            assert!(
                options.contains(v),
                "{}: {v} is no option of {}",
                e.key,
                cond.key
            );
        }
    }
    assert_eq!(
        conditional,
        [
            "video.surroundSet",
            "video.surroundImg",
            "video.surroundDim",
            "video.surroundAnim",
            "saves.rtcdays",
            "saves.rtchours",
            "saves.rtcminutes",
            "saves.rtcdate",
            "touch.thapt"
        ]
    );
}

#[test]
fn rows_show_by_the_value_of_another_row() {
    let shown = |key: &str, surround: Option<&str>| {
        let cond = entry(key).and_then(|e| e.show_if).expect("conditional row");
        cond.holds(surround.map(|s| Value::Text(s.into())).as_ref())
    };
    // «Sfondo pronto» and «Sfondo animato» only with the built-in backgrounds.
    for key in ["video.surroundSet", "video.surroundAnim"] {
        assert!(shown(key, Some("builtin")), "{key}");
        assert!(!shown(key, Some("image")), "{key}");
        assert!(!shown(key, Some("black")), "{key}");
    }
    // «Immagine di sfondo» only with your own image.
    assert!(shown("video.surroundImg", Some("image")));
    assert!(!shown("video.surroundImg", Some("cover")));
    // «Oscura lo sfondo» with anything but black.
    assert!(!shown("video.surroundDim", Some("black")));
    assert!(shown("video.surroundDim", Some("blur")));
    assert!(shown("video.surroundDim", Some("image")));
    // A value of the wrong shape, or none, is none of the listed ones.
    assert!(!shown("video.surroundImg", None));
    assert!(shown("video.surroundDim", None));
    let cond = entry("video.surroundSet").and_then(|e| e.show_if);
    assert_eq!(cond.map(|c| c.holds(Some(&Value::Bool(true)))), Some(false));
}

#[test]
fn the_layout_editors_show_now_ahead_of_their_pages() {
    // Trello #111: the C09 and C06 rows open their editors from Settings in phase 1; the rest of
    // their pages keeps its phase (the screens' rows 2, the touch rows 4 but the style and the
    // vibration).
    let phase = |key: &str| entry(key).map(|e| e.phase);
    assert_eq!(phase("screens.custom"), Some(1));
    assert_eq!(phase("touch.tedit"), Some(1));
    let custom = entry("screens.custom").expect("the screens editor row");
    assert!(matches!(custom.kind, Kind::ScreenLayout));
    assert!(custom.wired && custom.levels.console && custom.levels.game && !custom.levels.global);
    let tedit = entry("touch.tedit").expect("the touch editor row");
    assert!(matches!(tedit.kind, Kind::TouchLayout));
    assert!(tedit.wired && tedit.levels.console && !tedit.levels.global && !tedit.levels.game);
    for key in [
        "screens.cycle",
        "screens.ratio",
        "screens.gap",
        "screens.rot",
    ] {
        assert_eq!(phase(key), Some(2), "{key}");
    }
    // Trello #311: every touch row is read, so every one is shown (phase 1), on the phone only.
    for key in [
        "touch.tport",
        "touch.tland",
        "touch.topac",
        "touch.thide",
        "touch.tpad",
        "touch.tlost",
    ] {
        let e = entry(key).expect(key);
        assert!(e.wired && e.phase <= CURRENT_PHASE, "{key}");
        assert_eq!(e.phase, 1, "{key}");
        assert!(
            matches!(e.platform, super::schema::Platform::Phone),
            "{key}"
        );
    }
}

#[test]
fn the_vibration_strength_shows_only_with_the_vibration_on() {
    let cond = entry("touch.thapt")
        .and_then(|e| e.show_if)
        .expect("conditional row");
    assert_eq!(cond.key, "touch.tvib");
    assert!(cond.holds(Some(&Value::Bool(true))));
    assert!(!cond.holds(Some(&Value::Bool(false))));
    // No value is none of the listed ones (a value of the wrong kind never gets here: the store
    // drops it when it reads the file).
    assert!(!cond.holds(None));
    let vib = entry("touch.tvib").expect("the vibration switch");
    assert!(matches!(vib.kind, Kind::Toggle));
    assert!(matches!(vib.default, DefaultValue::Bool(true)));
    // Shown now, on this device only, kept on the phone.
    assert_eq!(
        (vib.phase, entry("touch.thapt").map(|e| e.phase)),
        (1, Some(1))
    );
    assert!(vib.per_device && vib.levels.global && !vib.levels.console && !vib.levels.game);
}

#[test]
fn show_if_reaches_the_schema_only_where_set() {
    let json = serde_json::to_value(super::schema(Device::Desktop)).expect("schema serializes");
    let rows = json["entries"].as_array().expect("entries");
    let row = |key: &str| rows.iter().find(|r| r["key"] == key).cloned();
    assert_eq!(
        row("video.surroundDim").map(|r| r["showIf"].clone()),
        Some(json!({ "key": "video.surround", "values": ["black"], "not": true }))
    );
    assert_eq!(
        row("video.scale").map(|r| r.get("showIf").is_none()),
        Some(true)
    );
    assert_eq!(
        row("perf.frameskip").map(|r| r["page"].clone()),
        Some(json!("engine"))
    );
}

// ---- Recent changes («Modificate di recente», T01) ----

thread_local! {
    /// The test clock: each test runs on its own thread.
    static NOW: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
}

fn test_clock() -> u64 {
    NOW.with(std::cell::Cell::get)
}

fn at(ms: u64) {
    NOW.with(|now| now.set(ms));
}

fn timed_settings(dir: &TestDir) -> Settings {
    let mut s = settings(dir);
    s.clock = test_clock;
    s
}

fn recent_keys(s: &mut Settings) -> Vec<(&'static str, Level, u64)> {
    s.recent(10)
        .into_iter()
        .map(|r| (r.key, r.level, r.at))
        .collect()
}

#[test]
fn recent_changes_list_the_newest_first_across_levels() {
    let dir = TestDir::new("recent-levels");
    let mut s = timed_settings(&dir);
    at(1_000);
    s.set("video.scale", &Scope::Global, option("video.scale", 2))
        .unwrap();
    at(3_000);
    s.set("fx.fxint", &console_scope(), Value::Int(40)).unwrap();
    at(2_000);
    s.set("video.filter", &game_scope(), option("video.filter", 0))
        .unwrap();

    let recent = s.recent(10);
    assert_eq!(
        recent
            .iter()
            .map(|r| (r.key, r.level, r.at))
            .collect::<Vec<_>>(),
        [
            ("fx.fxint", Level::Console, 3_000),
            ("video.filter", Level::Game, 2_000),
            ("video.scale", Level::Global, 1_000),
        ]
    );
    assert_eq!(recent[0].console, Some(ConsoleId::Gba));
    assert_eq!(recent[0].game, None);
    assert_eq!(recent[1].game, Some(game()));
    assert_eq!(recent[2].console, None);
    // The limit keeps the newest.
    assert_eq!(s.recent(1).len(), 1);
    assert_eq!(s.recent(1)[0].key, "fx.fxint");
}

#[test]
fn a_new_change_moves_the_key_up_and_survives_a_restart() {
    let dir = TestDir::new("recent-update");
    {
        let mut s = timed_settings(&dir);
        at(1_000);
        s.set("video.scale", &Scope::Global, option("video.scale", 1))
            .unwrap();
        at(2_000);
        s.set("audio.vol", &Scope::Global, Value::Int(30)).unwrap();
        at(5_000);
        s.set("video.scale", &Scope::Global, option("video.scale", 2))
            .unwrap();
    }
    let mut fresh = settings(&dir);
    assert_eq!(
        recent_keys(&mut fresh),
        [
            ("video.scale", Level::Global, 5_000),
            ("audio.vol", Level::Global, 2_000),
        ]
    );
}

#[test]
fn a_reset_counts_as_a_change_at_its_level() {
    let dir = TestDir::new("recent-reset");
    let mut s = timed_settings(&dir);
    at(1_000);
    s.set("fx.fxint", &console_scope(), Value::Int(40)).unwrap();
    at(4_000);
    s.reset("fx.fxint", &console_scope()).unwrap();
    assert_eq!(recent_keys(&mut s), [("fx.fxint", Level::Console, 4_000)]);
    // The value itself is gone: the weaker level shows through.
    assert_eq!(
        value_of(&mut s, "fx.fxint", &console_scope()).1,
        Level::Default
    );
}

#[test]
fn the_session_records_nothing_until_committed() {
    let dir = TestDir::new("recent-session");
    let mut s = timed_settings(&dir);
    s.begin_session(ConsoleId::Gba, game());
    at(1_000);
    s.set("fx.fxint", &Scope::Session, Value::Int(50)).unwrap();
    assert!(s.recent(10).is_empty());
    at(7_000);
    s.commit_session(CommitTarget::Console).unwrap();
    assert_eq!(recent_keys(&mut s), [("fx.fxint", Level::Console, 7_000)]);
}

#[test]
fn change_times_follow_the_value_into_its_file() {
    let dir = TestDir::new("recent-files");
    let mut s = timed_settings(&dir);
    at(1_000);
    // Per device: the time stays on this device, like the value.
    s.set("video.vsync", &Scope::Global, Value::Bool(false))
        .unwrap();
    at(2_000);
    s.set(PORTABLE, &Scope::Global, option(PORTABLE, 1))
        .unwrap();

    assert!(!synced_text(&dir).contains("video.vsync"));
    let synced: serde_json::Value = serde_json::from_str(&dir.read("synced/global.json")).unwrap();
    assert_eq!(synced["$changed"][PORTABLE], json!(2_000));
    let device: serde_json::Value = serde_json::from_str(&dir.read("local/device.json")).unwrap();
    assert_eq!(device["global"]["$changed"]["video.vsync"], json!(1_000));
    assert_eq!(
        recent_keys(&mut s),
        [
            (PORTABLE, Level::Global, 2_000),
            ("video.vsync", Level::Global, 1_000),
        ]
    );
}

#[test]
fn unknown_or_malformed_change_records_are_skipped() {
    let dir = TestDir::new("recent-unknown");
    dir.write(
        "synced/global.json",
        r#"{ "$changed": { "future.thing": 9000, "video.scale": "soon", "audio.vol": 10, "presets.preset": 20 } }"#,
    );
    dir.write("synced/console/gba.json", r#"{ "$changed": [1, 2] }"#);
    let mut s = settings(&dir);
    assert_eq!(recent_keys(&mut s), [("audio.vol", Level::Global, 10)]);
    // And the unknown record survives the next write.
    s.set("audio.vol", &Scope::Global, Value::Int(20)).unwrap();
    let synced: serde_json::Value = serde_json::from_str(&dir.read("synced/global.json")).unwrap();
    assert_eq!(synced["$changed"]["future.thing"], json!(9000));
}

#[test]
fn values_of_removed_entries_are_kept_but_never_listed() {
    // `speed.splist` and `general.qmorder` left the catalogue on 18/11: a stored value stays
    // in the file (unknown keys are kept) and «Modificate di recente» skips it.
    let dir = TestDir::new("recent-removed");
    dir.write(
        "synced/global.json",
        r#"{ "speed.splist": ["1", "2"], "general.qmorder": "x", "$changed": { "speed.splist": 30, "general.qmorder": 40, "audio.vol": 10 } }"#,
    );
    let mut s = settings(&dir);
    assert_eq!(recent_keys(&mut s), [("audio.vol", Level::Global, 10)]);
    s.set("audio.vol", &Scope::Global, Value::Int(20)).unwrap();
    let synced: serde_json::Value = serde_json::from_str(&dir.read("synced/global.json")).unwrap();
    assert_eq!(synced["speed.splist"], json!(["1", "2"]));
    assert_eq!(synced["$changed"]["general.qmorder"], json!(40));
}

#[test]
fn recent_changes_have_the_interface_shape() {
    let dir = TestDir::new("recent-shape");
    let mut s = timed_settings(&dir);
    at(42);
    s.set("fx.fxint", &console_scope(), Value::Int(40)).unwrap();
    let json = serde_json::to_value(s.recent(1)).unwrap();
    assert_eq!(
        json,
        json!([{ "key": "fx.fxint", "level": "console", "console": "gba", "game": null, "at": 42 }])
    );
}

#[test]
fn the_most_used_reach_the_schema() {
    let schema = super::schema(Device::Desktop);
    let most: Vec<&str> = schema
        .entries
        .iter()
        .filter(|e| e.most_used)
        .map(|e| e.key)
        .collect();
    assert_eq!(most.len(), 7);
    let json = serde_json::to_value(&schema).unwrap();
    let scale = json["entries"]
        .as_array()
        .unwrap()
        .iter()
        .find(|e| e["key"] == "video.scale")
        .unwrap();
    assert_eq!(scale["mostUsed"], json!(true));
}

#[test]
fn game_overrides_list_the_game_values_with_the_console_value_beside() {
    let dir = TestDir::new("overrides");
    let mut s = settings(&dir);
    let scale = "video.scale";
    let vol = "audio.vol";
    s.set(scale, &Scope::Global, option(scale, 1)).unwrap();
    s.set(scale, &console_scope(), option(scale, 2)).unwrap();
    s.set(scale, &game_scope(), option(scale, 0)).unwrap();
    // «Tutti i giochi» only: audio.vol has no Console level, its games get the Global value.
    s.set(vol, &Scope::Global, Value::Int(50)).unwrap();
    s.set(vol, &game_scope(), Value::Int(30)).unwrap();
    // Changes «in prova» are not the game's yet.
    s.begin_session(ConsoleId::Gba, game());
    s.set("video.filter", &Scope::Session, option("video.filter", 2))
        .unwrap();

    let list = s.game_overrides(ConsoleId::Gba, &game());
    let seen: Vec<(&str, Value, Value, Level)> = list
        .iter()
        .map(|o| (o.key, o.value.clone(), o.without.clone(), o.without_level))
        .collect();
    assert_eq!(
        seen,
        vec![
            (scale, option(scale, 0), option(scale, 2), Level::Console),
            (vol, Value::Int(30), Value::Int(50), Level::Global),
        ]
    );
    assert_eq!(list[0].page, "screens");

    // Another game of the same console has none.
    let other = GameKey::parse("gba:0de7").unwrap();
    assert!(s.game_overrides(ConsoleId::Gba, &other).is_empty());

    // Ripristina: once reset, the value leaves the list.
    s.reset(scale, &game_scope()).unwrap();
    let keys: Vec<&str> = s
        .game_overrides(ConsoleId::Gba, &game())
        .iter()
        .map(|o| o.key)
        .collect();
    assert_eq!(keys, vec![vol]);
}

#[test]
fn reset_game_removes_every_value_of_that_game_only_in_one_write() {
    let dir = TestDir::new("reset-game");
    let mut s = settings(&dir);
    let other = GameKey::parse("gba:0de7").unwrap();
    let other_scope = Scope::Game {
        console: ConsoleId::Gba,
        game: other.clone(),
    };
    s.set("video.scale", &game_scope(), option("video.scale", 0))
        .unwrap();
    s.set("audio.vol", &game_scope(), Value::Int(30)).unwrap();
    s.set("audio.vol", &other_scope, Value::Int(20)).unwrap();
    s.set("audio.vol", &Scope::Global, Value::Int(50)).unwrap();

    let mut keys = s.reset_game(ConsoleId::Gba, &game()).unwrap();
    keys.sort_unstable();
    assert_eq!(keys, vec!["audio.vol", "video.scale"]);
    assert!(s.game_overrides(ConsoleId::Gba, &game()).is_empty());
    assert_eq!(
        value_of(&mut s, "audio.vol", &game_scope()),
        (Some(Value::Int(50)), Level::Global)
    );
    // The other game and «Tutti i giochi» keep theirs, on disk too.
    let mut again = settings(&dir);
    assert_eq!(again.game_overrides(ConsoleId::Gba, &other).len(), 1);
    assert!(again.game_overrides(ConsoleId::Gba, &game()).is_empty());
    // Nothing left: nothing to write, nothing said.
    assert!(again
        .reset_game(ConsoleId::Gba, &game())
        .unwrap()
        .is_empty());
}

#[test]
fn reset_level_removes_every_value_of_that_level_only_this_devices_too() {
    let dir = TestDir::new("reset-level");
    let mut s = settings(&dir);
    let key = "video.scale";
    let per_device = "video.vsync";
    assert!(entry(per_device).unwrap().per_device);
    s.set(key, &Scope::Global, option(key, 0)).unwrap();
    s.set(per_device, &Scope::Global, Value::Bool(false))
        .unwrap();
    s.set(key, &console_scope(), option(key, 2)).unwrap();
    s.set(key, &game_scope(), option(key, 0)).unwrap();

    let mut keys = s.reset_level(&Scope::Global).unwrap();
    keys.sort_unstable();
    assert_eq!(keys, vec![key, per_device]);
    assert_eq!(value_of(&mut s, key, &Scope::Global).1, Level::Default);
    assert_eq!(
        value_of(&mut s, per_device, &Scope::Global).1,
        Level::Default
    );
    // The console and the game keep theirs, on disk too.
    let mut again = settings(&dir);
    assert_eq!(
        value_of(&mut again, key, &console_scope()),
        (Some(option(key, 2)), Level::Console)
    );
    assert_eq!(
        value_of(&mut again, key, &game_scope()),
        (Some(option(key, 0)), Level::Game)
    );
    // Nothing left: nothing to write, nothing said.
    assert!(again.reset_level(&Scope::Global).unwrap().is_empty());

    // The console's level: the game's value stays.
    assert_eq!(again.reset_level(&console_scope()).unwrap(), vec![key]);
    assert_eq!(
        value_of(&mut again, key, &console_scope()).1,
        Level::Default
    );
    assert_eq!(value_of(&mut again, key, &game_scope()).1, Level::Game);

    // The session's level, in memory.
    again.begin_session(ConsoleId::Gba, game());
    again.set(key, &Scope::Session, option(key, 2)).unwrap();
    assert_eq!(again.reset_level(&Scope::Session).unwrap(), vec![key]);
    assert_eq!(
        value_of(&mut again, key, &Scope::Session),
        (Some(option(key, 0)), Level::Game)
    );
}

#[test]
fn game_overrides_say_what_the_game_gets_without_its_value_down_to_the_default() {
    let dir = TestDir::new("overrides-without");
    let mut s = settings(&dir);
    // Nothing at the console's level nor at «Tutti i giochi»: the default, never nothing.
    s.set("speed.rew", &game_scope(), Value::Bool(false))
        .unwrap();
    // A 3DS game: the default has a rule of its own for 3DS (rewind off), and that is what the
    // game gets without its value.
    let n3ds = GameKey::parse("3ds:7e57").unwrap();
    let n3ds_scope = Scope::Game {
        console: ConsoleId::N3ds,
        game: n3ds.clone(),
    };
    s.set("speed.rew", &n3ds_scope, Value::Bool(true)).unwrap();

    let gba = s.game_overrides(ConsoleId::Gba, &game());
    assert_eq!(gba.len(), 1);
    assert_eq!(
        (gba[0].without.clone(), gba[0].without_level),
        (Value::Bool(true), Level::Default)
    );
    let n3ds_list = s.game_overrides(ConsoleId::N3ds, &n3ds);
    assert_eq!(n3ds_list.len(), 1);
    assert_eq!(n3ds_list[0].value, Value::Bool(true));
    assert_eq!(
        (n3ds_list[0].without.clone(), n3ds_list[0].without_level),
        (Value::Bool(false), Level::Default)
    );

    // Set for every game, then for every GBA game: each is what the game falls back to (the
    // game's own value stays stored as it was).
    s.set("speed.rew", &Scope::Global, Value::Bool(false))
        .unwrap();
    let gba = s.game_overrides(ConsoleId::Gba, &game());
    assert_eq!(
        (gba[0].without.clone(), gba[0].without_level),
        (Value::Bool(false), Level::Global)
    );
    s.set("speed.rew", &console_scope(), Value::Bool(true))
        .unwrap();
    let gba = s.game_overrides(ConsoleId::Gba, &game());
    assert_eq!(
        (gba[0].without.clone(), gba[0].without_level),
        (Value::Bool(true), Level::Console)
    );
}

// ---- Game Boy / Game Boy Color core options (core_values.rs) ----

/// The core options a game of `console` gets from these settings.
fn gb_options(s: Settings, console: ConsoleId) -> Vec<(String, String)> {
    let s = std::cell::RefCell::new(s);
    let scope = Scope::Game {
        console,
        game: GameKey::parse("gb:7e57").unwrap(),
    };
    super::core_values::core_options(CoreId::Mgba, console, |key| {
        s.borrow_mut()
            .resolve(key, &scope)
            .ok()
            .and_then(|r| r.value)
    })
}

fn pairs(list: &[(&str, &str)]) -> Vec<(String, String)> {
    list.iter()
        .map(|(k, v)| ((*k).to_owned(), (*v).to_owned()))
        .collect()
}

#[test]
fn gb_defaults_become_mgba_options() {
    let dir = TestDir::new("gb-core-defaults");
    assert_eq!(
        gb_options(settings(&dir), ConsoleId::Gb),
        pairs(&[
            ("mgba_gb_model", "Autodetect"),
            ("mgba_gb_colors", "DMG Green"),
            ("mgba_gb_colors_preset", "0"),
            ("mgba_sgb_borders", "ON"),
            // perf.frameskip «auto»: mGBA's auto mode, which skips nothing without the audio
            // buffer callback (core_values/mgba.rs).
            ("mgba_frameskip", "auto"),
            ("mgba_frameskip_interval", "0"),
            ("mgba_use_bios", "ON"),
            ("mgba_skip_bios", "OFF"),
            ("mgba_audio_low_pass_filter", "disabled"),
            ("mgba_allow_opposing_directions", "no"),
        ])
    );
}

#[test]
fn gbc_console_level_changes_reach_the_core_and_not_gb() {
    let dir = TestDir::new("gb-core-console");
    let mut s = settings(&dir);
    let gbc = Scope::Console {
        console: ConsoleId::Gbc,
    };
    s.set("consoles.gbmodel", &gbc, Value::Text("gbc".into()))
        .unwrap();
    s.set("consoles.gbpal", &gbc, Value::Text("gbc".into()))
        .unwrap();
    s.set("consoles.sgb", &gbc, Value::Bool(false)).unwrap();
    let out = gb_options(s, ConsoleId::Gbc);
    for pair in pairs(&[
        ("mgba_gb_model", "Game Boy Color"),
        ("mgba_gb_colors", "Grayscale"),
        ("mgba_gb_colors_preset", "1"),
        ("mgba_sgb_borders", "OFF"),
    ]) {
        assert!(out.contains(&pair), "{pair:?} missing from {out:?}");
    }
    // The Game Boy console keeps its own values.
    let s = settings(&dir);
    assert!(gb_options(s, ConsoleId::Gb).contains(&("mgba_gb_model".into(), "Autodetect".into())));
}

#[test]
fn the_grey_palette_is_mgbas_grayscale_without_a_hardware_preset() {
    let dir = TestDir::new("gb-core-grey");
    let mut s = settings(&dir);
    let gb = Scope::Console {
        console: ConsoleId::Gb,
    };
    s.set("consoles.gbpal", &gb, Value::Text("gray".into()))
        .unwrap();
    let out = gb_options(s, ConsoleId::Gb);
    for pair in pairs(&[
        ("mgba_gb_colors", "Grayscale"),
        ("mgba_gb_colors_preset", "0"),
    ]) {
        assert!(out.contains(&pair), "{pair:?} missing from {out:?}");
    }
}

#[test]
fn every_gb_choice_maps_to_an_mgba_value() {
    // Every option id of the catalogue's GB entries has a core value: a new id without one
    // would silently leave the core on its default.
    for key in ["consoles.gbmodel", "consoles.gbpal"] {
        let Some(Kind::Choice { options, .. }) = entry(key).map(|e| e.kind) else {
            panic!("{key} is not a choice");
        };
        for id in options {
            let out = super::core_values::core_options(CoreId::Mgba, ConsoleId::Gb, |k| {
                (k == key).then(|| Value::Text((*id).to_owned()))
            });
            assert!(!out.is_empty(), "{key}={id} has no mGBA value");
        }
    }
}

#[test]
fn gba_gets_no_gb_options_and_gb_no_gba_options() {
    let dir = TestDir::new("gb-core-gba");
    let gba = gb_options(settings(&dir), ConsoleId::Gba);
    assert!(gba
        .iter()
        .all(|(k, _)| !k.starts_with("mgba_gb_") && k != "mgba_sgb_borders"));
    let gb = gb_options(settings(&dir), ConsoleId::Gb);
    for k in [
        "mgba_color_correction",
        "mgba_interframe_blending",
        "mgba_solar_sensor_level",
    ] {
        assert!(
            gb.iter().all(|(key, _)| key != k),
            "{k} reached a Game Boy game"
        );
    }
}

// ---- Every core's option table (core_values.rs) ----

#[test]
fn frameskip_drives_mgba_on_every_mgba_console_live() {
    use super::core_values::{mapped, Apply};
    let cases = [
        ("auto", "auto", "0"),
        ("never", "disabled", "0"),
        ("1", "fixed_interval", "1"),
        ("2", "fixed_interval", "2"),
        ("3", "fixed_interval", "3"),
        ("4", "fixed_interval", "4"),
    ];
    let Some(Kind::Choice { options, .. }) = entry("perf.frameskip").map(|e| e.kind) else {
        panic!("perf.frameskip is not a choice");
    };
    assert_eq!(
        options.len(),
        cases.len(),
        "a frameskip option without a case"
    );
    for console in [ConsoleId::Gb, ConsoleId::Gbc, ConsoleId::Gba] {
        for (id, mode, interval) in cases {
            let out: Vec<_> = mapped(CoreId::Mgba, console, |k| {
                (k == "perf.frameskip").then(|| Value::Text(id.to_owned()))
            });
            let got: Vec<(&str, &str)> = out.iter().map(|o| (o.key, o.value.as_str())).collect();
            assert_eq!(
                got,
                [
                    ("mgba_frameskip", mode),
                    ("mgba_frameskip_interval", interval)
                ],
                "{console:?} {id}"
            );
            assert!(out.iter().all(|o| o.apply == Apply::Live));
        }
    }
    // melonDS DS has no equivalent: nothing is asked, and the schema marks the row.
    assert!(mapped(CoreId::MelonDsDs, ConsoleId::Nds, |k| {
        (k == "perf.frameskip").then(|| Value::Text("2".into()))
    })
    .is_empty());
}

#[test]
fn gba_defaults_become_mgba_options() {
    let dir = TestDir::new("gba-core-defaults");
    assert_eq!(
        gb_options(settings(&dir), ConsoleId::Gba),
        pairs(&[
            ("mgba_color_correction", "Auto"),
            ("mgba_interframe_blending", "OFF"),
            ("mgba_solar_sensor_level", "5"),
            ("mgba_frameskip", "auto"),
            ("mgba_frameskip_interval", "0"),
            ("mgba_use_bios", "ON"),
            ("mgba_skip_bios", "OFF"),
            ("mgba_audio_low_pass_filter", "disabled"),
            ("mgba_allow_opposing_directions", "no"),
        ])
    );
}

#[test]
fn gba_game_and_session_levels_reach_the_core() {
    let dir = TestDir::new("gba-core-levels");
    let mut s = settings(&dir);
    let gba = Scope::Console {
        console: ConsoleId::Gba,
    };
    let game = Scope::Game {
        console: ConsoleId::Gba,
        game: GameKey::parse("gb:7e57").unwrap(),
    };
    s.set("consoles.gbablend", &gba, Value::Text("on".into()))
        .unwrap();
    s.set("consoles.gbablend", &game, Value::Text("auto".into()))
        .unwrap();
    s.set("consoles.solar", &game, Value::Int(100)).unwrap();
    s.set("cores.mgbaopp", &gba, Value::Bool(true)).unwrap();
    let out = gb_options(s, ConsoleId::Gba);
    for pair in pairs(&[
        ("mgba_interframe_blending", "mix_smart"),
        ("mgba_solar_sensor_level", "10"),
        ("mgba_allow_opposing_directions", "yes"),
    ]) {
        assert!(out.contains(&pair), "{pair:?} missing from {out:?}");
    }
}

#[test]
fn percent_rounds_to_the_core_levels() {
    use super::core_values::mapped;
    let level = |p: i64| {
        mapped(CoreId::Mgba, ConsoleId::Gba, |k| {
            (k == "consoles.solar").then_some(Value::Int(p))
        })
        .into_iter()
        .find(|o| o.key == "mgba_solar_sensor_level")
        .map(|o| o.value)
    };
    assert_eq!(level(0).as_deref(), Some("0"));
    assert_eq!(level(5).as_deref(), Some("1")); // 0.5 rounds up
    assert_eq!(level(50).as_deref(), Some("5"));
    assert_eq!(level(100).as_deref(), Some("10"));
    assert_eq!(level(250).as_deref(), Some("10"), "out of range is clamped");
}

#[test]
fn azahar_takes_the_3ds_settings_as_its_options_when_the_game_opens() {
    use super::core_values::{mapped, Apply};
    let out = mapped(CoreId::Azahar, ConsoleId::N3ds, |k| match k {
        "consoles.n3dsmodel" => Some(Value::Text("o3ds".into())),
        "consoles.n3dsreg" => Some(Value::Text("eur".into())),
        "video.res3d" => Some(Value::Text("3x".into())),
        "video.texf" => Some(Value::Text("anime4k".into())),
        "perf.cpuclock" => Some(Value::Int(150)),
        "cores.azaudio" => Some(Value::Text("lle".into())),
        "audio.mic" => Some(Value::Text("blow".into())),
        _ => None,
    });
    let pairs: Vec<(&str, &str)> = out.iter().map(|o| (o.key, o.value.as_str())).collect();
    assert_eq!(
        pairs,
        [
            ("citra_is_new_3ds", "Old 3DS"),
            ("citra_region_value", "Europe"),
            ("citra_resolution_factor", "3"),
            ("citra_texture_filter", "Anime4K Ultrafast"),
            ("citra_cpu_clock_percentage", "150"),
            ("citra_input_type", "static_noise"),
            ("citra_audio_emulation", "lle"),
        ]
    );
    assert!(out.iter().all(|o| o.apply == Apply::Restart));
    for mic in ["real", "silence"] {
        let out = mapped(CoreId::Azahar, ConsoleId::N3ds, |k| {
            (k == "audio.mic").then(|| Value::Text(mic.into()))
        });
        let pairs: Vec<_> = out.iter().map(|o| (o.key, o.value.as_str())).collect();
        assert_eq!(pairs, [("citra_input_type", "none")], "{mic}");
    }
    // The 3DS rules reach no other console, and the other cores never see them.
    assert!(mapped(CoreId::Azahar, ConsoleId::Nds, |_| Some(Value::Text(
        "3x".into()
    )))
    .is_empty());
    for (core, console) in [
        (CoreId::Mgba, ConsoleId::Gba),
        (CoreId::MelonDsDs, ConsoleId::Nds),
    ] {
        let out = mapped(core, console, |k| match k {
            "video.res3d" => Some(Value::Text("3x".into())),
            "perf.cpuclock" => Some(Value::Int(150)),
            _ => None,
        });
        assert!(out.is_empty(), "{core}: {out:?}");
    }
}

#[test]
fn the_game_clock_reaches_melonds_ds_as_its_time_mode_offsets_and_date() {
    use super::core_values::{mapped, Apply};
    let options = |rtc: &str| {
        let out = mapped(CoreId::MelonDsDs, ConsoleId::Nds, |k| match k {
            "saves.rtc" => Some(Value::Text(rtc.into())),
            "saves.rtcdays" => Some(Value::Int(-3)),
            "saves.rtchours" => Some(Value::Int(23)),
            "saves.rtcminutes" => Some(Value::Int(-59)),
            "saves.rtcdate" => Some(Value::Text("2024-02-29T07:05".into())),
            _ => None,
        });
        assert!(out.iter().all(|o| o.apply == Apply::Restart), "{out:?}");
        out.into_iter()
            .filter(|o| o.key.starts_with("melonds_start_time"))
            .map(|o| (o.key, o.value))
            .collect::<Vec<_>>()
    };
    let mode = |rtc: &str| {
        options(rtc)
            .into_iter()
            .find(|(k, _)| *k == "melonds_start_time_mode")
            .map(|(_, v)| v)
    };
    assert_eq!(mode("real").as_deref(), Some("real"));
    assert_eq!(mode("offset").as_deref(), Some("relative"));
    assert_eq!(mode("fixed").as_deref(), Some("absolute"));
    let all = options("fixed");
    let has = |key: &str, value: &str| all.iter().any(|(k, v)| *k == key && v == value);
    assert!(
        has("melonds_start_time_relative_day_offset", "-3"),
        "{all:?}"
    );
    assert!(has("melonds_start_time_relative_hour_offset", "23"));
    assert!(has("melonds_start_time_relative_minute_offset", "-59"));
    assert!(has("melonds_start_time_absolute_year", "2024"));
    assert!(has("melonds_start_time_absolute_month", "2"));
    assert!(has("melonds_start_time_absolute_day", "29"));
    assert!(has("melonds_start_time_absolute_hour", "7"));
    assert!(has("melonds_start_time_absolute_minute", "5"));
    assert!(has("melonds_start_time_absolute_second", "0"));
    // A text that is not a date asks for no absolute field: the core's own stays.
    let out = mapped(CoreId::MelonDsDs, ConsoleId::Nds, |k| {
        (k == "saves.rtcdate").then(|| Value::Text("2024-02-30T07:05".into()))
    });
    assert!(out.is_empty(), "{out:?}");
    // mGBA and Azahar have no clock: nothing reaches them, and the rows say why there.
    for (core, console) in [
        (CoreId::Mgba, ConsoleId::Gb),
        (CoreId::Mgba, ConsoleId::Gbc),
        (CoreId::Mgba, ConsoleId::Gba),
        (CoreId::Azahar, ConsoleId::N3ds),
    ] {
        let out = mapped(core, console, |k| {
            (k == "saves.rtc").then(|| Value::Text("fixed".into()))
        });
        assert!(out.is_empty(), "{core}: {out:?}");
    }
    for key in [
        "saves.rtc",
        "saves.rtcdays",
        "saves.rtchours",
        "saves.rtcminutes",
        "saves.rtcdate",
    ] {
        assert_eq!(
            crate::core_profile::unsupported_consoles(key),
            [
                ConsoleId::Gb,
                ConsoleId::Gbc,
                ConsoleId::Gba,
                ConsoleId::N3ds
            ],
            "{key}"
        );
    }
}

#[test]
fn a_day_offset_rounds_to_the_nearest_the_core_declares() {
    use super::core_values::{mapped, nearest};
    let day = |d: i64| {
        mapped(CoreId::MelonDsDs, ConsoleId::Nds, |k| {
            (k == "saves.rtcdays").then_some(Value::Int(d))
        })
        .into_iter()
        .find(|o| o.key == "melonds_start_time_relative_day_offset")
        .map(|o| o.value)
    };
    for d in -14..=14 {
        assert_eq!(
            day(d),
            Some(d.to_string()),
            "every day up to two weeks is the core's"
        );
    }
    assert_eq!(day(20).as_deref(), Some("14"));
    assert_eq!(day(23).as_deref(), Some("30"));
    assert_eq!(day(22).as_deref(), Some("14"), "a tie goes towards zero");
    assert_eq!(day(-22).as_deref(), Some("-14"));
    assert_eq!(day(45).as_deref(), Some("30"));
    assert_eq!(day(300).as_deref(), Some("364"));
    assert_eq!(day(-364).as_deref(), Some("-364"));
    assert_eq!(nearest(&[], 3), None);
}

#[test]
fn a_date_and_time_is_a_real_minute_within_the_entry_years() {
    use super::schema::DateTime;
    let e = entry("saves.rtcdate").expect("saves.rtcdate");
    let ok = |t: &str| e.accepts_value(&Value::Text(t.into()));
    assert!(ok("2004-01-01T00:00"));
    assert!(ok("2099-12-31T23:59"));
    assert!(ok("2024-02-29T12:30"), "leap year");
    assert!(ok("2000-02-29T12:30"), "2000 is a leap year");
    for bad in [
        "1999-12-31T23:59",
        "2100-01-01T00:00",
        "2023-02-29T12:30",
        "2024-04-31T00:00",
        "2024-13-01T00:00",
        "2024-00-01T00:00",
        "2024-01-00T00:00",
        "2024-01-01T24:00",
        "2024-01-01T23:60",
        "2024-01-01 10:00",
        "2024-1-01T10:00",
        "2024-01-01T10:00:00",
        "+024-01-01T10:00",
        "",
    ] {
        assert!(!ok(bad), "{bad}");
    }
    assert!(!e.accepts_value(&Value::Int(2024)));
    assert_eq!(
        DateTime::parse("2100-02-29T00:00"),
        None,
        "1900 / 2100 are not leap years"
    );
    assert_eq!(
        DateTime::parse("2024-02-29T07:05"),
        Some(DateTime {
            year: 2024,
            month: 2,
            day: 29,
            hour: 7,
            minute: 5
        })
    );
    // The default is valid, and the offset sliders stay within the core's ranges.
    assert!(ok("2004-01-01T00:00"));
    let range = |key: &str| match entry(key).map(|e| e.kind) {
        Some(Kind::Slider { min, max, .. }) => (min, max),
        other => panic!("{key}: {other:?}"),
    };
    assert_eq!(range("saves.rtcdays"), (-364, 364));
    assert_eq!(range("saves.rtchours"), (-23, 23));
    assert_eq!(range("saves.rtcminutes"), (-59, 59));
    // Only the days the core takes are offered; one saved between them is still read.
    let days = entry("saves.rtcdays").unwrap();
    assert!(matches!(
        days.kind,
        Kind::Slider { values, .. } if values == super::core_values::DAY_OFFSETS
    ));
    assert!(days.accepts_value(&Value::Int(45)));
}

#[test]
fn a_value_of_the_wrong_kind_or_an_unknown_choice_asks_for_nothing() {
    use super::core_values::mapped;
    let out = mapped(CoreId::Mgba, ConsoleId::Gba, |k| match k {
        "consoles.gbacc" => Some(Value::Text("sepia".into())),
        "cores.mgbalp" => Some(Value::Int(1)),
        _ => None,
    });
    assert!(out.is_empty(), "{out:?}");
    assert!(
        mapped(CoreId::Azahar, ConsoleId::N3ds, |_| Some(Value::List(
            Vec::new()
        )))
        .is_empty()
    );
}

#[test]
fn jit_and_the_shader_cache_reach_the_cores_that_have_them() {
    use super::core_values::core_options;
    let off = |k: &str| matches!(k, "perf.jit" | "perf.shcache").then_some(Value::Bool(false));
    let has = |options: &[(String, String)], key: &str, value: &str| {
        options.iter().any(|(k, v)| k == key && v == value)
    };
    let nds = core_options(CoreId::MelonDsDs, ConsoleId::Nds, off);
    assert!(has(&nds, "melonds_jit_enable", "disabled"), "{nds:?}");
    let n3ds = core_options(CoreId::Azahar, ConsoleId::N3ds, off);
    assert!(has(&n3ds, "citra_use_cpu_jit", "disabled"), "{n3ds:?}");
    assert!(
        has(&n3ds, "citra_use_disk_shader_cache", "disabled"),
        "{n3ds:?}"
    );
    // mGBA has neither: the rows are disabled on its consoles with the reason.
    assert!(core_options(CoreId::Mgba, ConsoleId::Gba, off).is_empty());
    for key in ["perf.jit", "perf.shcache"] {
        assert!(crate::core_profile::unsupported_consoles(key).contains(&ConsoleId::Gba));
    }
    assert!(!crate::core_profile::unsupported_consoles("perf.jit").contains(&ConsoleId::Nds));
}

#[test]
fn every_core_table_matches_the_catalogue() {
    use super::core_values::{Map, TABLES};
    let mut seen = HashSet::new();
    for table in TABLES {
        for rule in table.rules {
            assert!(
                seen.insert((table.core, rule.setting)),
                "{} maps {} twice",
                table.core,
                rule.setting
            );
            assert!(
                !rule.consoles.is_empty(),
                "{} reaches no console",
                rule.setting
            );
            let e = entry(rule.setting)
                .unwrap_or_else(|| panic!("{} is not in the catalogue", rule.setting));
            match (rule.map, &e.kind) {
                (Map::Toggle { .. }, Kind::Toggle) => {}
                (Map::Number { .. }, Kind::Slider { .. }) => {}
                (Map::DateTime(_), Kind::DateTime { .. }) => {}
                (Map::Nearest { values, .. }, Kind::Slider { min, max, .. }) => {
                    // Ascending, and covering the slider's ends.
                    assert!(values.windows(2).all(|w| w[0] < w[1]), "{}", rule.setting);
                    assert_eq!(values.first(), Some(min), "{}", rule.setting);
                    assert_eq!(values.last(), Some(max), "{}", rule.setting);
                }
                (Map::Percent { .. }, Kind::Slider { min, max, .. }) => {
                    assert_eq!(
                        (*min, *max),
                        (0, 100),
                        "{} is not a percentage",
                        rule.setting
                    );
                }
                (Map::Choice(choices), Kind::Choice { options, .. }) => {
                    // Every option id of the catalogue has its core values, and nothing else.
                    let ids: HashSet<&str> = choices.iter().map(|(id, _)| *id).collect();
                    let catalogue: HashSet<&str> = options.iter().copied().collect();
                    assert_eq!(ids, catalogue, "{} choices", rule.setting);
                    // Each choice sets the same options, so a change leaves nothing behind.
                    fn keys<'a>(o: &[(&'a str, &str)]) -> Vec<&'a str> {
                        o.iter().map(|(k, _)| *k).collect()
                    }
                    for (id, o) in choices {
                        assert_eq!(keys(o), keys(choices[0].1), "{}={id}", rule.setting);
                    }
                }
                (map, kind) => panic!("{}: {map:?} cannot read {kind:?}", rule.setting),
            }
        }
    }
}

#[test]
fn every_console_and_core_entry_with_an_mgba_option_is_mapped() {
    // The `consoles.*` and `cores.*` entries of the consoles mGBA runs that have a real mGBA
    // option. `cores.mgbaall` is a link (the full option list), not a value.
    use super::core_values::{is_core_setting, table};
    let mapped: HashSet<&str> = table(CoreId::Mgba)
        .map(|t| t.rules.iter().map(|r| r.setting).collect())
        .unwrap_or_default();
    for key in [
        "consoles.gbmodel",
        "consoles.gbpal",
        "consoles.sgb",
        "consoles.gbacc",
        "consoles.gbablend",
        "consoles.solar",
        "cores.mgbabios",
        "cores.mgbaskip",
        "cores.mgbalp",
        "cores.mgbaopp",
    ] {
        assert!(mapped.contains(key), "{key} is not mapped");
        assert!(is_core_setting(key));
    }
    assert!(!is_core_setting("audio.vol"));
}

mod core_updates {
    use super::super::core_values::{plan_update, Apply, MappedOption, Update};

    fn opt(setting: &'static str, key: &'static str, value: &str, apply: Apply) -> MappedOption {
        MappedOption {
            setting,
            key,
            value: value.to_owned(),
            apply,
        }
    }

    fn live(value: &str) -> MappedOption {
        opt(
            "consoles.gbacc",
            "mgba_color_correction",
            value,
            Apply::Live,
        )
    }

    fn restart(value: &str) -> MappedOption {
        opt("consoles.gbmodel", "mgba_gb_model", value, Apply::Restart)
    }

    #[test]
    fn nothing_changed_nothing_to_do() {
        let started = [live("Auto"), restart("Autodetect")];
        assert_eq!(plan_update(&started, &started, &started), Update::default());
    }

    #[test]
    fn a_live_change_is_pushed_once() {
        let started = [live("Auto")];
        let now = [live("GBA")];
        let update = plan_update(&started, &started, &now);
        assert_eq!(
            update.push,
            vec![("mgba_color_correction".to_owned(), "GBA".to_owned())]
        );
        assert!(update.restart.is_empty());
        // The same values again: already pushed.
        assert_eq!(plan_update(&started, &now, &now), Update::default());
        // Back to the start: pushed again.
        assert_eq!(plan_update(&started, &now, &started).push.len(), 1);
    }

    #[test]
    fn a_restart_change_is_reported_until_it_goes_back() {
        let started = [restart("Autodetect"), live("Auto")];
        let now = [restart("Game Boy"), live("Auto")];
        let update = plan_update(&started, &started, &now);
        assert!(update.push.is_empty(), "a restart option is not pushed");
        assert_eq!(update.restart, vec!["consoles.gbmodel"]);
        // Still pending at the next unrelated change.
        let later = [restart("Game Boy"), live("GBA")];
        assert_eq!(
            plan_update(&started, &now, &later).restart,
            vec!["consoles.gbmodel"]
        );
        // Back to the value the game was opened with: nothing waits any more.
        assert!(plan_update(&started, &later, &started).restart.is_empty());
    }

    #[test]
    fn options_that_disappear_go_back_or_wait() {
        let started = [live("Auto"), restart("Autodetect")];
        let previous = [live("GBA"), restart("Autodetect")];
        let update = plan_update(&started, &previous, &[]);
        assert_eq!(
            update.push,
            vec![("mgba_color_correction".to_owned(), "Auto".to_owned())]
        );
        assert_eq!(update.restart, vec!["consoles.gbmodel"]);
    }

    #[test]
    fn a_choice_with_two_options_is_reported_once() {
        let started = [
            opt(
                "consoles.gbpal",
                "mgba_gb_colors",
                "DMG Green",
                Apply::Restart,
            ),
            opt(
                "consoles.gbpal",
                "mgba_gb_colors_preset",
                "0",
                Apply::Restart,
            ),
        ];
        let now = [
            opt(
                "consoles.gbpal",
                "mgba_gb_colors",
                "Grayscale",
                Apply::Restart,
            ),
            opt(
                "consoles.gbpal",
                "mgba_gb_colors_preset",
                "1",
                Apply::Restart,
            ),
        ];
        assert_eq!(
            plan_update(&started, &started, &now).restart,
            vec!["consoles.gbpal"]
        );
    }
}

#[test]
fn a_choice_with_options_at_run_time_takes_any_non_empty_id() {
    // `audio.out` lists only «system»; the device adds its outputs (Trello #73).
    let out = entry("audio.out").unwrap();
    assert!(matches!(
        out.kind,
        Kind::Choice {
            more_at_runtime: true,
            ..
        }
    ));
    assert!(out.accepts_value(&Value::Text("system".into())));
    assert!(out.accepts_value(&Value::Text("Speakers (Realtek)".into())));
    assert!(!out.accepts_value(&Value::Text(String::new())));
    assert!(!out.accepts_value(&Value::Text("  ".into())));
    assert!(!out.accepts_value(&Value::Int(1)));

    let dir = TestDir::new("more-at-runtime");
    let mut s = settings(&dir);
    let device = Value::Text("Speakers (Realtek)".into());
    s.set("audio.out", &Scope::Global, device.clone()).unwrap();
    assert_eq!(
        value_of(&mut s, "audio.out", &Scope::Global),
        (Some(device), Level::Global)
    );

    // A fixed choice still refuses anything else.
    let fixed = entry("video.scale").unwrap();
    assert!(matches!(
        fixed.kind,
        Kind::Choice {
            more_at_runtime: false,
            ..
        }
    ));
    assert!(!fixed.accepts_value(&Value::Text("Speakers (Realtek)".into())));
}

/// The game's vibration reaches the controller on the desktop (SDL3) and on Android (the pad's own
/// vibrators, #262), so the row is on every device.
#[test]
fn the_vibration_row_is_wired_for_every_device() {
    let e = entry("pad.rumble").unwrap();
    assert!(e.wired);
    assert_eq!(e.platform, Platform::All);
    assert!(e.platform.includes(Device::Desktop));
    assert!(e.platform.includes(Device::Phone));
}

/// `pad.pointer`'s right stick is the DS's: the 3DS reads it as the C-stick, so its option is
/// listed for that console to show disabled with the reason, and no other row has such an option.
#[test]
fn the_right_stick_pointer_is_unavailable_on_the_3ds_only() {
    assert!(entry("pad.pointer").unwrap().wired);
    let listed = super::schema::unavailable_options("pad.pointer");
    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0].option, "right_stick");
    assert_eq!(listed[0].consoles, [ConsoleId::N3ds]);
    for e in ENTRIES
        .iter()
        .filter(|e| !["pad.pointer", "audio.mic", "pad.gyro"].contains(&e.key))
    {
        assert!(
            super::schema::unavailable_options(e.key).is_empty(),
            "{}",
            e.key
        );
    }
    let has = |device: Device, key: &str, option: &str| {
        super::schema::schema(device)
            .entries
            .iter()
            .find(|e| e.key == key)
            .and_then(|e| e.unavailable_options.as_ref())
            .is_some_and(|u| u.iter().any(|o| o.option == option))
    };
    assert!(has(Device::Desktop, "pad.pointer", "right_stick"));
    // The phone, the one device that offers it, shows the phone's gyroscope disabled (#473).
    assert!(has(Device::Phone, "pad.gyro", "phone"));
}

/// `pad.gyro`'s `phone` is offered on the phone but nothing reads its sensors yet (#274): every
/// console lists it, so the row shows it disabled with the reason.
#[test]
fn the_phone_gyroscope_is_unavailable_everywhere_until_its_sensors_are_read() {
    let listed = super::schema::unavailable_options("pad.gyro");
    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0].option, "phone");
    assert_eq!(listed[0].consoles, ConsoleId::ALL);
}

/// The FPS counter's start state (#295): the interface reads `video.fps` when a game opens.
#[test]
fn the_fps_counter_row_is_wired_and_off_by_default() {
    let e = entry("video.fps").unwrap();
    assert!(e.wired);
    let dir = TestDir::new("fps-counter-default");
    let mut s = settings(&dir);
    assert_eq!(
        value_of(&mut s, "video.fps", &game_scope()),
        (Some(Value::Bool(false)), Level::Default)
    );
}

#[test]
fn the_entries_not_wired_yet_are_these() {
    // A setting the user can change is read by the code or shown disabled with the reason
    // (X05, engineering rule 5). Wiring one (or adding one nothing reads) changes this list on
    // purpose; `.not_wired()` in catalog.rs is the switch.
    let unwired: Vec<&str> = ENTRIES
        .iter()
        .filter(|e| e.has_value() && !e.wired)
        .map(|e| e.key)
        .collect();
    assert_eq!(
        unwired,
        [
            "screens.stereo",
            "library.covers",
            "bios.b3ds",
            "online.wfc",
        ]
    );
    // Actions and preset cards are carried out by the interface: these are.
    let carried_out: Vec<&str> = ENTRIES
        .iter()
        .filter(|e| !e.has_value() && e.wired)
        .map(|e| e.key)
        .collect();
    assert_eq!(
        carried_out,
        [
            "cloud.acct",
            "cloud.space",
            "cloud.sgames",
            "saves.import",
            "saves.savedir",
            "saves.space",
            "pad.dev1",
            "pad.dev2",
            "presets.preset",
            "library.hidden",
            "about.ver",
            "about.upd",
            "about.news",
            "about.emgba",
            "about.emds",
            "about.emaz",
            "about.lic",
            "about.log"
        ]
    );
}

#[test]
fn every_wired_setting_has_a_reader() {
    // A wired entry is read by Rust (a typed key of keys.rs), by a core (a rule of core_values)
    // or by the interface (its list in app/src/lib/settingReaders.ts, held by its own Vitest).
    // Blind spots: a keys.rs constant nothing uses, a list entry whose file only names the key,
    // and whether the reader honours every level and applies when the row says: review.
    let quoted = |text: &'static str, open: &'static str, close: char| -> Vec<&'static str> {
        text.split(open)
            .skip(1)
            .filter_map(|s| s.split(close).next())
            .collect()
    };
    let rust = quoted(include_str!("keys.rs"), "::new(\"", '"');
    let ui_file = include_str!("../../../../app/src/lib/settingReaders.ts");
    let ui_list = ui_file
        .split("INTERFACE_READS = [")
        .nth(1)
        .and_then(|s| s.split(']').next())
        .expect("settingReaders.ts holds INTERFACE_READS = [ ... ]");
    let ui: Vec<&str> = ui_list.split('\'').skip(1).step_by(2).collect();
    let cores: HashSet<&str> = super::core_values::TABLES
        .iter()
        .flat_map(|t| t.rules.iter().map(|r| r.setting))
        .collect();
    let wired: Vec<&str> = ENTRIES
        .iter()
        .filter(|e| e.has_value() && e.wired)
        .map(|e| e.key)
        .collect();
    let rust_reads = |k: &str| rust.contains(&k) || cores.contains(k);
    let unread: Vec<&str> = wired
        .iter()
        .copied()
        .filter(|k| !rust_reads(k) && !ui.contains(k))
        .collect();
    assert!(
        unread.is_empty(),
        "wired entries with no reader: {unread:?}"
    );
    // The interface's list names wired entries no Rust code reads.
    for k in &ui {
        assert!(
            wired.contains(k) && !rust_reads(k),
            "{k} in settingReaders.ts"
        );
    }
}

#[test]
fn set_many_writes_every_value_or_none() {
    let dir = TestDir::new("set-many");
    let mut s = settings(&dir);
    let tedit = Value::List(vec!["portrait/menu:0.5,0.5,100,100,tap".to_owned()]);
    let screens = Value::List(vec!["portrait/main:0,0,1,0.5".to_owned()]);
    let bad = Value::List(vec!["portrait/main:0,0,2,0.5".to_owned()]);
    let before = value_of(&mut s, "touch.tedit", &console_scope()).0;
    let screens_before = value_of(&mut s, "touch.tscreens", &console_scope()).0;
    assert!(s
        .set_many(
            &console_scope(),
            &[("touch.tedit", tedit.clone()), ("touch.tscreens", bad)]
        )
        .is_err());
    assert_eq!(value_of(&mut s, "touch.tedit", &console_scope()).0, before);
    assert_eq!(
        value_of(&mut s, "touch.tscreens", &console_scope()).0,
        screens_before
    );
    s.set_many(
        &console_scope(),
        &[
            ("touch.tedit", tedit.clone()),
            ("touch.tscreens", screens.clone()),
            ("touch.tport", Value::Text("custom".into())),
        ],
    )
    .unwrap();
    assert_eq!(
        value_of(&mut s, "touch.tedit", &console_scope()).0,
        Some(tedit)
    );
    assert_eq!(
        value_of(&mut s, "touch.tscreens", &console_scope()).0,
        Some(screens.clone())
    );
    // A valid placement with a refused value beside it is not written either.
    let moved = Value::List(vec!["portrait/main:0,0.5,1,0.5".to_owned()]);
    assert!(s
        .set_many(
            &console_scope(),
            &[
                ("touch.tscreens", moved),
                ("touch.tport", Value::Text("nonsense".into())),
            ]
        )
        .is_err());
    assert_eq!(
        value_of(&mut s, "touch.tscreens", &console_scope()).0,
        Some(screens)
    );
    assert!(s
        .set_many(
            &Scope::Global,
            &[
                ("touch.tport", Value::Text("custom".into())),
                ("touch.tedit", Value::List(vec![]))
            ]
        )
        .is_err());
}

#[test]
fn the_screens_rows_are_about_the_two_screen_consoles_only() {
    // #176: a page's console level offers only the consoles of its entries.
    let two: Vec<ConsoleId> = ConsoleId::ALL
        .into_iter()
        .filter(|c| crate::screens::console_screens(*c).len() == 2)
        .collect();
    assert_eq!(super::catalog::TWO_SCREENS, two.as_slice());
    // The blocks «Disposizione degli schermi» and «Schermi di DS e 3DS» of «Schermi e immagine» (its
    // other blocks are every console's).
    let block: Vec<&str> = SECTIONS
        .iter()
        .filter(|s| s.page == "screens" && (s.id == "layout" || s.id == "screens"))
        .flat_map(|s| s.keys.iter().copied())
        .collect();
    assert!(!block.is_empty());
    for e in block.iter().filter_map(|k| entry(k)) {
        let consoles = e.applies_to();
        assert!(
            !consoles.is_empty() && consoles.iter().all(|c| two.contains(c)),
            "{}: {consoles:?}",
            e.key
        );
    }
    // Unrestricted entries are about every console, in the interface's order.
    let vol = entry("audio.vol").expect("the volume");
    assert_eq!(vol.applies_to(), ConsoleId::ALL.to_vec());
    let dto = super::schema::schema(Device::Desktop);
    let custom = dto.entries.iter().find(|e| e.key == "screens.custom");
    assert_eq!(custom.map(|e| e.consoles.clone()), Some(two));
}

#[test]
fn the_key_table_is_shown_by_default_and_its_placement_stays_on_this_device() {
    // G12: shown when a game starts unless turned off; where it was left (`pad.ktplace`) is per
    // device, only valid as a placement, and never reaches the synced files.
    let shown = entry("pad.keytable").unwrap();
    assert!(!shown.per_device && shown.default_value() == Some(Value::Bool(true)));
    let place = entry("pad.ktplace").unwrap();
    assert!(place.per_device && matches!(place.kind, Kind::KeyTable));
    assert_eq!(place.default_value(), Some(Value::Text(String::new())));

    let dir = TestDir::new("key-table-placement");
    let mut s = settings(&dir);
    let left = Value::Text(r#"{"x":0.35,"y":0.04,"w":0.3,"h":0.4,"collapsed":true}"#.to_owned());
    s.set("pad.ktplace", &Scope::Global, left.clone()).unwrap();
    let outside = r#"{"x":2,"y":0,"w":0.3,"h":0.4,"collapsed":false}"#;
    assert!(s
        .set(
            "pad.ktplace",
            &Scope::Global,
            Value::Text(outside.to_owned())
        )
        .is_err());
    assert!(s
        .set("pad.ktplace", &Scope::Global, Value::Bool(true))
        .is_err());
    s.set(PORTABLE, &Scope::Global, option(PORTABLE, 1))
        .unwrap();
    assert!(!synced_text(&dir).contains("pad.ktplace"));
    let mut fresh = settings(&dir);
    assert_eq!(
        value_of(&mut fresh, "pad.ktplace", &Scope::Global),
        (Some(left), Level::Global)
    );
}

#[test]
fn the_toolbar_hovers_at_the_top_unlocked_and_its_three_values_stay_on_this_device() {
    // #245: shown when the pointer comes near, at the top, free to move; computer only (out
    // of the phone's schema), per device, at the Global level, and none of them reaches the synced files.
    for (key, default) in [
        ("pad.toolbar", Value::Text("hover".to_owned())),
        ("pad.tbedge", Value::Text("top".to_owned())),
        ("pad.tblock", Value::Bool(false)),
    ] {
        let e = entry(key).unwrap();
        assert!(
            e.per_device && e.platform == Platform::Keyboard && e.levels.global,
            "{key}"
        );
        assert_eq!(e.default_value(), Some(default), "{key}");
    }
    let dir = TestDir::new("toolbar-settings");
    let mut s = settings(&dir);
    s.set("pad.toolbar", &Scope::Global, option("pad.toolbar", 0))
        .unwrap();
    s.set("pad.tbedge", &Scope::Global, option("pad.tbedge", 2))
        .unwrap();
    s.set("pad.tblock", &Scope::Global, Value::Bool(true))
        .unwrap();
    let pinned = Value::List(vec!["pause".to_owned(), "rewind".to_owned()]);
    s.set("pad.tbtools", &Scope::Global, pinned.clone())
        .unwrap();
    assert!(s
        .set(
            "pad.tbtools",
            &Scope::Global,
            Value::List(vec!["teleport".to_owned()])
        )
        .is_err());
    assert!(s
        .set(
            "pad.tbedge",
            &Scope::Global,
            Value::Text("middle".to_owned())
        )
        .is_err());
    s.set(PORTABLE, &Scope::Global, option(PORTABLE, 1))
        .unwrap();
    let synced = synced_text(&dir);
    assert!(!synced.contains("pad.toolbar") && !synced.contains("pad.tbedge"));
    assert!(!synced.contains("pad.tblock") && !synced.contains("pad.tbtools"));
    let mut fresh = settings(&dir);
    assert_eq!(
        value_of(&mut fresh, "pad.tblock", &Scope::Global),
        (Some(Value::Bool(true)), Level::Global)
    );
    assert_eq!(
        value_of(&mut fresh, "pad.tbtools", &Scope::Global),
        (Some(pinned), Level::Global)
    );
    // The default pins the two panels and the basic tools (saves and speed included).
    let tools = entry("pad.tbtools").unwrap().default_value();
    assert!(matches!(&tools, Some(Value::List(l)) if l.len() == 12 && l[0] == "keytable"));
}

#[test]
fn the_input_display_is_off_by_default_and_both_its_values_stay_on_this_device() {
    // #242: the switch is off until turned on; its place (`pad.idplace`) is the key table's
    // placement type, per device, and neither reaches the synced files.
    let shown = entry("pad.inputdisp").unwrap();
    assert!(shown.per_device && shown.default_value() == Some(Value::Bool(false)));
    assert!(shown.platform == Platform::Keyboard && shown.levels.global);
    let place = entry("pad.idplace").unwrap();
    assert!(place.per_device && matches!(place.kind, Kind::KeyTable));
    assert_eq!(place.default_value(), Some(Value::Text(String::new())));

    let dir = TestDir::new("input-display-settings");
    let mut s = settings(&dir);
    let left = Value::Text(r#"{"x":0.7,"y":0.6,"w":0.25,"h":0.3,"collapsed":false}"#.to_owned());
    s.set("pad.idplace", &Scope::Global, left.clone()).unwrap();
    s.set("pad.inputdisp", &Scope::Global, Value::Bool(true))
        .unwrap();
    let outside = r#"{"x":0.7,"y":2,"w":0.25,"h":0.3,"collapsed":false}"#;
    assert!(s
        .set(
            "pad.idplace",
            &Scope::Global,
            Value::Text(outside.to_owned())
        )
        .is_err());
    s.set(PORTABLE, &Scope::Global, option(PORTABLE, 1))
        .unwrap();
    let synced = synced_text(&dir);
    assert!(!synced.contains("pad.idplace") && !synced.contains("pad.inputdisp"));
    let mut fresh = settings(&dir);
    assert_eq!(
        value_of(&mut fresh, "pad.idplace", &Scope::Global),
        (Some(left), Level::Global)
    );
    assert_eq!(
        value_of(&mut fresh, "pad.inputdisp", &Scope::Global),
        (Some(Value::Bool(true)), Level::Global)
    );
}

#[test]
fn a_file_changed_behind_the_store_tells_which_settings_changed_once() {
    let dir = TestDir::new("outside-changes");
    dir.write("synced/global.json", r#"{ "video.fps": true }"#);
    let mut s = settings(&dir);
    assert_eq!(
        value_of(&mut s, "video.fps", &Scope::Global),
        (Some(Value::Bool(true)), Level::Global)
    );
    // Nothing changed yet.
    assert!(s.take_outside_changes().is_empty());
    // A Drive pull: one setting changed, an unknown key and the change records are not settings.
    dir.write(
        "synced/global.json",
        r#"{ "video.fps": false, "nope.key": 1, "$changed": { "video.fps": 5 } }"#,
    );
    // A file never read (no screen shows it) is not looked at.
    dir.write(
        &format!("synced/game/{}.json", game().file_stem()),
        r#"{ "video.filter": "sharp" }"#,
    );
    assert_eq!(
        s.take_outside_changes(),
        vec![(Level::Global, vec!["video.fps"])]
    );
    assert!(s.take_outside_changes().is_empty(), "drained");
    // The store's own writes are not outside changes.
    s.set("video.fps", &Scope::Global, Value::Bool(true))
        .unwrap();
    assert!(s.take_outside_changes().is_empty());
}

#[test]
fn changed_keys_lists_added_changed_and_removed_settings() {
    use super::store::{changed_keys, Layer};

    let layer = |v: serde_json::Value| -> Layer { serde_json::from_value(v).unwrap() };
    let old = layer(json!({ "a.x": 1, "a.y": 2, "a.z": 3, "$schema": 1 }));
    let new = layer(json!({ "a.x": 1, "a.y": 5, "a.w": 4, "$schema": 2 }));
    assert_eq!(changed_keys(&old, &new), vec!["a.y", "a.z", "a.w"]);
}
