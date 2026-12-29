//! The settings schema: the one description of every setting, from which the interface builds
//! its pages. The entries themselves are in `catalog.rs`.
//!
//! Every entry has a stable key `<prefix>.<key>` (e.g. `video.scale`), and its texts live in the
//! interface under `settings.<key>.name|desc` and `settings.<key>.option.<id>`. The page it is
//! shown on is its own field: usually the key's prefix, but not always (the «Avanzate» page holds
//! the `perf.*`, `cores.*` and `adv.*` keys, which never change).

use serde::{Deserialize, Serialize};
use ts_rs::TS;

pub use crate::bindings::Table as BindingTable;

/// Where a value comes from, from the weakest to the strongest.
/// TypeScript: `SettingLevel` (generated).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(rename = "SettingLevel")]
pub enum Level {
    /// The schema's default.
    Default,
    /// «Tutti i giochi».
    Global,
    /// «Giochi <console>».
    Console,
    /// «Solo questo gioco».
    Game,
    /// Changes «in prova» from the quick menu: live, never written to disk until committed.
    Session,
}

/// The levels an entry accepts (Default is always there; Session follows Console / Game).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Levels {
    pub global: bool,
    pub console: bool,
    pub game: bool,
}

impl Levels {
    pub const GLOBAL: Self = Self::new(true, false, false);
    pub const CONSOLE: Self = Self::new(false, true, false);
    pub const GAME: Self = Self::new(false, false, true);
    pub const GLOBAL_CONSOLE: Self = Self::new(true, true, false);
    pub const GLOBAL_GAME: Self = Self::new(true, false, true);
    pub const CONSOLE_GAME: Self = Self::new(false, true, true);
    pub const ALL: Self = Self::new(true, true, true);

    const fn new(global: bool, console: bool, game: bool) -> Self {
        Self {
            global,
            console,
            game,
        }
    }

    /// Whether a value may be stored at `level`. The quick menu's session is open to the
    /// entries that can be saved for a game or a console.
    pub fn accepts(self, level: Level) -> bool {
        match level {
            Level::Default => false,
            Level::Global => self.global,
            Level::Console => self.console,
            Level::Game => self.game,
            Level::Session => self.console || self.game,
        }
    }

    /// The accepted levels, weakest first (Session included when it applies).
    pub fn list(self) -> Vec<Level> {
        [Level::Global, Level::Console, Level::Game, Level::Session]
            .into_iter()
            .filter(|l| self.accepts(*l))
            .collect()
    }
}

/// Which devices an entry exists on.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(rename = "SettingPlatform")]
pub enum Platform {
    All,
    /// «solo PC».
    Desktop,
    /// «solo telefono».
    Phone,
    /// Only where there is a touch screen. For now that means the phone.
    Touch,
    /// About the keyboard: the desktop. Unlike «solo PC» it is left out of the phone's schema
    /// altogether (not shown disabled there): a keyboard row says nothing on a phone (#118).
    Keyboard,
}

/// What this device is, from `emudome_platform`. TypeScript: `SettingDevice` (generated).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(rename = "SettingDevice")]
pub enum Device {
    Desktop,
    Phone,
}

impl Platform {
    pub fn includes(self, device: Device) -> bool {
        match (self, device) {
            (Platform::All, Device::Desktop | Device::Phone)
            | (Platform::Desktop | Platform::Keyboard, Device::Desktop)
            | (Platform::Phone | Platform::Touch, Device::Phone) => true,
            (Platform::Desktop | Platform::Keyboard, Device::Phone)
            | (Platform::Phone | Platform::Touch, Device::Desktop) => false,
        }
    }

    /// Whether an entry of this platform is in `device`'s schema at all: every one is (one for
    /// another device shown disabled with the reason), except a keyboard row off the desktop.
    pub fn listed_on(self, device: Device) -> bool {
        match self {
            Platform::Keyboard => self.includes(device),
            Platform::All | Platform::Desktop | Platform::Phone | Platform::Touch => true,
        }
    }
}

