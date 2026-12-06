use super::{valid_list, AbLayout, Family, PadConfig, Pos, Table, REMAPPABLE};
use crate::hotkeys::Hotkey;
use crate::input::Button;
use crate::session::Speed;
use crate::settings::Value;

fn config(values: &[(&str, Value)]) -> PadConfig {
    PadConfig::from_settings(|key| {
        values
            .iter()
            .find(|(k, _)| *k == key)
            .map(|(_, v)| v.clone())
    })
}

fn list(items: &[&str]) -> Value {
    Value::List(items.iter().map(|s| (*s).to_owned()).collect())
}

fn mask(buttons: &[Button]) -> u16 {
    buttons.iter().fold(0, |m, b| m | b.bit())
}

#[test]
fn the_vibration_row_is_a_percent_with_the_catalogue_default() {
    assert_eq!(PadConfig::default().rumble, 70);
    assert_eq!(config(&[("pad.rumble", Value::Int(0))]).rumble, 0);
    assert_eq!(config(&[("pad.rumble", Value::Int(40))]).rumble, 40);
    // A value out of range is clamped, one of the wrong kind is the default.
    assert_eq!(config(&[("pad.rumble", Value::Int(500))]).rumble, 100);
    assert_eq!(config(&[("pad.rumble", Value::Bool(true))]).rumble, 70);
}

#[test]
fn ids_round_trip() {
    for p in Pos::ALL {
        assert_eq!(Pos::from_id(p.id()), Some(p));
        assert_eq!(Pos::of_button(p.button()), p);
    }
    for f in Family::ALL {
        assert_eq!(Family::from_id(f.id()), Some(f));
    }
}

#[test]
fn by_default_a_controller_is_positional() {
    let map = PadConfig::default().pad_map(Family::Xbox);
    // The right face button is the game's A, the bottom one its B.
    assert_eq!(map.apply(Pos::East.bit()), Button::A.bit());
    assert_eq!(map.apply(Pos::South.bit()), Button::B.bit());
    assert_eq!(map.apply(Pos::North.bit()), Button::X.bit());
    assert_eq!(map.apply(Pos::West.bit()), Button::Y.bit());
    assert_eq!(map.apply(Pos::L2.bit()), Button::L2.bit());
    assert_eq!(map.apply(Pos::R3.bit()), Button::R3.bit());
}

#[test]
fn printed_layout_swaps_the_faces_only_on_pads_without_nintendo_letters() {
    let c = config(&[("pad.ab", Value::Text("printed".into()))]);
    assert_eq!(c.layout, AbLayout::Printed);
    let xbox = c.pad_map(Family::Xbox);
    assert_eq!(xbox.apply(Pos::South.bit()), Button::A.bit());
    assert_eq!(xbox.apply(Pos::East.bit()), Button::B.bit());
    assert_eq!(xbox.apply(Pos::West.bit()), Button::X.bit());
    assert_eq!(xbox.apply(Pos::North.bit()), Button::Y.bit());
    let switch = c.pad_map(Family::Switch);
    assert_eq!(switch.apply(Pos::East.bit()), Button::A.bit());
}

#[test]
fn a_remap_override_applies_to_its_family_only() {
    let c = config(&[(
        "pad.remap",
        list(&["xbox:a=south", "xbox:b=east", "switch:l=r1"]),
    )]);
    let xbox = c.pad_map(Family::Xbox);
    assert_eq!(xbox.apply(Pos::South.bit()), Button::A.bit());
    assert_eq!(xbox.apply(Pos::East.bit()), Button::B.bit());
    let ps = c.pad_map(Family::PlayStation);
    assert_eq!(ps.apply(Pos::East.bit()), Button::A.bit());
    // Switch: L and R both on R1 (the interface offers the swap; the engine keeps both).
    let switch = c.pad_map(Family::Switch);
    assert_eq!(switch.apply(Pos::R1.bit()), mask(&[Button::L, Button::R]));
    assert_eq!(switch.apply(Pos::L1.bit()), 0);
}

#[test]
fn none_leaves_a_game_button_without_a_source() {
    let c = config(&[("pad.remap", list(&["generic:select=none"]))]);
    let table = c.remap_table(Family::Generic);
    let select = table.iter().find(|(b, _, _)| *b == Button::Select).unwrap();
    assert_eq!(select.1, None);
    assert!(select.2);
    assert_eq!(c.pad_map(Family::Generic).apply(Pos::Back.bit()), 0);
}

