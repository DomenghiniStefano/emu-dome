//! The static catalogue: every setting of the app, page by page, in the design's order
//! (the design's settings catalogue, 155 entries, Trello comment of 2026-11-17), plus the Game Boy,
//! Game Boy Color and DSi BIOS rows (owner, 2026-11-21, Trello #89), plus the game clock's
//! offset and date rows (Trello #102): 164 (`library.versions` replaced `library.region`, #102),
//! plus «Se il controller si scollega» (`touch.tlost`, E14, Trello #29), plus the library's
//! Lista / Griglia (`library.view`, #29), plus «Vibrazione» (`touch.tvib`, #114): 167.
//!
//! Option ids are stable snake_case English ids derived from the design's Italian labels; the
//! visible texts live in the interface's message files (`settings.<page>.<key>.option.<id>`).
//!
//! Slider ranges and steps, the chips' defaults and the per-option platforms are the design's
//! (design review of 2026-11-17, Trello #26).

use super::schema::{
    ActionStyle, BindingTable, ChoiceStyle, DefaultRule, DefaultValue, Device, Entry, Kind, Levels,
    PageGroup, Platform, Section, ShowIf, Unit,
};
use super::ConsoleId;

/// Phase the app is in: entries of later phases stay hidden. Phase 3 (3DS): the 3DS rows are on
/// the pages.
pub const CURRENT_PHASE: u8 = 3;

/// The groups of the category list, in order, with their pages (text `settings.groups.<id>`).
pub static GROUPS: &[PageGroup] = &[
    PageGroup {
        id: "game",
        pages: &["video", "fx", "screens", "audio", "speed", "saves"],
    },
    PageGroup {
        id: "controls",
        pages: &["pad", "touch"],
    },
    PageGroup {
        id: "app",
        pages: &["general", "library", "cloud", "a11y", "presets"],
    },
    PageGroup {
        id: "system",
        pages: &["bios", "consoles", "advanced", "online", "about"],
    },
];

/// Page ids in display order (T02–T19 and Cloud; T01 «In primo piano» is the interface's own
/// first screen, not a page of entries).
pub static PAGES: &[&str] = &[
    "video", "fx", "screens", "audio", "speed", "saves", "pad", "touch", "general", "library",
    "cloud", "a11y", "presets", "bios", "consoles", "advanced", "online", "about",
];

/// The page of a key, by default: the part before the first dot.
const fn key_page(key: &'static str) -> &'static str {
    let bytes = key.as_bytes();
    let mut i = 0;
    while i < bytes.len() && bytes[i] != b'.' {
        i += 1;
    }
    key.split_at(i).0
}

// ---- Builders: an entry is phase 1, on every device, not per device, unless a modifier says so ----

const fn e(key: &'static str, kind: Kind, default: DefaultValue, levels: Levels) -> Entry {
    Entry {
        key,
        page: key_page(key),
        kind,
        default,
        default_rules: &[],
        levels,
        per_device: false,
        platform: Platform::All,
        phase: 1,
        most_used: false,
        show_if: None,
        needs_native_video: false,
        wired: true,
        consoles: &[],
    }
}

/// On / off (`sw`).
const fn sw(key: &'static str, default: bool, levels: Levels) -> Entry {
    e(key, Kind::Toggle, DefaultValue::Bool(default), levels)
}

const fn choice(
    key: &'static str,
    style: ChoiceStyle,
    options: &'static [&'static str],
    default: &'static str,
    levels: Levels,
) -> Entry {
    e(
        key,
        Kind::Choice {
            style,
            options,
            more_at_runtime: false,
            option_platforms: &[],
        },
        DefaultValue::Text(default),
        levels,
    )
}

/// Single choice shown as segments (`seg`).
const fn seg(
    key: &'static str,
    options: &'static [&'static str],
    default: &'static str,
    levels: Levels,
) -> Entry {
    choice(key, ChoiceStyle::Segments, options, default, levels)
}

/// Single choice shown as cards with previews (`cards`).
const fn cards(
    key: &'static str,
    options: &'static [&'static str],
    default: &'static str,
    levels: Levels,
) -> Entry {
    choice(key, ChoiceStyle::Cards, options, default, levels)
}

/// Single choice of ordered options shown as a slider with marks (`marks`).
const fn marks(
    key: &'static str,
    options: &'static [&'static str],
    default: &'static str,
    levels: Levels,
) -> Entry {
    choice(key, ChoiceStyle::Marks, options, default, levels)
}

/// Single choice shown as a list (`sel`).
const fn sel(
    key: &'static str,
    options: &'static [&'static str],
    default: &'static str,
    levels: Levels,
) -> Entry {
    choice(key, ChoiceStyle::List, options, default, levels)
}

/// A list whose options continue at run time after the fixed ones (audio devices, the
/// user's saved layouts): the fixed ones are the schema's, the rest come from the device.
const fn sel_more(
    key: &'static str,
    options: &'static [&'static str],
    default: &'static str,
    levels: Levels,
) -> Entry {
    let mut entry = sel(key, options, default, levels);
    entry.kind = Kind::Choice {
        style: ChoiceStyle::List,
        options,
        more_at_runtime: true,
        option_platforms: &[],
    };
    entry
}

/// Multiple choice (`chips`) with the options on by default, in order.
const fn chips(
    key: &'static str,
    options: &'static [&'static str],
    default: &'static [&'static str],
    levels: Levels,
) -> Entry {
    e(
        key,
        Kind::Multi { options },
        DefaultValue::List(default),
        levels,
    )
}