/// How a single choice is shown (design kinds `seg`, `sel`, `cards`, `marks`).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum ChoiceStyle {
    /// Segments, few short options.
    Segments,
    /// A list.
    List,
    /// Cards with previews.
    Cards,
    /// Ordered options on a slider with a mark for each (the speeds, Screens r11 «Velocità di
    /// gioco»); the value stays the option's id. The quick menu draws them as segments.
    Marks,
}

/// How an entry without a value is shown (design kinds `act`, `link`, `info`, `storage`).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum ActionStyle {
    /// A button that does something.
    Button,
    /// Opens another screen.
    Link,
    /// Shows information.
    Info,
    /// Shows space used, with its own actions.
    Storage,
}

/// Unit of a slider value.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(rename = "SliderUnit")]
pub enum Unit {
    Percent,
    Px,
    Seconds,
    Copies,
    /// Days, hours and minutes of a clock offset (`saves.rtcdays`…), negative included.
    Days,
    Hours,
    Minutes,
}

/// The kind of an entry and its constraints. TypeScript: `SettingKind` (generated).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
#[ts(rename = "SettingKind")]
pub enum Kind {
    /// On / off (`sw`). Value: bool.
    Toggle,
    /// One of `options` (stable ids, snake_case English). Value: the option id.
    /// `more_at_runtime`: the device adds options after these (audio outputs, saved layouts).
    /// `option_platforms`: options that exist only on some devices (the others are everywhere);
    /// not serialized: the interface gets the result for its device as `hiddenOptions`.
    Choice {
        style: ChoiceStyle,
        options: &'static [&'static str],
        more_at_runtime: bool,
        #[serde(skip)]
        option_platforms: &'static [(&'static str, Platform)],
    },
    /// Any subset of `options` (`chips`). Value: list of option ids.
    Multi { options: &'static [&'static str] },
    /// Whole number in `min..=max`, on the `step` grid from `min`. Value: integer.
    Slider {
        min: i64,
        max: i64,
        step: i64,
        unit: Unit,
        /// The only values the interface offers, ascending from `min` to `max` (a core that
        /// takes only some, `saves.rtcdays`); empty: every step. A stored value between them
        /// stays valid and is kept as it is.
        values: &'static [i64],
    },
    /// A file path, empty for none. Value: text.
    File,
    /// A list of folder paths. Value: list.
    Folders,
    /// A colour `#rrggbb`, usually one of `swatches`. Value: text.
    Colour { swatches: &'static [&'static str] },
    /// Free text. Value: text.
    Text,
    /// No value: a button, a link to another screen, information.
    Action { style: ActionStyle },
    /// No value: cards that each apply a bundle of other settings, after a confirmation that
    /// lists the changes (`presets.preset`). Nothing is ever «selected».
    Apply { options: &'static [&'static str] },
    /// A binding list edited in the Controls section, shown as a link in the settings pages
    /// (`pad.remap`, `pad.combos`). Value: list of overrides, shapes in `crate::bindings`.
    Bindings { table: BindingTable },
    /// The user's own screen layout, edited in the screen editor (C09), shown as a link in the
    /// settings pages (`screens.custom`). Value: list, shape in `crate::screens::CustomLayout`
    /// (empty: none); read and written as a typed `CustomLayout` by the `screens_custom*` commands.
    ScreenLayout,
    /// The user's own touch controls, per orientation, edited in the touch controls editor (C06),
    /// shown as a link in the settings pages (`touch.tedit`). Value: list, shape in
    /// `crate::touch::Layouts` (empty: none); read and written as typed layouts by the `touch_*`
    /// commands.
    TouchLayout,
    /// Where the game screens go in the user's touch layouts, per orientation, edited with the
    /// controls in C06 (`touch.tscreens`; no row of its own). Value: list, shape in
    /// `crate::touch::Layouts::screen_items` (empty: none).
    TouchScreens,
    /// Where a panel over the game sits: the key table (G12, `pad.ktplace`) or the input display
    /// (`pad.idplace`); no row of its own, written by the panel itself when it is moved, resized
    /// or collapsed. Value: text, JSON of `crate::key_table::Placement` (empty: not placed yet).
    KeyTable,
    /// A local date and time to the minute, `YYYY-MM-DDTHH:MM` with the year in
    /// `min_year..=max_year` (`saves.rtcdate`). Value: text, read with [`DateTime::parse`].
    DateTime { min_year: u16, max_year: u16 },
}