#[test]
fn an_override_equal_to_the_default_is_not_a_change() {
    let c = config(&[("pad.remap", list(&["xbox:a=east"]))]);
    let table = c.remap_table(Family::Xbox);
    assert!(table.iter().all(|(_, _, changed)| !changed));
}

#[test]
fn the_keyboard_table_has_the_design_keys_and_overrides() {
    let c = config(&[("pad.remap", list(&["keyboard:start=Space"]))]);
    let table = c.remap_table(Family::Keyboard);
    assert_eq!(table.len(), REMAPPABLE.len());
    let get = |b: Button| table.iter().find(|(x, _, _)| *x == b).unwrap().clone();
    assert_eq!(get(Button::A).1.as_deref(), Some("KeyX"));
    assert_eq!(
        get(Button::Start),
        (Button::Start, Some("Space".into()), true)
    );
}

#[test]
fn invalid_lists_are_refused() {
    let ok = |items: &[&str], table| {
        valid_list(
            table,
            &items.iter().map(|s| (*s).to_owned()).collect::<Vec<_>>(),
        )
    };
    assert!(ok(&["xbox:a=south", "keyboard:a=KeyJ"], Table::Remap));
    assert!(ok(&[], Table::Remap));
    assert!(!ok(&["xbox:a=KeyJ"], Table::Remap), "a key on a controller");
    assert!(!ok(&["keyboard:a=Key J"], Table::Remap), "not a key code");
    assert!(
        !ok(&["xbox:l3=south"], Table::Remap),
        "L3 is not remappable"
    );
    assert!(!ok(&["gamecube:a=south"], Table::Remap), "unknown family");
    assert!(
        !ok(&["xbox:a=south", "xbox:a=east"], Table::Remap),
        "same button twice"
    );
    assert!(ok(&["save=north", "pause=none"], Table::Combos));
    assert!(!ok(&["save=north", "save=south"], Table::Combos));
    // Reserved rows are hotkeys like the others (`rewind`); an unknown id is refused.
    assert!(ok(&["rewind=l2"], Table::Combos));
    assert!(!ok(&["turbo=l2"], Table::Combos));
}

#[test]
fn invalid_items_in_a_stored_list_are_ignored() {
    let c = config(&[("pad.remap", list(&["xbox:a=nope", "xbox:b=north"]))]);
    assert_eq!(c.remap, vec!["xbox:b=north".to_owned()]);
}

#[test]
fn combos_follow_the_modifier_and_the_overrides() {
    let c = config(&[
        ("pad.mod", Value::Text("select".into())),
        ("pad.combos", list(&["save=north", "fps=none"])),
    ]);
    let b = c.bindings();
    assert_eq!(b.modifier, Button::Select);
    assert!(b.combos.contains(&(Button::X, Hotkey::SaveState)));
    assert!(!b.combos.iter().any(|(_, h)| *h == Hotkey::FpsOverlay));
    // Untouched combos keep their default.
    assert!(b.combos.contains(&(Button::L, Hotkey::LoadState)));
}

#[test]
fn a_combo_on_the_modifier_itself_is_dropped() {
    let c = config(&[
        ("pad.mod", Value::Text("r3".into())),
        ("pad.combos", list(&["pause=r3"])),
    ]);
    assert!(!c.bindings().combos.iter().any(|(_, h)| *h == Hotkey::Pause));
}

#[test]
fn the_lid_has_no_combo_on_quick_menu_only() {
    let lid = |c: &PadConfig| {
        c.bindings()
            .combos
            .iter()
            .find(|(_, h)| *h == Hotkey::Lid)
            .map(|(b, _)| *b)
    };
    assert_eq!(lid(&PadConfig::default()), Some(Button::Select));
    let menu_only = config(&[("pad.lid", Value::Text("menu_only".into()))]);
    assert_eq!(lid(&menu_only), None);
    assert!(menu_only.combo_table().contains(&(Hotkey::Lid, None)));
    // Even a remapped lid combo.
    let remapped = config(&[
        ("pad.lid", Value::Text("menu_only".into())),
        ("pad.combos", list(&["lid=north"])),
    ]);
    assert_eq!(lid(&remapped), None);
}

#[test]
fn the_default_bindings_are_the_routers_defaults() {
    assert_eq!(
        PadConfig::default().bindings(),
        crate::hotkeys::Bindings::default()
    );
}

