//! The settings presets (`presets.preset`): four bundles of values written at the Global level
//! («Tutti i giochi») in one write.
//!
//! - [`Preset`]: the ids are the catalogue's options of `presets.preset`.
//! - [`bundle`]: what each preset writes, as typed keys ([`super::keys`]) with typed values, so a
//!   renamed key or a key of another kind fails the build.
//! - [`plan`]: pure, the values that would really change, each with what it is now (the
//!   interface lists them before the user confirms).
//! - [`Settings::preset_plan`] / [`Settings::preset_apply`]: the engine's side, `set_many` at the
//!   Global level (all or nothing; a per-device key goes to the device file, as any write does).
//!
//! A bundle holds only keys that the Global level accepts and that something reads. The one row
//! left out on purpose is `perf.shcache` (Console only, the 3DS' shader cache). A test holds every
//! value of every bundle valid against its entry at Global.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::keys::{self, BoolKey, TextKey};
use super::{entry, Scope, Settings, Value};
use crate::ErrorCode;

/// A bundle of settings the user applies at once. TypeScript: `Preset` (generated); the ids are
/// the options of `presets.preset`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub enum Preset {
    /// «Fedele all'originale».
    Faithful,
    /// «Prestazioni massime».
    Performance,
    /// «Qualità massima».
    Quality,
    /// «Risparmio batteria».
    Battery,
}

impl Preset {
    pub const ALL: [Preset; 4] = [
        Preset::Faithful,
        Preset::Performance,
        Preset::Quality,
        Preset::Battery,
    ];

    /// The option id of `presets.preset`.
    pub const fn id(self) -> &'static str {
        match self {
            Preset::Faithful => "faithful",
            Preset::Performance => "performance",
            Preset::Quality => "quality",
            Preset::Battery => "battery",
        }
    }
}

/// One value of a bundle.
#[derive(Clone, Copy, Debug)]
pub enum Item {
    /// A choice, by its option id.
    Choice(TextKey, &'static str),
    /// A switch.
    Switch(BoolKey, bool),
}

impl Item {
    pub fn key(self) -> &'static str {
        match self {
            Item::Choice(key, _) => key.as_str(),
            Item::Switch(key, _) => key.as_str(),
        }
    }

    pub fn value(self) -> Value {
        match self {
            Item::Choice(_, id) => Value::Text(id.to_owned()),
            Item::Switch(_, on) => Value::Bool(on),
        }
    }
}

static FAITHFUL: [Item; 7] = [
    Item::Choice(keys::VIDEO_SCALE, "integer"),
    Item::Choice(keys::VIDEO_ASPECT, "original"),
    Item::Choice(keys::VIDEO_FILTER, "none"),
    Item::Choice(keys::FX_PICK, "lcd"),
    Item::Choice(keys::PERF_FRAMESKIP, "never"),
    Item::Choice(keys::VIDEO_RES_3D, "1x"),
    Item::Choice(keys::VIDEO_TEXTURE_FILTER, "none"),
];

static PERFORMANCE: [Item; 7] = [
    Item::Choice(keys::FX_PICK, "none"),
    Item::Choice(keys::VIDEO_FILTER, "none"),
    Item::Choice(keys::PERF_FRAMESKIP, "auto"),
    Item::Switch(keys::SPEED_REWIND, false),
    Item::Choice(keys::VIDEO_RES_3D, "1x"),
    Item::Choice(keys::VIDEO_TEXTURE_FILTER, "none"),
    Item::Switch(keys::PERF_JIT, true),
];

static QUALITY: [Item; 4] = [
    Item::Choice(keys::FX_PICK, "lcd"),
    Item::Choice(keys::VIDEO_FILTER, "light"),
    Item::Choice(keys::PERF_FRAMESKIP, "never"),
    Item::Choice(keys::VIDEO_RES_3D, "3x"),
];

static BATTERY: [Item; 5] = [
    Item::Choice(keys::FX_PICK, "none"),
    Item::Switch(keys::SPEED_REWIND, false),
    Item::Switch(keys::VIDEO_VSYNC, true),
    Item::Choice(keys::VIDEO_RES_3D, "1x"),
    Item::Choice(keys::VIDEO_TEXTURE_FILTER, "none"),
];