/// A date and time of a [`Kind::DateTime`] entry, as its text holds it: a local time, no zone,
/// no seconds. The day is checked against its month (29 February only in a leap year).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct DateTime {
    pub year: u16,
    pub month: u8,
    pub day: u8,
    pub hour: u8,
    pub minute: u8,
}

impl DateTime {
    /// `YYYY-MM-DDTHH:MM`, every field with all its digits (the form the interface's date field
    /// writes); anything else, or a date that does not exist, is `None`.
    pub fn parse(text: &str) -> Option<Self> {
        let b = text.as_bytes();
        if b.len() != 16 || b[4] != b'-' || b[7] != b'-' || b[10] != b'T' || b[13] != b':' {
            return None;
        }
        let num = |from: usize, to: usize| -> Option<u16> {
            let digits = text.get(from..to)?;
            if digits.bytes().all(|c| c.is_ascii_digit()) {
                digits.parse().ok()
            } else {
                None
            }
        };
        let year = num(0, 4)?;
        let month = u8::try_from(num(5, 7)?).ok()?;
        let day = u8::try_from(num(8, 10)?).ok()?;
        let hour = u8::try_from(num(11, 13)?).ok()?;
        let minute = u8::try_from(num(14, 16)?).ok()?;
        let valid = (1..=12).contains(&month)
            && day >= 1
            && day <= days_in_month(year, month)
            && hour < 24
            && minute < 60;
        valid.then_some(Self {
            year,
            month,
            day,
            hour,
            minute,
        })
    }
}

/// Days of `month` (1..=12) in `year`, Gregorian.
fn days_in_month(year: u16, month: u8) -> u8 {
    match month {
        2 if (year.is_multiple_of(4) && !year.is_multiple_of(100)) || year.is_multiple_of(400) => {
            29
        }
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    }
}

/// A stored or resolved value. TypeScript: `SettingValue` (generated).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(untagged)]
#[ts(rename = "SettingValue")]
pub enum Value {
    Bool(bool),
    Int(i64),
    Text(String),
    List(Vec<String>),
}

/// A default written in the static catalogue (converted to a [`Value`] when read).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DefaultValue {
    /// Actions only.
    None,
    Bool(bool),
    Int(i64),
    Text(&'static str),
    List(&'static [&'static str]),
}

impl DefaultValue {
    pub fn to_value(self) -> Option<Value> {
        match self {
            DefaultValue::None => None,
            DefaultValue::Bool(b) => Some(Value::Bool(b)),
            DefaultValue::Int(i) => Some(Value::Int(i)),
            DefaultValue::Text(t) => Some(Value::Text(t.to_owned())),
            DefaultValue::List(l) => Some(Value::List(l.iter().map(|s| (*s).to_owned()).collect())),
        }
    }
}

/// A default that holds only on one device, or only for some consoles (owner, 2026-11-21: rewind
/// is off by default on phones and on 3DS). Read at the Default level by
/// [`Entry::default_for`]: the first rule of the entry that matches wins, and the entry's own
/// `default` holds where none does.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct DefaultRule {
    /// `None`: on every device.
    pub device: Option<Device>,
    /// Empty: for every console and at the Global level (which has no console). Otherwise only
    /// for the games of these consoles (Console, Game and Session levels).
    pub consoles: &'static [super::ConsoleId],
    pub value: DefaultValue,
}

impl DefaultRule {
    /// Whether the rule holds on `device`, for `console` (`None`: the Global level).
    pub fn holds(&self, device: Device, console: Option<super::ConsoleId>) -> bool {
        self.device.is_none_or(|d| d == device)
            && (self.consoles.is_empty() || console.is_some_and(|c| self.consoles.contains(&c)))
    }
}

/// When a row is shown: the value of another entry of the same page, resolved at the level being
/// edited, is (or with `not`, is not) one of `values` (a choice's option ids, a switch's
/// `true` / `false`). TypeScript: `SettingShowIf` (generated).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, TS)]
#[ts(rename = "SettingShowIf")]
pub struct ShowIf {
    #[ts(as = "crate::contract::SettingKey")]
    pub key: &'static str,
    pub values: &'static [&'static str],
    pub not: bool,
}