#[test]
fn confirm_and_repeat_come_from_the_settings() {
    let c = config(&[
        ("pad.confirm", Value::Text("bottom".into())),
        ("pad.repeat", Value::Text("fast".into())),
    ]);
    let b = c.bindings();
    assert_eq!(b.confirm, Button::B);
    assert!(b.repeat_delay < crate::hotkeys::REPEAT_DELAY);
}

#[test]
fn the_stick_respects_the_dead_zone_and_the_threshold() {
    let c = config(&[
        ("pad.dead", Value::Int(20)),
        ("pad.stickdpad", Value::Int(50)),
    ]);
    let full = 32767;
    assert_eq!(c.stick_dpad_mask(0, 0), 0);
    assert_eq!(c.stick_dpad_mask(full / 2 + 400, 0), Button::Right.bit());
    assert_eq!(c.stick_dpad_mask(full / 2 - 400, 0), 0);
    assert_eq!(c.stick_dpad_mask(0, -full), Button::Up.bit());
    assert_eq!(
        c.stick_dpad_mask(full, full),
        mask(&[Button::Right, Button::Down])
    );
    // A threshold inside the dead zone: the dead zone wins.
    let low = config(&[
        ("pad.dead", Value::Int(30)),
        ("pad.stickdpad", Value::Int(10)),
    ]);
    assert_eq!(low.stick_dpad_mask(full / 4, 0), 0);
    assert_eq!(low.stick_dpad_mask(full / 2, 0), Button::Right.bit());
}

#[test]
fn a_stick_direction_on_stays_on_until_it_falls_under_the_threshold_by_a_margin() {
    let c = config(&[
        ("pad.dead", Value::Int(15)),
        ("pad.stickdpad", Value::Int(50)),
    ]);
    let full = 32767_i32;
    let at = |pct: i32| i16::try_from(full * pct / 100).unwrap_or(i16::MAX);
    let right = Button::Right.bit();
    // A stick resting at the threshold, read at every poll: 51%, 49%, 51%, 49%...
    let mut held = 0;
    let mut presses = 0;
    for pct in [51, 49, 51, 49, 51, 49] {
        let now = c.stick_dpad_held(at(pct), 0, held);
        if now & !held & right != 0 {
            presses += 1;
        }
        held = now;
    }
    assert_eq!(presses, 1, "one press, not one per crossing");
    assert_eq!(held, right);
    // It goes off under 50% - the margin (40%), and needs 50% again to come back.
    assert_eq!(c.stick_dpad_held(at(41), 0, right), right);
    assert_eq!(c.stick_dpad_held(at(39), 0, right), 0);
    assert_eq!(c.stick_dpad_held(at(45), 0, 0), 0);
    // Another direction is not held up by the one that was on.
    assert_eq!(c.stick_dpad_held(at(45), at(-45), right), right);
    // Inside the dead zone everything is off, whatever was on.
    assert_eq!(c.stick_dpad_held(at(5), 0, right), 0);
    // The margin never reaches under the dead zone.
    let wide = config(&[
        ("pad.dead", Value::Int(45)),
        ("pad.stickdpad", Value::Int(50)),
    ]);
    assert_eq!(wide.stick_dpad_held(at(46), 0, right), right);
    assert_eq!(wide.stick_dpad_held(at(44), 0, right), 0);
}

#[test]
fn the_trigger_threshold_is_a_share_of_the_travel() {
    let c = config(&[("pad.trig", Value::Int(50))]);
    assert_eq!(c.trigger_threshold(), 16383);
    let wrong = config(&[("pad.trig", Value::Text("x".into()))]);
    assert_eq!(wrong.trigger, 50);
}

#[test]
fn fast_forward_and_slow_motion_follow_the_speed_settings() {
    // Defaults of `speed.ffval` (4×) and `speed.slow` (0.5×).
    let default = config(&[]);
    assert_eq!(default.fast_forward, Speed::Factor(4.0));
    assert_eq!(default.slow_motion, Speed::Factor(0.5));
    let set = config(&[
        ("speed.ffval", Value::Text("max".into())),
        ("speed.slow", Value::Text("0.25".into())),
    ]);
    assert_eq!(set.fast_forward, Speed::Max);
    assert_eq!(set.slow_motion, Speed::Factor(0.25));
    let three = config(&[("speed.ffval", Value::Text("3".into()))]);
    assert_eq!(three.fast_forward, Speed::Factor(3.0));
}