/// What `preset` writes at the Global level, in the order the interface lists it.
pub fn bundle(preset: Preset) -> &'static [Item] {
    match preset {
        Preset::Faithful => &FAITHFUL,
        Preset::Performance => &PERFORMANCE,
        Preset::Quality => &QUALITY,
        Preset::Battery => &BATTERY,
    }
}

/// A value a preset would change. TypeScript: `PresetChange` (generated).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct PresetChange {
    #[ts(as = "crate::contract::SettingKey")]
    pub key: &'static str,
    /// What the setting is now at the Global level.
    pub from: Value,
    /// What the preset sets.
    pub to: Value,
}

/// The values of `preset` that differ from what `read` gives (the resolved Global values; a key
/// it has no value for reads as the catalogue's default). Nothing that already holds is listed.
pub fn plan(preset: Preset, read: impl Fn(&str) -> Option<Value>) -> Vec<PresetChange> {
    bundle(preset)
        .iter()
        .filter_map(|item| {
            let key = item.key();
            let to = item.value();
            let from = read(key).or_else(|| entry(key).and_then(|e| e.default_value()))?;
            (from != to).then_some(PresetChange { key, from, to })
        })
        .collect()
}

impl Settings {
    /// The changes `preset` would make to the Global level.
    pub fn preset_plan(&mut self, preset: Preset) -> Result<Vec<PresetChange>, ErrorCode> {
        let mut current = Vec::new();
        for item in bundle(preset) {
            let key = item.key();
            current.push((key, self.resolve(key, &Scope::Global)?.value));
        }
        Ok(plan(preset, |key| {
            current
                .iter()
                .find(|(k, _)| *k == key)
                .and_then(|(_, v)| v.clone())
        }))
    }