impl ShowIf {
    /// Whether the row is shown when the other entry's value is `value` (`None`: no value, which
    /// is one of no `values`).
    pub fn holds(&self, value: Option<&Value>) -> bool {
        let listed = match value {
            Some(Value::Text(id)) => self.values.contains(&id.as_str()),
            // A switch is named by its value as text.
            Some(Value::Bool(on)) => self.values.contains(&if *on { "true" } else { "false" }),
            Some(Value::Int(_) | Value::List(_)) | None => false,
        };
        listed != self.not
    }
}

/// One setting.
#[derive(Clone, Copy, Debug)]
pub struct Entry {
    /// `<prefix>.<key>`, stable: it is the key in the files and in i18n.
    pub key: &'static str,
    /// The page it is shown on (one of `catalog::PAGES`), set in the catalogue.
    pub page: &'static str,
    pub kind: Kind,
    /// The default where no rule of `default_rules` holds.
    pub default: DefaultValue,
    /// Defaults of one device or of some consoles, first match wins ([`Entry::default_for`]).
    /// Same kind as `default` (`every_default_is_valid_for_its_kind`).
    pub default_rules: &'static [DefaultRule],
    pub levels: Levels,
    /// The value belongs to this device and never goes into the synced files.
    pub per_device: bool,
    pub platform: Platform,
    /// The roadmap phase the entry ships in (1 = now); hidden by the interface until then.
    pub phase: u8,
    /// One of the options people change most often: listed in «Usate più spesso» (T01) at the
    /// Global level. Chosen in the catalogue, never in the interface.
    pub most_used: bool,
    /// Shown only when another entry has (or has not) some values; `None`: always shown.
    pub show_if: Option<ShowIf>,
    /// Works only on the native (Accelerated) video path: on Compatible the interface shows the
    /// row disabled with the reason (X05). The screen effects (`fx.*`).
    pub needs_native_video: bool,
    /// Something reads the value (or, for an action, carries it out). An entry that is not wired
    /// is shown disabled with «This arrives in a future update» (X05), so a setting the user can
    /// change never does nothing silently (engineering rule 5). The list is held by
    /// `settings::tests::the_entries_not_wired_yet_are_these`; that a wired one has a reader by
    /// `settings::tests::every_wired_setting_has_a_reader`.
    pub wired: bool,
    /// The consoles whose games the entry is about (the DS / 3DS screens: the two-screen ones);
    /// empty: every console. A page's console level offers only the consoles of its entries.
    pub consoles: &'static [super::ConsoleId],
    /// Read when a game starts, not while it runs: the row says «Vale dal prossimo avvio di un
    /// gioco.» (DS.md §3, class C).
    pub next_game: bool,
}

impl Entry {
    /// The consoles the entry is about ([`Entry::consoles`], every one when not restricted).
    pub fn applies_to(&self) -> Vec<super::ConsoleId> {
        if self.consoles.is_empty() {
            super::ConsoleId::ALL.to_vec()
        } else {
            self.consoles.to_vec()
        }
    }