#[test]
fn a_speed_value_out_of_place_falls_back_to_the_default() {
    let odd = config(&[
        ("speed.ffval", Value::Text("fast".into())),
        ("speed.slow", Value::Text("0".into())),
    ]);
    assert_eq!(odd.fast_forward, Speed::Factor(4.0));
    assert_eq!(odd.slow_motion, Speed::Factor(0.5));
    assert_eq!(Speed::from_option("max"), Some(Speed::Max));
    assert_eq!(Speed::from_option("0.75"), Some(Speed::Factor(0.75)));
    assert_eq!(Speed::from_option("-2"), None);
    assert_eq!(Speed::from_option("NaN"), None);
}

#[test]
fn rewind_toggles_only_with_the_accessibility_setting() {
    assert!(!config(&[]).hold_toggle);
    assert!(config(&[("a11y.toggle", Value::Bool(true))]).hold_toggle);
    assert!(!config(&[("a11y.toggle", Value::Text("yes".into()))]).hold_toggle);
}

#[test]
fn backspace_is_rewind_and_select_moved_to_the_right_shift() {
    assert_eq!(super::default_key(Button::Select), Some("ShiftRight"));
    assert!(super::KEYBOARD_DEFAULTS
        .iter()
        .all(|(_, key)| *key != "Backspace"));
}

#[test]
fn every_speed_option_is_a_speed() {
    use crate::settings::keys::{SPEED_FF, SPEED_SLOW, SPEED_START};
    use crate::settings::Kind;
    for key in [SPEED_FF, SPEED_SLOW, SPEED_START] {
        let Kind::Choice { options, .. } = key.entry().kind else {
            panic!("{} is a choice", key.as_str());
        };
        for id in options {
            assert!(Speed::from_option(id).is_some(), "{}: {id}", key.as_str());
        }
    }
}

#[test]
fn the_speed_at_start_is_its_setting_or_the_default() {
    use crate::settings::keys::{Reader, SPEED_START};
    let at = |v: Option<&str>| {
        let settings = Reader::new(|_| v.map(|v| Value::Text(v.into())));
        super::speed_setting(&settings, SPEED_START)
    };
    assert_eq!(at(None), Speed::Factor(1.0));
    assert_eq!(at(Some("0.5")), Speed::Factor(0.5));
    assert_eq!(at(Some("2")), Speed::Factor(2.0));
    assert_eq!(at(Some("fast")), Speed::Factor(1.0));
}

#[test]
fn the_defaults_come_from_the_catalogue() {
    let c = PadConfig::default();
    assert_eq!(c.dead_zone, 15);
    assert_eq!(c.stick_dpad, 50);
    assert_eq!(c.trigger, 50);
    assert_eq!(c.repeat, "normal");
    assert_eq!(c.modifier, Pos::of_button(crate::hotkeys::DEFAULT_MODIFIER));
    assert_eq!(c.fast_forward, Speed::Factor(4.0));
    assert_eq!(c.slow_motion, Speed::Factor(0.5));
    assert!(!c.hold_toggle);
}

#[test]
fn a_console_lists_only_the_buttons_its_games_use() {
    use crate::console::ConsoleId;
    let of = |console| super::console_buttons(console);
    let basic = [
        Button::A,
        Button::B,
        Button::Start,
        Button::Select,
        Button::Up,
        Button::Down,
        Button::Left,
        Button::Right,
    ];
    for console in [ConsoleId::Gb, ConsoleId::Gbc] {
        assert_eq!(of(console), basic);
    }
    let gba = of(ConsoleId::Gba);
    assert_eq!(gba.len(), basic.len() + 2);
    assert!(gba.contains(&Button::L) && gba.contains(&Button::R));
    assert!(!gba.contains(&Button::X) && !gba.contains(&Button::L2));
    let nds = of(ConsoleId::Nds);
    assert!(nds.contains(&Button::X) && nds.contains(&Button::Y));
    assert!(!nds.contains(&Button::L2) && !nds.contains(&Button::R2));
    // The 3DS has every remappable button, in the remap table's order.
    assert_eq!(of(ConsoleId::N3ds), REMAPPABLE);
    for console in ConsoleId::ALL {
        assert!(of(console).iter().all(|b| REMAPPABLE.contains(b)));
    }
}