    /// Writes `preset`'s changes at the Global level in one write (all or nothing). Returns what
    /// changed; nothing to change writes nothing.
    pub fn preset_apply(
        &mut self,
        preset: Preset,
    ) -> Result<(super::Level, Vec<PresetChange>), ErrorCode> {
        let changes = self.preset_plan(preset)?;
        if changes.is_empty() {
            return Ok((super::Level::Global, changes));
        }
        let values: Vec<(&str, Value)> = changes.iter().map(|c| (c.key, c.to.clone())).collect();
        let level = self.set_many(&Scope::Global, &values)?;
        Ok((level, changes))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::settings::schema::Device;
    use crate::settings::test_dir::TestDir;
    use crate::settings::{Kind, Level};

    fn settings(dir: &TestDir, device: Device) -> Settings {
        Settings::open(dir.path("synced"), dir.path("local/device.json"), device)
    }

    fn global(s: &mut Settings, key: &str) -> Value {
        s.resolve(key, &Scope::Global).unwrap().value.unwrap()
    }

    #[test]
    fn the_presets_are_the_options_of_the_catalogue_row() {
        let Kind::Apply { options } = entry("presets.preset").unwrap().kind else {
            panic!("presets.preset is not an apply row");
        };
        let ids: Vec<&str> = Preset::ALL.iter().map(|p| p.id()).collect();
        assert_eq!(ids, options);
        for preset in Preset::ALL {
            let json = serde_json::to_value(preset).unwrap();
            assert_eq!(json, preset.id(), "the serialized id is the option id");
        }
    }

    #[test]
    fn every_bundle_value_is_valid_at_global_on_every_device_and_read_by_something() {
        for preset in Preset::ALL {
            let items = bundle(preset);
            assert!(!items.is_empty());
            let mut seen = std::collections::HashSet::new();
            for item in items {
                let key = item.key();
                assert!(seen.insert(key), "{preset:?}: {key} twice");
                let e = entry(key).unwrap_or_else(|| panic!("{key}: not in the catalogue"));
                assert!(e.wired, "{key}: nothing reads it");
                assert!(e.has_value(), "{key}: holds no value");
                assert!(
                    e.levels.accepts(Level::Global),
                    "{preset:?}: {key} is not stored at Global"
                );
                for device in [Device::Desktop, Device::Phone] {
                    assert!(
                        e.accepts_value_on(&item.value(), device),
                        "{preset:?}: {key} = {:?} is not valid on {device:?}",
                        item.value()
                    );
                }
            }
        }
    }

    #[test]
    fn the_plan_lists_only_what_really_changes() {
        // Everything at the catalogue's default.
        let nothing = |_: &str| None;
        let faithful = plan(Preset::Faithful, nothing);
        let keys: Vec<&str> = faithful.iter().map(|c| c.key).collect();
        // `video.scale`, `video.aspect` already integer / original, `perf.frameskip` auto.
        assert_eq!(keys, ["video.filter", "fx.fxpick", "perf.frameskip"]);
        assert_eq!(faithful[0].from, Value::Text("light".into()));
        assert_eq!(faithful[0].to, Value::Text("none".into()));

        // A setting that already holds the preset's value is not listed.
        let read = |key: &str| (key == "video.filter").then(|| Value::Text("none".into()));
        let again = plan(Preset::Faithful, read);
        assert!(again.iter().all(|c| c.key != "video.filter"));

        // Everything already as the preset asks: nothing to do.
        let all = |key: &str| {
            bundle(Preset::Battery)
                .iter()
                .find(|i| i.key() == key)
                .map(|i| i.value())
        };
        assert!(plan(Preset::Battery, all).is_empty());
    }

    #[test]
    fn applying_writes_every_change_in_one_go_and_only_those() {
        let dir = TestDir::new("preset-apply");
        let mut s = settings(&dir, Device::Desktop);
        let planned = s.preset_plan(Preset::Performance).unwrap();
        let keys: Vec<&str> = planned.iter().map(|c| c.key).collect();
        // fx.fxpick and perf.frameskip are at the default; the filter and rewind change.
        assert_eq!(keys, ["video.filter", "speed.rew"]);

        let (level, applied) = s.preset_apply(Preset::Performance).unwrap();
        assert_eq!(level, Level::Global);
        assert_eq!(applied, planned);
        assert_eq!(global(&mut s, "video.filter"), Value::Text("none".into()));
        assert_eq!(global(&mut s, "speed.rew"), Value::Bool(false));
        // Applied: nothing left to change, and a second apply writes nothing.
        assert!(s.preset_plan(Preset::Performance).unwrap().is_empty());
        let before = dir.read("synced/global.json");
        let (_, again) = s.preset_apply(Preset::Performance).unwrap();
        assert!(again.is_empty());
        assert_eq!(dir.read("synced/global.json"), before);
    }

    #[test]
    fn a_per_device_value_goes_to_the_device_file_with_the_rest_in_one_apply() {
        let dir = TestDir::new("preset-device");
        let mut s = settings(&dir, Device::Desktop);
        // `video.filter` and `video.scale` are not per device ... `perf.frameskip` is.
        assert!(entry("perf.frameskip").unwrap().per_device);
        assert!(!entry("video.filter").unwrap().per_device);
        s.preset_apply(Preset::Faithful).unwrap();
        assert_eq!(
            global(&mut s, "perf.frameskip"),
            Value::Text("never".into())
        );
        assert_eq!(global(&mut s, "video.filter"), Value::Text("none".into()));
        let device = dir.read("local/device.json");
        assert!(device.contains("perf.frameskip"), "{device}");
        assert!(!device.contains("video.filter"), "{device}");
        let synced = dir.read("synced/global.json");
        assert!(synced.contains("video.filter"), "{synced}");
        assert!(!synced.contains("perf.frameskip"), "{synced}");
    }

    #[test]
    fn a_phone_sees_the_scale_default_as_a_change() {
        let dir = TestDir::new("preset-phone");
        let mut s = settings(&dir, Device::Phone);
        let keys: Vec<&str> = s
            .preset_plan(Preset::Faithful)
            .unwrap()
            .iter()
            .map(|c| c.key)
            .collect();
        assert!(keys.contains(&"video.scale"), "{keys:?}");
        s.preset_apply(Preset::Faithful).unwrap();
        assert_eq!(global(&mut s, "video.scale"), Value::Text("integer".into()));
    }

    #[test]
    fn a_refused_write_leaves_every_key_as_it_was() {
        let dir = TestDir::new("preset-refused");
        let mut s = settings(&dir, Device::Desktop);
        // The device file cannot be read (a folder is in its place): the write is refused, and
        // the synced file, written first otherwise, is not written either.
        dir.write("local/device.json/inside.txt", "kept");
        assert!(matches!(
            s.preset_apply(Preset::Faithful),
            Err(ErrorCode::SettingsReadFailed { .. })
        ));
        assert!(!dir.path("synced/global.json").exists());
        assert_eq!(dir.read("local/device.json/inside.txt"), "kept");
    }
}