    /// The page the entry is shown on.
    pub fn page(&self) -> &'static str {
        self.page
    }

    /// Whether the entry holds a value (actions and presets do not).
    pub fn has_value(&self) -> bool {
        !matches!(self.kind, Kind::Action { .. } | Kind::Apply { .. })
    }

    /// Whether option `id` of a choice is offered on `device` (options without a platform of
    /// their own are offered wherever the entry is).
    pub fn offers(&self, id: &str, device: Device) -> bool {
        match self.kind {
            Kind::Choice {
                option_platforms, ..
            } => option_platforms
                .iter()
                .find(|(option, _)| *option == id)
                .is_none_or(|(_, platform)| platform.includes(device)),
            Kind::Toggle
            | Kind::Multi { .. }
            | Kind::Slider { .. }
            | Kind::File
            | Kind::Folders
            | Kind::Colour { .. }
            | Kind::Text
            | Kind::Action { .. }
            | Kind::Apply { .. }
            | Kind::Bindings { .. }
            | Kind::ScreenLayout
            | Kind::TouchLayout
            | Kind::TouchScreens
            | Kind::KeyTable
            | Kind::DateTime { .. } => true,
        }
    }

    /// The options of a choice that `device` does not offer, in catalogue order.
    pub fn hidden_options(&self, device: Device) -> Vec<&'static str> {
        match self.kind {
            Kind::Choice { options, .. } => options
                .iter()
                .copied()
                .filter(|id| !self.offers(id, device))
                .collect(),
            Kind::Toggle
            | Kind::Multi { .. }
            | Kind::Slider { .. }
            | Kind::File
            | Kind::Folders
            | Kind::Colour { .. }
            | Kind::Text
            | Kind::Action { .. }
            | Kind::Apply { .. }
            | Kind::Bindings { .. }
            | Kind::ScreenLayout
            | Kind::TouchLayout
            | Kind::TouchScreens
            | Kind::KeyTable
            | Kind::DateTime { .. } => Vec::new(),
        }
    }

    /// Whether `value` is valid and, for a choice, offered on `device`. A stored value that
    /// another device offers (synced files) is skipped here, never rewritten.
    pub fn accepts_value_on(&self, value: &Value, device: Device) -> bool {
        self.accepts_value(value)
            && match value {
                Value::Text(id) => self.offers(id, device),
                Value::Bool(_) | Value::Int(_) | Value::List(_) => true,
            }
    }

    /// The catalogue's base default, before any [`DefaultRule`]: what a reader falls back to when
    /// it knows neither the device nor the console. The engine resolves [`Self::default_for`].
    pub fn default_value(&self) -> Option<Value> {
        self.default.to_value()
    }

    /// The default on `device` for the games of `console` (`None`: the Global level): the first
    /// [`DefaultRule`] that holds, else `default`.
    pub fn default_for(&self, device: Device, console: Option<super::ConsoleId>) -> Option<Value> {
        self.default_rules
            .iter()
            .find(|rule| rule.holds(device, console))
            .map_or(self.default, |rule| rule.value)
            .to_value()
    }

    /// Whether `value` is valid for this entry's kind and constraints.
    pub fn accepts_value(&self, value: &Value) -> bool {
        match (self.kind, value) {
            (Kind::Toggle, Value::Bool(_)) => true,
            // Options the device adds at run time (an audio output, a saved layout) are not in
            // the schema: any non-empty id is taken, the device decides whether it still exists.
            (
                Kind::Choice {
                    options,
                    more_at_runtime,
                    ..
                },
                Value::Text(id),
            ) => options.contains(&id.as_str()) || (more_at_runtime && !id.trim().is_empty()),
            (Kind::Multi { options }, Value::List(ids)) => {
                ids.iter().all(|id| options.contains(&id.as_str()))
                    && ids.iter().enumerate().all(|(i, id)| !ids[..i].contains(id))
            }
            (Kind::Slider { min, max, step, .. }, Value::Int(v)) => {
                (min..=max).contains(v) && step > 0 && (v - min) % step == 0
            }
            (Kind::File | Kind::Text, Value::Text(_)) | (Kind::Folders, Value::List(_)) => true,
            (Kind::Colour { .. }, Value::Text(c)) => is_colour(c),
            (Kind::Bindings { table }, Value::List(items)) => {
                crate::bindings::valid_list(table, items)
            }
            (Kind::ScreenLayout, Value::List(items)) => {
                crate::screens::CustomLayout::valid_items(items)
            }
            (Kind::TouchLayout, Value::List(items)) => crate::touch::Layouts::valid_items(items),
            (Kind::TouchScreens, Value::List(items)) => {
                crate::touch::Layouts::valid_screen_items(items)
            }
            (Kind::KeyTable, Value::Text(t)) => crate::key_table::Placement::valid_text(t),
            (Kind::DateTime { min_year, max_year }, Value::Text(t)) => {
                DateTime::parse(t).is_some_and(|d| (min_year..=max_year).contains(&d.year))
            }
            (
                Kind::Toggle
                | Kind::Choice { .. }
                | Kind::Multi { .. }
                | Kind::Slider { .. }
                | Kind::File
                | Kind::Folders
                | Kind::Colour { .. }
                | Kind::Text
                | Kind::Action { .. }
                | Kind::Apply { .. }
                | Kind::Bindings { .. }
                | Kind::ScreenLayout
                | Kind::TouchLayout
                | Kind::TouchScreens
                | Kind::KeyTable
                | Kind::DateTime { .. },
                Value::Bool(_) | Value::Int(_) | Value::Text(_) | Value::List(_),
            ) => false,
        }
    }
}