/// Cards that each apply a bundle of settings (`presets.preset`, the bundles in `presets.rs`):
/// no stored value.
const fn apply(key: &'static str, options: &'static [&'static str], levels: Levels) -> Entry {
    e(key, Kind::Apply { options }, DefaultValue::None, levels)
}

const fn slider(
    key: &'static str,
    default: i64,
    (min, max, step): (i64, i64, i64),
    unit: Unit,
    levels: Levels,
) -> Entry {
    e(
        key,
        Kind::Slider {
            min,
            max,
            step,
            unit,
        },
        DefaultValue::Int(default),
        levels,
    )
}

/// Percentage slider on 0..=100, step 5.
const fn pct(key: &'static str, default: i64, levels: Levels) -> Entry {
    slider(key, default, (0, 100, 5), Unit::Percent, levels)
}

/// A file path, empty for none (`file`).
const fn file(key: &'static str, levels: Levels) -> Entry {
    e(key, Kind::File, DefaultValue::Text(""), levels)
}

/// An action is not wired until the interface carries it out.
const fn action(key: &'static str, style: ActionStyle, levels: Levels) -> Entry {
    e(key, Kind::Action { style }, DefaultValue::None, levels).not_wired()
}

/// A button that does something (`act`).
const fn act(key: &'static str, levels: Levels) -> Entry {
    action(key, ActionStyle::Button, levels)
}

/// Opens another screen (`link`).
const fn link(key: &'static str, levels: Levels) -> Entry {
    action(key, ActionStyle::Link, levels)
}

/// Shows information (`info`).
/// A binding list (`pad.remap`, `pad.combos`): overrides of the defaults, empty by default.
const fn bindings(key: &'static str, table: BindingTable, levels: Levels) -> Entry {
    e(
        key,
        Kind::Bindings { table },
        DefaultValue::List(&[]),
        levels,
    )
}

const fn info(key: &'static str, levels: Levels) -> Entry {
    action(key, ActionStyle::Info, levels)
}

impl Entry {
    /// The value belongs to this device («per dispositivo»).
    const fn device(self) -> Self {
        Self {
            per_device: true,
            ..self
        }
    }

    /// «solo PC».
    const fn pc(self) -> Self {
        Self {
            platform: Platform::Desktop,
            ..self
        }
    }

    /// About the keyboard: the desktop's, left out of the phone's schema (`Platform::Keyboard`).
    const fn keyboard(self) -> Self {
        Self {
            platform: Platform::Keyboard,
            ..self
        }
    }

    /// «solo telefono».
    const fn phone(self) -> Self {
        Self {
            platform: Platform::Phone,
            ..self
        }
    }

    /// Works only on the native (Accelerated) video path (the screen effects).
    const fn native_video(self) -> Self {
        Self {
            needs_native_video: true,
            ..self
        }
    }

    /// Options of a choice that exist only on some devices.
    const fn options_on(self, option_platforms: &'static [(&'static str, Platform)]) -> Self {
        if let Kind::Choice {
            style,
            options,
            more_at_runtime,
            ..
        } = self.kind
        {
            Self {
                kind: Kind::Choice {
                    style,
                    options,
                    more_at_runtime,
                    option_platforms,
                },
                ..self
            }
        } else {
            self
        }
    }

    /// About the games of these consoles only: a page's console level offers only them.
    const fn for_consoles(self, consoles: &'static [ConsoleId]) -> Self {
        Self { consoles, ..self }
    }

    /// Shown on `page` instead of its key's prefix (the keys never change).
    const fn on_page(self, page: &'static str) -> Self {
        Self { page, ..self }
    }

    /// Shown only while `key` is one of `values` (at the level being edited).
    const fn show_if(self, key: &'static str, values: &'static [&'static str]) -> Self {
        Self {
            show_if: Some(ShowIf {
                key,
                values,
                not: false,
            }),
            ..self
        }
    }

    /// Shown only while `key` is none of `values`.
    const fn show_unless(self, key: &'static str, values: &'static [&'static str]) -> Self {
        Self {
            show_if: Some(ShowIf {
                key,
                values,
                not: true,
            }),
            ..self
        }
    }

    /// Nothing reads the value yet: shown disabled with the reason (X05).
    const fn not_wired(self) -> Self {
        Self {
            wired: false,
            ..self
        }
    }

    /// An action or link the interface carries out (actions start not wired).
    const fn carried_out(self) -> Self {
        Self {
            wired: true,
            ..self
        }
    }

    /// Ships in a later roadmap phase.
    const fn phase(self, phase: u8) -> Self {
        Self { phase, ..self }
    }

    /// Another default on some devices or for some consoles, first match wins.
    const fn defaults(self, default_rules: &'static [DefaultRule]) -> Self {
        Self {
            default_rules,
            ..self
        }
    }

    /// Listed in «Usate più spesso» (T01, board Settings2, 17/11): changed at the Global level
    /// right from the first settings page.
    const fn most_used(self) -> Self {
        Self {
            most_used: true,
            ..self
        }
    }
}

const G: Levels = Levels::GLOBAL;
const C: Levels = Levels::CONSOLE;
const GM: Levels = Levels::GAME;
const GC: Levels = Levels::GLOBAL_CONSOLE;
const GG: Levels = Levels::GLOBAL_GAME;
const CG: Levels = Levels::CONSOLE_GAME;
const ALL: Levels = Levels::ALL;

/// The consoles with two screens (`screens::console_screens`): the «Schermi di DS e 3DS» rows.
pub const TWO_SCREENS: &[ConsoleId] = &[ConsoleId::Nds, ConsoleId::N3ds];

/// The «Avanzate» page (T14).
const ADV: &str = "advanced";

pub static ENTRIES: &[Entry] = &[
    // ---- Video (video) ----
    // Whole pixels on a computer; on a phone as large as the room allows (owner, 2026-11-22,
    // Trello #105: «per i giochi teniamo default tutta la larghezza»). `screens::Scale`.
    // Per device, like the rest of the picture's size and shape and the DS / 3DS screens (Trello
    // #196): a phone's choice is wrong on a tablet. Moved out of the synced files once (store.rs,
    // layout 4).
    seg("video.scale", &["fit", "integer", "fill"], "integer", ALL)
        .device()
        .most_used()
        .defaults(&[DefaultRule {
            device: Some(Device::Phone),
            consoles: &[],
            value: DefaultValue::Text("fit"),
        }]),
    sel(
        "video.aspect",
        &["original", "4_3", "16_9"],
        "original",
        ALL,
    )
    .device(),
    seg("video.filter", &["none", "light", "soft"], "light", ALL),
    cards(
        "video.surround",
        &["black", "cover", "blur", "builtin", "image"],
        "black",
        ALL,
    )
    .options_on(&[("blur", Platform::Desktop)]),
    cards(
        "video.surroundSet",
        &["aurora", "sunset", "night", "forest", "graphite", "grid"],
        "aurora",
        ALL,
    )
    .show_if("video.surround", &["builtin"]),
    // Per device: the image is a file of this device's `backgrounds/` folder, which is not synced
    // (#126); a synced name would reach devices without the file.
    file("video.surroundImg", ALL)
        .device()
        .show_if("video.surround", &["image"]),
    slider("video.surroundDim", 40, (0, 80, 5), Unit::Percent, ALL)
        .show_unless("video.surround", &["black"]),
    sw("video.surroundAnim", false, G).show_if("video.surround", &["builtin"]),
    sw("video.fps", false, G),
    seg(
        "video.window",
        &["windowed", "fullscreen", "borderless"],
        "windowed",
        G,
    )
    .device()
    .pc(),
    seg("video.winsize", &["1x", "2x", "3x", "4x", "free"], "3x", GC)
        .device()
        .pc(),
    // The native surface's present mode; the webview's canvas is presented by the webview.
    sw("video.vsync", true, ALL).device().native_video(),
    seg("video.portrait", &["center", "top"], "top", ALL)
        .phone()
        .phase(4)
        .not_wired(),
    seg(
        "video.orient",
        &["auto", "portrait", "landscape"],
        "auto",
        CG,
    )
    .phone(),
    seg(
        "video.path",
        &["accelerated", "compatible"],
        "accelerated",
        G,
    )
    .device(),
    sel(
        "video.api",
        &["auto", "vulkan", "d3d12", "opengl"],
        "auto",
        G,
    )
    .device()
    // Direct3D 12 is a Windows API: never on a phone (on Linux it falls back, with the reason).
    .options_on(&[("d3d12", Platform::Desktop)]),
    // 3DS only (Azahar, `core_values/azahar.rs`); the other cores list them as unsupported.
    sel("video.res3d", &["1x", "2x", "3x", "4x"], "1x", ALL).phase(2),
    sel(
        "video.texf",
        &["none", "bicubic", "scaleforce", "xbrz", "mmpx", "anime4k"],
        "none",
        ALL,
    )
    .phase(3),
    // ---- Effetti schermo (fx) ----
    cards(
        "fx.fxpick",
        &[
            "none",
            "lcd",
            "lcd_grid",
            "crt",
            "crt_curved",
            "soft_pixels",
            // The user's own `.slangp`, chosen in `fx.fxfile` (none chosen: no effect).
            "file",
        ],
        "none",
        ALL,
    )
    .most_used()
    .native_video(),
    // The path of the user's `.slangp` (empty: none), used by the «file» option of `fx.fxpick`.
    file("fx.fxfile", G).native_video(),
    pct("fx.fxint", 60, ALL).native_video(),
    slider("fx.fxbright", 110, (80, 150, 5), Unit::Percent, ALL).native_video(),
    // ---- Schermi di DS e 3DS (screens) ----
    // `custom`: the user's own layout (`screens.custom`), stepped to only once one is saved.
    // On a phone a game opens on `auto` (owner, 2026-11-22: the screens apart and large, stacked
    // upright, side by side on its side); `vertical` and `side` are left out there, `auto` being
    // each of them in its orientation.
    chips(
        "screens.cycle",
        &[
            "vertical",
            "auto",
            "side",
            "big_small",
            "top_only",
            "custom",
        ],
        &["vertical", "side", "big_small", "top_only"],
        CG,
    )
    .device()
    .defaults(&[DefaultRule {
        device: Some(Device::Phone),
        consoles: &[],
        value: DefaultValue::List(&["auto", "big_small", "top_only"]),
    }])
    .for_consoles(TWO_SCREENS)
    .phase(2),
    // Per console, not global (owner, 2026-11-21): a DS layout never stretches a 3DS screen. The
    // layouts and their cycle are per device (Trello #196): they fit one screen.
    // Phase 1, ahead of its page (Trello #111): the C09 editor opens from Settings without a
    // game, the only row of «Schermi di DS e 3DS» shown before phase 2.
    e(
        "screens.custom",
        Kind::ScreenLayout,
        DefaultValue::List(&[]),
        CG,
    )
    .device()
    .for_consoles(TWO_SCREENS),
    slider("screens.ratio", 70, (50, 90, 5), Unit::Percent, CG)
        .device()
        .for_consoles(TWO_SCREENS)
        .phase(2),
    // Its «Come sul DS» button sets 90 px (the real gap at 1×).
    slider("screens.gap", 0, (0, 120, 1), Unit::Px, CG)
        .device()
        .for_consoles(TWO_SCREENS)
        .phase(2),
    seg(
        "screens.rot",
        &["none", "left", "right", "flip"],
        "none",
        GM,
    )
    .device()
    .for_consoles(TWO_SCREENS)
    .phase(2),
    seg("screens.swap", &["toggle", "hold"], "toggle", G)
        .for_consoles(TWO_SCREENS)
        .phase(2),
    sw("screens.second", false, G)
        .device()
        .pc()
        .for_consoles(TWO_SCREENS)
        .phase(5)
        .not_wired(),
    // Stereoscopic 3D: the 3DS's top screen only.
    sel(
        "screens.stereo",
        &["off", "side", "anaglyph", "interlaced"],
        "off",
        GM,
    )
    .for_consoles(&[ConsoleId::N3ds])
    .phase(3)
    .not_wired(),
    // ---- Audio (audio) ----
    pct("audio.vol", 80, GG).most_used(),
    seg("audio.ff", &["mute", "pitch_up", "same_pitch"], "mute", GG),
    sel_more("audio.out", &["system"], "system", G)
        .device()
        .pc(),
    seg("audio.lat", &["low", "balanced", "safe"], "balanced", G).device(),
    // melonDS DS reads it (`melonds_mic_input`); «real» waits for the host microphone capture and
    // is shown disabled with the reason (`schema::unavailable_options`).
    sel("audio.mic", &["blow", "real", "silence"], "blow", CG).phase(2),
    // ---- Velocità di gioco (speed) ----
    seg("speed.spstart", &["0.5", "1", "2"], "1", GG),
    // The keyboard's Tab (`keyboard::KeyRouter`): not on a phone's schema (#118).
    seg("speed.ffmode", &["hold", "toggle"], "hold", G).keyboard(),
    marks("speed.ffval", &["2", "3", "4", "max"], "4", GG).most_used(),
    marks("speed.slow", &["0.25", "0.5", "0.75"], "0.5", G),
    // On by default for GB, GBC, GBA and NDS on a computer; off on a phone (memory, battery) and
    // for 3DS (states of tens of MB). Owner, 2026-11-21 (Trello #89).
    sw("speed.rew", true, ALL).defaults(&[
        DefaultRule {
            device: Some(Device::Phone),
            consoles: &[],
            value: DefaultValue::Bool(false),
        },
        DefaultRule {
            device: None,
            consoles: &[ConsoleId::N3ds],
            value: DefaultValue::Bool(false),
        },
    ]),
    slider("speed.rewlen", 30, (10, 120, 10), Unit::Seconds, ALL).device(),
    sel("speed.runahead", &["off", "1", "2", "3"], "off", GM)
        .phase(5)
        .not_wired(),
    // ---- Salvataggi (saves) ----
    // The game's clock (Trello #102): melonDS DS only (`core_values/melondsds.rs`); mGBA and
    // Azahar declare no clock option (`CoreProfile::unsupported_settings`). «Shifted» is an
    // offset from the device's clock, «Fixed» a date and time; the core reads both at start.
    seg("saves.rtc", &["real", "offset", "fixed"], "real", GM),
    slider("saves.rtcdays", 0, (-364, 364, 1), Unit::Days, GM).show_if("saves.rtc", &["offset"]),
    slider("saves.rtchours", 0, (-23, 23, 1), Unit::Hours, GM).show_if("saves.rtc", &["offset"]),
    slider("saves.rtcminutes", 0, (-59, 59, 1), Unit::Minutes, GM)
        .show_if("saves.rtc", &["offset"]),
    e(
        "saves.rtcdate",
        // The years the DS clock holds (its year is two digits from 2000).
        Kind::DateTime {
            min_year: 2000,
            max_year: 2099,
        },
        // melonDS DS's own default absolute time.
        DefaultValue::Text("2004-01-01T00:00"),
        GM,
    )
    .show_if("saves.rtc", &["fixed"]),
    slider("saves.backups", 5, (0, 10, 1), Unit::Copies, G),
    // The rows carried out elsewhere lead to where the feature lives (#112, the interface's
    // `ROW_JUMPS`): Saves › import, Controls › C02, the library's hidden games, Cloud › its games.
    act("saves.import", GM).carried_out(),
    sel("saves.slots", &["3", "5", "10"], "10", G),
    seg("saves.autoq", &["1min", "5min", "never"], "5min", ALL).most_used(),
    // The automatic saves kept in turn (#197): a backup to go back to, never written by a close
    // unless `saves.autoexit` asks.
    slider("saves.autokeep", 3, (1, 5, 1), Unit::Copies, ALL),
    sw("saves.autoexit", false, ALL),
    sel("saves.resume", &["ask", "always", "ingame"], "always", ALL),
    sw("saves.undo", true, G),
    act("saves.savedir", G).device(),
    // «Gestisci lo spazio» (#29): the page of what EmuDome's files weigh, in the page's place.
    link("saves.space", G).carried_out(),
    // ---- Controller e tastiera (pad) ----
    link("pad.dev1", G).carried_out(),
    link("pad.dev2", G).pc().carried_out(),
    seg("pad.ab", &["nintendo", "printed"], "nintendo", G),
    bindings("pad.remap", BindingTable::Remap, ALL),
    link("pad.turbo", ALL),
    sel("pad.mod", &["l3", "r3", "select"], "l3", G),
    bindings("pad.combos", BindingTable::Combos, ALL),
    sel("pad.lid", &["l3_select", "menu_only"], "l3_select", GC)
        .for_consoles(TWO_SCREENS)
        .phase(2),
    // The key table over the game (G12, `components/key-table`): shown when a game starts, on a
    // computer only. Where it sits, how big it is and whether it is collapsed are per device (they
    // depend on the screen) and have no row: the table writes them itself.
    sw("pad.keytable", true, G).keyboard(),
    e("pad.ktplace", Kind::KeyTable, DefaultValue::Text(""), G)
        .device()
        .keyboard(),
    // The input display over the game (#242, `components/input-display`): the buttons held, for
    // whoever streams. Off until turned on, on a computer only; its place and size are per device
    // like the key table's, in a row-less entry of the same kind.
    sw("pad.inputdisp", false, G).device().keyboard(),
    e("pad.idplace", Kind::KeyTable, DefaultValue::Text(""), G)
        .device()
        .keyboard(),
    // The toolbar over the game (#245, `components/toolbar`): one toggle per overlay panel, on a
    // computer only (left out of the phone's schema, like the key table's rows). When it shows,
    // the window's edge it sits on and whether it can be dragged depend on the screen, so all
    // three are per device.
    seg("pad.toolbar", &["always", "hover", "never"], "hover", G)
        .device()
        .keyboard(),
    seg("pad.tbedge", &["top", "bottom", "left", "right"], "top", G)
        .device()
        .keyboard(),
    sw("pad.tblock", false, G).device().keyboard(),
    // The tools pinned on the bar (the rest are under «Altro»); the order is the bar's own.
    chips(
        "pad.tbtools",
        &[
            "keytable",
            "inputdisplay",
            "pause",
            "save",
            "load",
            "slots",
            "screenshot",
            "mute",
            "ff",
            "speed",
            "fullscreen",
            "menu",
            "rewind",
            "prev_slot",
            "next_slot",
            "restart",
            "swap",
            "layout",
            "lid",
        ],
        &[
            "keytable",
            "inputdisplay",
            "pause",
            "save",
            "load",
            "slots",
            "screenshot",
            "mute",
            "ff",
            "speed",
            "fullscreen",
            "menu",
        ],
        G,
    )
    .device()
    .keyboard(),
    slider("pad.dead", 15, (0, 50, 1), Unit::Percent, G),
    slider("pad.stickdpad", 50, (20, 90, 5), Unit::Percent, GC),
    slider("pad.trig", 50, (10, 90, 5), Unit::Percent, G),
    // The strength the game asks for, scaled (`rumble.rs`), on the controller (SDL3 on the desktop,
    // the pad's own vibrators on Android; never the phone's). The DS Rumble Pak is
    // `consoles.slot2`, the core's own.
    slider("pad.rumble", 70, (0, 100, 10), Unit::Percent, GG).phase(2),
    sel(
        "pad.gyro",
        &["controller", "phone", "mouse", "right_stick", "off"],
        "controller",
        CG,
    )
    // `controller` stays everywhere (a pad without a gyroscope is a moment, not a platform); the
    // mouse is the desktop's and the phone's own sensors the phone's: no row offers a source the
    // device cannot feed.
    .options_on(&[("mouse", Platform::Desktop), ("phone", Platform::Phone)])
    .phase(3),
    sel(
        "pad.pointer",
        &["mouse", "right_stick", "touch"],
        "mouse",
        CG,
    )
    // `right_stick` is the DS's alone (`stick_pointer::available`): the 3DS's right stick is the
    // C-stick, so there the interface shows that option disabled with the reason
    // (`schema::unavailable_options`).
    .options_on(&[("touch", Platform::Touch)])
    .phase(2),
    seg("pad.confirm", &["right", "bottom"], "right", G),
    sel("pad.repeat", &["slow", "normal", "fast"], "normal", G),
    // ---- Controlli touch (touch) ----
    // The user's own layouts (Trello #29): per console, both orientations, edited in C06 and kept
    // on this device (a layout fits one phone). Shape in `crate::touch::Layouts`. Phase 1, ahead
    // of its page (Trello #111): the C06 editor opens from Settings without a game.
    e("touch.tedit", Kind::TouchLayout, DefaultValue::List(&[]), C)
        .device()
        .phone(),
    // The screens' placement of those layouts (Trello #134), a key of its own: a build that does
    // not know the screens drops a `touch.tedit` holding items it cannot read, the controls too.
    // Edited with the controls in C06, so it has no row.
    e(
        "touch.tscreens",
        Kind::TouchScreens,
        DefaultValue::List(&[]),
        C,
    )
    .device()
    .phone(),
    // Per orientation: the default layout or the user's own (`touch.tedit`, the default while
    // none is saved). C06's «Salva» picks `custom` for the console. Phase 1 (Trello #311): read
    // by `touchControls.ts` and applied by `activeLayout` (`touchLayout.ts`).
    sel("touch.tport", &["default", "custom"], "default", ALL)
        .device()
        .phone(),
    sel("touch.tland", &["default", "custom"], "default", ALL)
        .device()
        .phone(),
    // The built-in styles (C08, owner 2026-11-22): «Fumé», dark see-through glass, and
    // «Contorno», the outline alone, both drawn from the design system's tokens and faded as a
    // whole; the old `glass` / `outlines` / `contrast` are read as these (store.rs, layout 2).
    // Imported skins (`.deltaskin`, RetroArch overlays) are Phase 5. Phase 1 (owner, 2026-11-22:
    // the style is picked in Settings now), shown before phase 4 like `touch.tedit`.
    // The controls' look is per device like their layout (Trello #196).
    cards("touch.tskin", &["smoke", "outline"], "smoke", G)
        .device()
        .phone(),
    // Multiplies the style's own fade (each style draws the controls at about 60 %): at 100 they
    // show as the style draws them. Phase 1 (#311): `TouchControl.vue` fades by it.
    slider("touch.topac", 100, (10, 100, 5), Unit::Percent, ALL)
        .device()
        .phone(),
    // «Vibrazione» (Trello #114): the touch controls' vibration on a press, on or off; the only
    // thing in the app that vibrates. Shown now (phase 1) with its strength, also in the quick menu
    // › Controlli, where it is set for this device at once (not «in prova»).
    sw("touch.tvib", true, G).device().phone(),
    slider("touch.thapt", 40, (0, 100, 10), Unit::Percent, G)
        .device()
        .phone()
        .show_if("touch.tvib", &["true"]),
    // Phase 1 (#311): `useIdleFade` in `TouchLayer.vue` reads it (`touchVisibility.ts`).
    seg("touch.thide", &["never", "5s", "10s"], "never", G)
        .device()
        .phone(),
    // Shown now: it is read (touchVisibility.ts), and a phone that takes a part of its own for a
    // controller needs the way out (Xiaomi's fingerprint sensor, before it was told apart).
    sw("touch.tpad", true, G).phone(),
    // The touchpad (Trello #244): a free part of the screen moves the game like a stick, beside
    // the drawn d-pad. A GB / GBC / GBA game held upright has the room the layout leaves above
    // (and below) the game, on by default; per device, since it depends on this phone's screen.
    sw("touch.tfree", true, G).device().phone().for_consoles(&[
        ConsoleId::Gb,
        ConsoleId::Gbc,
        ConsoleId::Gba,
    ]),
    // A DS or 3DS game whose bottom screen does nothing can have it as the touchpad instead of the
    // stylus: the game's own choice, off by default, set from the quick menu (a touch there is
    // never the stylus while it is on; on the 3DS the pad is the Circle Pad). Per device like the
    // touch layout it belongs to.
    sw("touch.tbpad", false, GM)
        .device()
        .phone()
        .for_consoles(TWO_SCREENS),
    // E14 (owner, 2026-11-22): the last controller gone while playing pauses and asks, or
    // brings the touch controls back without a pause. Phase 1 (#311): `controllerLoss.ts`.
    seg("touch.tlost", &["pause", "touch"], "pause", G)
        .device()
        .phone(),
    // ---- Generale (general) ----
    seg(
        "general.theme",
        &["system", "dark", "black", "light"],
        "system",
        G,
    )
    .most_used(),
    e(
        "general.accent",
        Kind::Colour {
            swatches: &["#faa40f", "#705de3", "#2470d9", "#007f89", "#bf4387"],
        },
        // Amber, the app icon's colour (Trello #96). The interface reads it, and the swatches,
        // from the generated catalogue (`app/src/generated/settings-catalog.json`, `colours`).
        // The swatches are the Kit's five accents (DS v2.1, `data-accent`: amber, violet, blue,
        // teal, pink, in that order; `design-system/lib/accent.ts`); the earlier ones are moved
        // on every read of the settings (store.rs `kit_accent`, layout 4 → 5 and after).
        DefaultValue::Text("#faa40f"),
        G,
    ),
    cards("general.ui", &["auto", "desktop", "tv"], "auto", G)
        .device()
        .pc(),
    // How large the interface is drawn on a computer (Trello #240): Automatica grows it with the
    // window (`lib/interfaceScale.ts`), the others fix it. Read by `lib/appearance.ts`; TV mode
    // keeps its own scale and a phone its touch density.
    seg("general.uiscale", &["auto", "100", "125", "150"], "auto", G)
        .device()
        .pc(),
    sel("general.lang", &["system", "it", "en"], "system", G),
    sw("general.bgpause", true, G).device(),
    sw("general.confirmdel", true, G),
    seg("general.start", &["library", "last_game"], "library", G),
    // Read by the shell's updater (`emudome_core::updates`, Trello #44): the desktop's own
    // updater, Google Play's in-app updates on Android (#209; there Play asks before any
    // download, so `auto` offers like `ask`).
    seg("general.updates", &["auto", "ask", "off"], "ask", G).device(),
    // Read at each start (app/src-tauri/src/news.rs, Trello #209): off, a new version's «Novità»
    // is not told in the notification centre; the page stays in Informazioni.
    sw("general.news", true, G).device(),
    // Streamer mode (Trello #243): the interface hides what an audience must not read (toasts over
    // the game, paths and folder names, the Drive account). Read by `lib/streamerMode.ts`.
    sw("general.streamer", false, G).device(),
    // ---- Libreria (library) ----
    e("library.folders", Kind::Folders, DefaultValue::List(&[]), G).device(),
    sw("library.scanstart", true, G).device(),
    sw("library.watch", false, G).device().pc(),
    seg(
        "library.sort",
        &["last_played", "name", "play_time", "added"],
        "last_played",
        G,
    ),
    // The library as rows or as covers (#29, owner 2026-11-22): the list on a phone, the grid
    // elsewhere; each device keeps its own choice (the toolbar's Lista / Griglia on the phone).
    seg("library.view", &["list", "grid"], "grid", G)
        .device()
        .defaults(&[DefaultRule {
            device: Some(Device::Phone),
            consoles: &[],
            value: DefaultValue::Text("list"),
        }]),
    sw("library.group", false, G).not_wired(),
    // One tile per game for its regional versions (Trello #102, `library::group`); in place of
    // `library.region` (owner, 2026-11-22: no region rule, the tile shows the version launched
    // last).
    sw("library.versions", true, G),
    link("library.hidden", G).carried_out(),
    sel(
        "library.covers",
        &["color_title", "rom_icon", "title_only"],
        "color_title",
        G,
    )
    .not_wired(),
    // ---- Cloud (cloud) ----
    // «Accedi con Google» / «Apri Cloud» open the Cloud section, where the account is signed in
    // and out (SettingRow, TvSettingRow); the space row shows the sync's last measure (#31).
    act("cloud.acct", G).device().carried_out(),
    action("cloud.space", ActionStyle::Storage, G).carried_out(),
    link("cloud.sgames", G).carried_out(),
    // Read by the Drive sync (`app/src-tauri/src/cloud.rs`, `emudome_sync::service::Prefs`).
    sw("cloud.ssaves", true, G),
    seg("cloud.squick", &["all", "last", "none"], "all", GC),
    sw("cloud.ssettings", true, G),
    // When the saves move by themselves, one row per moment (in place of `cloud.sauto`, read as
    // these by the settings files' layout 3, `store.rs`); all off = only «Sincronizza ora».
    sw("cloud.spull", true, G),
    sw("cloud.spush", true, G),
    seg(
        "cloud.speriod",
        &["off", "5min", "10min", "30min"],
        "10min",
        G,
    ),
    // Android going to the background with a game open (`push_running` after the flush).
    sw("cloud.sbg", true, G).phone(),
    sw("cloud.sstart", true, G),
    // The automatic moves wait for Wi-Fi on a phone (`emudome_platform::cloud::on_wifi`); what
    // the user starts (Sincronizza ora, Carica, Scarica) goes on any network.
    sw("cloud.swifi", true, G).device().phone(),
    // ---- Accessibilità (a11y) ----
    slider("a11y.textsize", 100, (80, 150, 10), Unit::Percent, G).device(),
    seg("a11y.motion", &["system", "on", "off"], "system", G),
    seg("a11y.transp", &["system", "on", "off"], "system", G),
    sel(
        "a11y.cblind",
        &["none", "protan", "deutan", "tritan"],
        "none",
        GG,
    ),
    sw("a11y.toggle", false, G),
    // ---- Preimpostazioni (presets) ----
    // An action, not a value: applying one changes the settings it bundles (`presets.rs`), after
    // the interface lists the changes and the user confirms.
    apply(
        "presets.preset",
        &["faithful", "performance", "quality", "battery"],
        G,
    ),
    act("presets.export", G),
    act("presets.importset", G),
    // ---- BIOS e firmware (bios) ----
    // The Game Boy / Color boot ROMs and the DSi BIOS and firmware: owner, 2026-11-21 (Trello #89).
    file("bios.bgb", G).device(),
    file("bios.bgbc", G).device(),
    file("bios.bgba", G).device(),
    file("bios.bds7", G).device().phase(2),
    file("bios.bds9", G).device().phase(2),
    file("bios.bdsfw", G).device().phase(2),
    file("bios.bdsi7", G).device().phase(2),
    file("bios.bdsi9", G).device().phase(2),
    file("bios.bdsifw", G).device().phase(2),
    file("bios.bdsi", G).device().phase(2),
    file("bios.b3ds", G).device().phase(3).not_wired(),
    // ---- Opzioni per console (consoles) ----
    seg("consoles.gbacc", &["off", "gba", "auto"], "auto", CG),
    sel("consoles.gbablend", &["off", "auto", "on"], "off", CG),
    pct("consoles.solar", 50, GM),
    sel(
        "consoles.gbmodel",
        &["auto", "gb", "gbc", "sgb"],
        "auto",
        CG,
    ),
    sel(
        "consoles.gbpal",
        &["green", "pocket", "light", "gbc"],
        "green",
        CG,
    ),
    sw("consoles.sgb", true, CG),
    seg("consoles.dsmode", &["auto", "ds", "dsi"], "auto", GM).phase(2),
    // Empty = the OS user name, resolved when the DS core arrives.
    e("consoles.dsname", Kind::Text, DefaultValue::Text(""), C).phase(2),
    sel(
        "consoles.dslang",
        &["ja", "en", "fr", "de", "it", "es"],
        "it",
        C,
    )
    .phase(2),
    sel(
        "consoles.slot2",
        &["none", "rumble", "memory", "gba_game"],
        "none",
        GM,
    )
    .phase(2),
    seg("consoles.n3dsmodel", &["o3ds", "n3ds"], "n3ds", CG).phase(3),
    sel(
        "consoles.n3dsreg",
        &["auto", "jpn", "usa", "eur", "kor", "chn", "twn"],
        "auto",
        CG,
    )
    .phase(3),
    // ---- Avanzate (advanced, T14): mGBA, Prestazioni, the other engines, Strumenti avanzati ----
    // The keys keep their `perf.` / `cores.` / `adv.` prefix (files, i18n); the page is `advanced`.
    seg(
        "perf.frameskip",
        &["auto", "never", "1", "2", "3", "4"],
        "auto",
        ALL,
    )
    .device()
    .on_page(ADV),
    sw("cores.mgbabios", true, CG).on_page(ADV),
    sw("cores.mgbaskip", false, CG).on_page(ADV),
    sw("cores.mgbalp", false, CG).on_page(ADV),
    sw("cores.mgbaopp", false, CG).on_page(ADV),
    link("cores.mgbaall", CG).on_page(ADV),
    sw("perf.jit", true, ALL).phase(2).on_page(ADV),
    sw("perf.shcache", true, C).device().phase(3).on_page(ADV),
    // 3DS only (Azahar); the other cores list it as unsupported.
    slider("perf.cpuclock", 100, (50, 400, 25), Unit::Percent, GM)
        .phase(3)
        .on_page(ADV),
    sel("cores.mdsrender", &["software", "opengl"], "software", CG)
        .phase(2)
        .on_page(ADV),
    seg("cores.mdsboot", &["direct", "menu"], "direct", CG)
        .phase(2)
        .on_page(ADV),
    link("cores.mdsall", CG).phase(2).on_page(ADV),
    seg("cores.azaudio", &["hle", "lle"], "hle", CG)
        .phase(3)
        .on_page(ADV),
    link("cores.azall", CG).phase(3).on_page(ADV),
    sw("adv.advon", false, G).phase(5).on_page(ADV).not_wired(),
    sw("adv.framecnt", false, G)
        .phase(5)
        .on_page(ADV)
        .not_wired(),
    link("adv.movies", G).phase(5).on_page(ADV),
    link("adv.cheatsearch", G).phase(5).on_page(ADV),
    link("adv.devtools", G).pc().phase(5).on_page(ADV),
    // ---- Online e integrazioni (online) ----
    // Empty = none («Nessuno»).
    // No Wi-Fi Connection backend yet.
    e("online.wfc", Kind::Text, DefaultValue::Text(""), G)
        .phase(2)
        .not_wired(),
    act("online.ra", G).device().phase(5),
    sw("online.discord", false, G)
        .device()
        .pc()
        .phase(5)
        .not_wired(),
    // ---- Informazioni (about) ----
    // The app's version, as Tauri reports it (useSettingRow, `emu.appVersion`).
    info("about.ver", G).carried_out(),
    // «Controlla ora»: one check whatever `general.updates` says (Trello #44; Android through
    // Google Play, #209).
    act("about.upd", G).carried_out(),
    // «Novità» (Trello #209): every version's notes from `release-notes.json`, a page in the
    // page's place like the licences.
    link("about.news", G).carried_out(),
    info("about.emgba", G).carried_out(),
    info("about.emds", G).phase(2).carried_out(),
    info("about.emaz", G).phase(3).carried_out(),
    // The licences page (EmuDome, the cores, the other components), built from cores.lock.
    link("about.lic", G).carried_out(),
    // The log file through the system's save dialog (Android: `ACTION_CREATE_DOCUMENT`, #314).
    act("about.log", G).carried_out(),
];

/// Extra words the settings search matches, in every language, beside the entry's name and
/// description: `(key, words)`, where a key `<page>.*` covers every entry of the page
/// (design, Trello #41). Matched without case and accents, like the names.
pub static SYNONYMS: &[(&str, &[&str])] = &[
    ("video.vsync", &["tearing", "strappo", "vsync", "v-sync"]),
    ("touch.tvib", &["haptic", "aptico", "vibra"]),
    ("touch.tfree", &["touchpad", "trackpad", "stick", "d-pad"]),
    (
        "touch.tbpad",
        &["touchpad", "trackpad", "stylus", "pennino"],
    ),
    (
        "video.scale",
        &["zoom", "pixel perfect", "integer", "intero"],
    ),
    ("video.filter", &["bilineare", "bilinear", "smooth", "blur"]),
    (
        "fx.fxpick",
        &["shader", "filtro", "filter", "crt", "scanline", "lcd"],
    ),
    (
        "video.path",
        &[
            "schermo nero",
            "black screen",
            "nativo",
            "native",
            "webview",
        ],
    ),
    ("video.api", &["vulkan", "directx", "d3d", "opengl"]),
    ("general.theme", &["dark mode", "modalità scura", "oled"]),
    (
        "a11y.textsize",
        &["font", "carattere", "testo grande", "large text"],
    ),
    ("audio.vol", &["suono", "sound"]),
    ("speed.ffval", &["turbo", "avanti veloce", "fast forward"]),
    ("speed.rew", &["rewind", "indietro"]),
    (
        "perf.frameskip",
        &["lag", "scatti", "stutter", "lento", "slow"],
    ),
    ("speed.runahead", &["input lag", "ritardo", "latency"]),
    ("perf.jit", &["dynarec", "recompiler"]),
    ("pad.mod", &["hotkey", "scorciatoie", "shortcuts"]),
    ("pad.dead", &["deadzone", "drift"]),
    ("saves.slots", &["save state", "stati", "slot"]),
    ("saves.autoq", &["autosave"]),
    ("cloud.ssaves", &["sync", "sincronizzazione", "drive"]),
    (
        "video.surround",
        &["bordi", "borders", "wallpaper", "sfondo"],
    ),
    ("bios.*", &["bios", "firmware"]),
    (
        "general.lang",
        &["lingua", "language", "italiano", "english"],
    ),
];

/// The sections of each page, in display order, with their entries in order: the headings the
/// interface shows (`settings.sections.<page>.<id>`). Every entry is in exactly one section of
/// its page (tested).
pub static SECTIONS: &[Section] = &[
    Section {
        untitled: false,
        page: "video",
        id: "image",
        keys: &[
            "video.scale",
            "video.aspect",
            "video.filter",
            "video.surround",
            "video.surroundSet",
            "video.surroundImg",
            "video.surroundDim",
            "video.surroundAnim",
        ],
    },
    Section {
        untitled: false,
        page: "video",
        id: "window",
        keys: &[
            "video.fps",
            "video.window",
            "video.winsize",
            "video.vsync",
            "video.portrait",
            "video.orient",
        ],
    },
    Section {
        untitled: false,
        page: "video",
        id: "gpu",
        keys: &["video.path", "video.api"],
    },
    Section {
        untitled: false,
        page: "video",
        id: "3d",
        keys: &["video.res3d", "video.texf"],
    },
    Section {
        untitled: false,
        page: "fx",
        id: "effect",
        keys: &["fx.fxpick", "fx.fxfile"],
    },
    Section {
        untitled: false,
        page: "fx",
        id: "adjust",
        keys: &["fx.fxint", "fx.fxbright"],
    },
    Section {
        untitled: false,
        page: "screens",
        id: "layout",
        keys: &[
            "screens.cycle",
            "screens.custom",
            "screens.ratio",
            "screens.gap",
            "screens.rot",
        ],
    },
    Section {
        untitled: false,
        page: "screens",
        id: "other",
        keys: &["screens.swap", "screens.second", "screens.stereo"],
    },
    Section {
        page: "audio",
        id: "audio",
        keys: &[
            "audio.vol",
            "audio.ff",
            "audio.out",
            "audio.lat",
            "audio.mic",
        ],
        untitled: true,
    },
    Section {
        page: "speed",
        id: "speed",
        keys: &[
            "speed.spstart",
            "speed.ffmode",
            "speed.ffval",
            "speed.slow",
            "speed.rew",
            "speed.rewlen",
            "speed.runahead",
        ],
        untitled: true,
    },
    Section {
        untitled: false,
        page: "saves",
        id: "ingame",
        keys: &[
            "saves.rtc",
            "saves.rtcdays",
            "saves.rtchours",
            "saves.rtcminutes",
            "saves.rtcdate",
            "saves.backups",
            "saves.import",
        ],
    },
    Section {
        untitled: false,
        page: "saves",
        id: "quick",
        keys: &[
            "saves.slots",
            "saves.autoq",
            "saves.autokeep",
            "saves.autoexit",
            "saves.resume",
            "saves.undo",
        ],
    },
    Section {
        untitled: false,
        page: "saves",
        id: "folder",
        keys: &["saves.savedir", "saves.space"],
    },
    Section {
        untitled: false,
        page: "pad",
        id: "devices",
        keys: &["pad.dev1", "pad.dev2"],
    },
    Section {
        untitled: false,
        page: "pad",
        id: "buttons",
        keys: &["pad.ab", "pad.remap", "pad.turbo"],
    },
    Section {
        untitled: false,
        page: "pad",
        id: "shortcuts",
        keys: &[
            "pad.mod",
            "pad.combos",
            "pad.lid",
            "pad.keytable",
            "pad.ktplace",
            "pad.inputdisp",
            "pad.idplace",
            "pad.toolbar",
            "pad.tbedge",
            "pad.tblock",
            "pad.tbtools",
        ],
    },
    Section {
        untitled: false,
        page: "pad",
        id: "sticks",
        keys: &[
            "pad.dead",
            "pad.stickdpad",
            "pad.trig",
            "pad.rumble",
            "pad.gyro",
            "pad.pointer",
        ],
    },
    Section {
        untitled: false,
        page: "pad",
        id: "menus",
        keys: &["pad.confirm", "pad.repeat"],
    },
    Section {
        untitled: false,
        page: "touch",
        id: "layout",
        keys: &[
            "touch.tedit",
            "touch.tscreens",
            "touch.tport",
            "touch.tland",
            "touch.tskin",
            "touch.topac",
        ],
    },
    Section {
        untitled: false,
        page: "touch",
        id: "response",
        keys: &["touch.tvib", "touch.thapt"],
    },
    Section {
        untitled: false,
        page: "touch",
        id: "behaviour",
        keys: &[
            "touch.thide",
            "touch.tpad",
            "touch.tfree",
            "touch.tbpad",
            "touch.tlost",
        ],
    },
    Section {
        untitled: false,
        page: "general",
        id: "look",
        keys: &[
            "general.theme",
            "general.accent",
            "general.ui",
            "general.uiscale",
            "general.lang",
        ],
    },
    Section {
        untitled: false,
        page: "general",
        id: "behaviour",
        keys: &[
            "general.bgpause",
            "general.confirmdel",
            "general.start",
            "general.updates",
            "general.news",
            "general.streamer",
        ],
    },
    Section {
        untitled: false,
        page: "library",
        id: "folders",
        keys: &["library.folders", "library.scanstart", "library.watch"],
    },
    Section {
        untitled: false,
        page: "library",
        id: "view",
        keys: &[
            "library.sort",
            "library.view",
            "library.group",
            "library.versions",
            "library.hidden",
            "library.covers",
        ],
    },
    Section {
        untitled: false,
        page: "cloud",
        id: "account",
        keys: &["cloud.acct", "cloud.space", "cloud.sgames"],
    },
    Section {
        untitled: false,
        page: "cloud",
        id: "what",
        keys: &["cloud.ssaves", "cloud.squick", "cloud.ssettings"],
    },
    Section {
        untitled: false,
        page: "cloud",
        id: "when",
        keys: &[
            "cloud.spull",
            "cloud.spush",
            "cloud.speriod",
            "cloud.sbg",
            "cloud.sstart",
            "cloud.swifi",
        ],
    },
    Section {
        page: "a11y",
        id: "a11y",
        keys: &[
            "a11y.textsize",
            "a11y.motion",
            "a11y.transp",
            "a11y.cblind",
            "a11y.toggle",
        ],
        untitled: true,
    },
    Section {
        untitled: false,
        page: "presets",
        id: "ready",
        keys: &["presets.preset"],
    },
    Section {
        untitled: false,
        page: "presets",
        id: "file",
        keys: &["presets.export", "presets.importset"],
    },
    Section {
        untitled: false,
        page: "bios",
        id: "gb",
        keys: &["bios.bgb", "bios.bgbc"],
    },
    Section {
        untitled: false,
        page: "bios",
        id: "gba",
        keys: &["bios.bgba"],
    },
    Section {
        untitled: false,
        page: "bios",
        id: "nds",
        keys: &[
            "bios.bds7",
            "bios.bds9",
            "bios.bdsfw",
            "bios.bdsi7",
            "bios.bdsi9",
            "bios.bdsifw",
            "bios.bdsi",
        ],
    },
    Section {
        untitled: false,
        page: "bios",
        id: "3ds",
        keys: &["bios.b3ds"],
    },
    Section {
        untitled: false,
        page: "consoles",
        id: "gba",
        keys: &["consoles.gbacc", "consoles.gbablend", "consoles.solar"],
    },
    Section {
        untitled: false,
        page: "consoles",
        id: "gb",
        keys: &["consoles.gbmodel", "consoles.gbpal", "consoles.sgb"],
    },
    Section {
        untitled: false,
        page: "consoles",
        id: "nds",
        keys: &[
            "consoles.dsmode",
            "consoles.dsname",
            "consoles.dslang",
            "consoles.slot2",
        ],
    },
    Section {
        untitled: false,
        page: "consoles",
        id: "3ds",
        keys: &["consoles.n3dsmodel", "consoles.n3dsreg"],
    },
    Section {
        untitled: false,
        page: "advanced",
        id: "mgba",
        keys: &[
            "perf.frameskip",
            "cores.mgbabios",
            "cores.mgbaskip",
            "cores.mgbalp",
            "cores.mgbaopp",
            "cores.mgbaall",
        ],
    },
    Section {
        untitled: false,
        page: "advanced",
        id: "perf",
        keys: &["perf.jit", "perf.shcache", "perf.cpuclock"],
    },
    Section {
        untitled: false,
        page: "advanced",
        id: "melonds",
        keys: &["cores.mdsrender", "cores.mdsboot", "cores.mdsall"],
    },
    Section {
        untitled: false,
        page: "advanced",
        id: "azahar",
        keys: &["cores.azaudio", "cores.azall"],
    },
    Section {
        untitled: false,
        page: "advanced",
        id: "tools",
        keys: &[
            "adv.advon",
            "adv.framecnt",
            "adv.movies",
            "adv.cheatsearch",
            "adv.devtools",
        ],
    },
    Section {
        untitled: false,
        page: "online",
        id: "online",
        keys: &["online.wfc", "online.ra", "online.discord"],
    },
    Section {
        page: "about",
        id: "about",
        keys: &[
            "about.ver",
            "about.upd",
            "about.news",
            "about.emgba",
            "about.emds",
            "about.emaz",
            "about.lic",
            "about.log",
        ],
        untitled: true,
    },
];

#[cfg(test)]
mod tests {
    use super::{ENTRIES, PAGES};
    use crate::settings::schema::{DefaultValue, Kind, Platform};

    #[test]
    fn has_the_designs_entries_with_unique_keys_on_known_pages() {
        // The design's 155, plus five BIOS rows (Trello #89) and four game clock rows (#102);
        // `library.versions` took the place of `library.region` (#102), plus E14's
        // `touch.tlost` (#29), plus `library.view` and `saves.space` (#29), plus the Drive
        // sync's five moments in place of `cloud.sauto`, plus `general.uiscale` (#240), plus
        // `general.streamer` (#243), plus `pad.inputdisp` and `pad.idplace` (#242), plus the
        // toolbar's `pad.toolbar`, `pad.tbedge` and `pad.tblock` and `pad.tbtools` (#245), plus
        // the touchpad's `touch.tfree` and `touch.tbpad` (#244)., less `adv.inputs` (#353).
        assert_eq!(ENTRIES.len(), 187);
        for (i, entry) in ENTRIES.iter().enumerate() {
            assert!(
                ENTRIES[..i].iter().all(|other| other.key != entry.key),
                "duplicate key {}",
                entry.key
            );
            assert!(PAGES.contains(&entry.page()), "unknown page {}", entry.key);
            assert!((1..=5).contains(&entry.phase), "phase of {}", entry.key);
        }
    }

    #[test]
    fn pages_come_in_catalogue_order() {
        let order: Vec<&str> = ENTRIES.iter().fold(Vec::new(), |mut acc, entry| {
            if acc.last() != Some(&entry.page()) {
                acc.push(entry.page());
            }
            acc
        });
        assert_eq!(order, PAGES);
    }

    #[test]
    fn every_default_is_valid_for_its_kind() {
        for entry in ENTRIES {
            let value = entry.default_value();
            if entry.has_value() {
                assert!(
                    value.as_ref().is_some_and(|v| entry.accepts_value(v)),
                    "{}: invalid default {value:?}",
                    entry.key
                );
            } else {
                assert_eq!(entry.default, DefaultValue::None, "{}", entry.key);
            }
        }
    }

    #[test]
    fn theme_options_match_the_app_themes() {
        let theme = ENTRIES.iter().find(|e| e.key == "general.theme");
        let options = theme.map(|e| (e.kind, e.default));
        assert!(matches!(
            options,
            Some((
                Kind::Choice {
                    options: &["system", "dark", "black", "light"],
                    ..
                },
                DefaultValue::Text("system")
            ))
        ));
    }

    #[test]
    fn the_most_used_are_six_global_phase_one_values_for_every_device() {
        // Shown on every device; `video.scale`'s value is each device's own (Trello #196), the
        // others are synced.
        let most: Vec<&str> = ENTRIES
            .iter()
            .filter(|e| e.most_used)
            .map(|e| e.key)
            .collect();
        // Board Settings2 (T01, 17/11), in catalogue order.
        assert_eq!(
            most,
            [
                "video.scale",
                "fx.fxpick",
                "audio.vol",
                "speed.ffval",
                "saves.autoq",
                "general.theme"
            ]
        );
        for entry in ENTRIES.iter().filter(|e| e.most_used) {
            assert!(entry.has_value(), "{}", entry.key);
            assert!(entry.levels.global, "{} is shown at Global", entry.key);
            assert_eq!(entry.phase, 1, "{}", entry.key);
            assert_eq!(entry.platform, Platform::All, "{}", entry.key);
            assert_eq!(
                entry.per_device,
                entry.key == "video.scale",
                "{}",
                entry.key
            );
        }
    }
}