/// `#rrggbb`, hex digits in any case.
fn is_colour(text: &str) -> bool {
    text.strip_prefix('#')
        .is_some_and(|hex| hex.len() == 6 && hex.chars().all(|c| c.is_ascii_hexdigit()))
}

/// The entry with this key.
pub fn entry(key: &str) -> Option<&'static Entry> {
    super::catalog::ENTRIES.iter().find(|e| e.key == key)
}

/// The entries of a page, in catalogue order.
pub fn page_entries(page: &str) -> impl Iterator<Item = &'static Entry> + '_ {
    super::catalog::ENTRIES
        .iter()
        .filter(move |e| e.page() == page)
}

/// A group of pages in the category list («Gioco», «Controlli», …).
#[derive(Clone, Copy, Debug, Serialize, TS)]
#[ts(rename = "SettingPageGroup")]
pub struct PageGroup {
    pub id: &'static str,
    pub pages: &'static [&'static str],
    /// Drawn without its title (the list's first rows: Cloud).
    pub untitled: bool,
    /// Drawn as one row of its own (`settings.groups.<id>`, «Avanzate») at the end of the group
    /// before it; its pages open from that row's page.
    pub folded: bool,
}

/// A heading of a settings page and the entries under it, in order.
#[derive(Clone, Copy, Debug, Serialize, TS)]
#[ts(rename = "SettingSection")]
pub struct Section {
    pub page: &'static str,
    /// Stable id; text `settings.sections.<page>.<id>`.
    pub id: &'static str,
    #[ts(as = "Vec<crate::contract::SettingKey>")]
    pub keys: &'static [&'static str],
    /// The page's own block, its title the page's: drawn for screen readers only (Screens r11
    /// «Audio», «Velocità di gioco», «Informazioni»).
    pub untitled: bool,
}

/// The schema as the interface reads it. TypeScript: `SettingsSchema` (generated).
#[derive(Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "SettingsSchema")]
pub struct SchemaDto {
    /// This device; entries whose `platform` does not include it are not shown.
    pub device: Device,
    /// Phase the app is in: entries with a later `phase` are not shown yet.
    pub current_phase: u8,
    /// Page ids in display order.
    pub pages: &'static [&'static str],
    /// The category list's groups, in order, with their pages.
    pub groups: &'static [PageGroup],
    /// The headings of every page, in order, with their entries.
    pub sections: &'static [Section],
    pub entries: Vec<EntryDto>,
}

#[derive(Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "SettingEntry")]
pub struct EntryDto {
    #[ts(as = "crate::contract::SettingKey")]
    pub key: &'static str,
    pub page: &'static str,
    pub kind: Kind,
    /// The default on this device at the Global level; `None` for actions. A console's games may
    /// have another (a [`DefaultRule`] with consoles): the rows of a page (`settings_page`) carry
    /// the value resolved for the scope, this is only the fallback before they arrive.
    pub default: Option<Value>,
    /// Accepted levels, weakest first.
    pub levels: Vec<Level>,
    pub per_device: bool,
    pub platform: Platform,
    pub phase: u8,
    /// Options of a choice this device does not offer: the interface does not show them.
    pub hidden_options: Vec<&'static str>,
    /// Extra words the search matches, in any language (`catalog::SYNONYMS`).
    pub synonyms: Vec<&'static str>,
    /// Listed in «Usate più spesso» (T01).
    pub most_used: bool,
    /// When the row is shown; absent: always.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub show_if: Option<ShowIf>,
    /// Works only on the native (Accelerated) video path.
    pub needs_native_video: bool,
    /// Consoles whose core has no equivalent: there the interface shows the row disabled with
    /// the reason (`crate::core_profile::unsupported_consoles`).
    pub unsupported_consoles: Vec<super::ConsoleId>,
    /// The consoles whose games the entry is about, every one unless restricted (the DS / 3DS
    /// screens): a page's console level offers only the consoles of its entries.
    pub consoles: Vec<super::ConsoleId>,
    /// Options of a choice that the games of some consoles cannot use, though the choice is offered:
    /// at those consoles the interface shows them disabled with the reason ([`unavailable_options`]).
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub unavailable_options: Option<Vec<OptionConsoles>>,
    /// Something reads it; otherwise shown disabled with «arrives in a future update».
    pub wired: bool,
    /// The number the row's text shows as `{n}` (plural forms): the options a core declares, on
    /// its «All … options» row (`crate::core_profile::row_count`). Absent elsewhere, and while
    /// not measured.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub count: Option<u32>,
    /// Read when a game starts: the row says «Vale dal prossimo avvio di un gioco.». Absent
    /// elsewhere.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub next_game: Option<bool>,
}

/// An option of a choice that the games of `consoles` cannot use. TypeScript: `SettingOptionConsoles`
/// (generated).
#[derive(Debug, Serialize, TS)]
#[ts(rename = "SettingOptionConsoles")]
pub struct OptionConsoles {
    pub option: &'static str,
    pub consoles: Vec<super::ConsoleId>,
}

/// The options of `key` that some console's games cannot use: `pad.pointer`'s `right_stick` where the
/// right stick is not free to be the stylus (the 3DS's C-stick, [`crate::stick_pointer::available`]),
/// `audio.mic`'s `real` everywhere until the host microphone is captured, and `pad.gyro`'s `phone`
/// everywhere until the phone's sensors are read.
pub fn unavailable_options(key: &str) -> Vec<OptionConsoles> {
    let everywhere = |option| {
        vec![OptionConsoles {
            option,
            consoles: super::ConsoleId::ALL.to_vec(),
        }]
    };
    if key == "audio.mic" {
        return everywhere("real");
    }
    // Remove when the phone's sensors are read (#274, `pads.rs` `motion_offers`).
    if key == super::keys::PAD_GYRO.as_str() {
        return everywhere("phone");
    }
    if key != super::keys::PAD_POINTER.as_str() {
        return Vec::new();
    }
    let consoles = super::ConsoleId::ALL
        .into_iter()
        .filter(|c| super::catalog::TWO_SCREENS.contains(c) && !crate::stick_pointer::available(*c))
        .collect();
    vec![OptionConsoles {
        option: "right_stick",
        consoles,
    }]
}

/// The search synonyms of `key`: its own and those of a `<page>.*` row of its page.
pub fn synonyms(key: &str) -> Vec<&'static str> {
    super::catalog::SYNONYMS
        .iter()
        .filter(|(pattern, _)| {
            *pattern == key
                || pattern
                    .strip_suffix('*')
                    .is_some_and(|prefix| key.starts_with(prefix))
        })
        .flat_map(|(_, words)| words.iter().copied())
        .collect()
}

/// The whole schema for this device.
pub fn schema(device: Device) -> SchemaDto {
    SchemaDto {
        device,
        current_phase: super::catalog::CURRENT_PHASE,
        pages: super::catalog::PAGES,
        groups: super::catalog::GROUPS,
        sections: super::catalog::SECTIONS,
        entries: super::catalog::ENTRIES
            .iter()
            .filter(|e| e.platform.listed_on(device))
            .map(|e| EntryDto {
                key: e.key,
                page: e.page(),
                kind: e.kind,
                default: e.default_for(device, None),
                levels: e.levels.list(),
                per_device: e.per_device,
                platform: e.platform,
                phase: e.phase,
                hidden_options: e.hidden_options(device),
                synonyms: synonyms(e.key),
                most_used: e.most_used,
                show_if: e.show_if,
                needs_native_video: e.needs_native_video,
                unsupported_consoles: crate::core_profile::unsupported_consoles(e.key),
                consoles: e.applies_to(),
                wired: e.wired,
                unavailable_options: Some(unavailable_options(e.key)).filter(|u| !u.is_empty()),
                count: crate::core_profile::row_count(e.key),
                next_game: e.next_game.then_some(true),
            })
            .collect(),
    }
}
