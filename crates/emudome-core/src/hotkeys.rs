//! Controller routing: what the pad's buttons do at each poll.
//!
//! The same buttons mean three different things depending on the moment:
//!
//! - **in game**, they are the RetroPad the core reads;
//! - **with the modifier held** (L3 by default), they are combos ("hotkeys") for the shell:
//!   quick save, slots, speed, FPS overlay, pause, quick menu;
//! - **when the interface has the input** (quick menu open, or no game running), the d-pad
//!   and A/B move the focus in the interface instead of reaching the game.
//!
//! [`Router::step`] decides it as a pure function of (previous state, buttons now, time),
//! so it is tested without SDL or a window. The shell reads the pads, calls `step` and
//! dispatches the [`Action`]s; the game gets [`Routed::game_mask`].
//!
//! The router works on **positions**, not on what the game sees: every bit is the RetroPad
//! button that sits at that place on a Nintendo pad (A = right face button, B = bottom one,
//! see [`crate::bindings::Pos`]). Combos and menu navigation therefore never move when the
//! game's buttons are remapped; the shell turns [`Routed::game_mask`] into the game's buttons
//! with each pad's [`crate::bindings::PadMap`].
//!
//! The default combo table is [`DEFAULT_COMBOS`] with the modifier [`DEFAULT_MODIFIER`];
//! the settings (`pad.combos`, `pad.mod`, `pad.confirm`, `pad.repeat`) build other
//! [`Bindings`] through [`crate::bindings::PadConfig`].

use std::time::{Duration, Instant};

use ts_rs::TS;

use crate::input::Button;

/// A held direction repeats its navigation step after this delay...
pub const REPEAT_DELAY: Duration = Duration::from_millis(400);
/// ...and then every this often, while it stays held.
pub const REPEAT_INTERVAL: Duration = Duration::from_millis(120);

/// One navigation step for the interface (payload of `emu://nav`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(rename = "NavAction")]
pub enum Nav {
    Up,
    Down,
    Left,
    Right,
    Confirm,
    Back,
    /// L1: the previous tab (TV mode's sections, a screen's tabs).
    Prev,
    /// R1: the next tab.
    Next,
    /// L2: the previous level of a scope bar (Settings: «Tutti i giochi», a console, the game).
    /// In the interface only: in game L2 is Rewind.
    #[serde(rename = "prevLevel")]
    PrevLevel,
    /// R2: the next level. In game R2 is the held fast forward.
    #[serde(rename = "nextLevel")]
    NextLevel,
    /// X: the focused item's other actions (a cover's game details, like a right click).
    More,
    /// Select: a screen's own toggle (the C09 screens editor folds its panel).
    Select,
    /// Start: the focused item's other actions («…»), or the page its row opens (TV's «Vai alla
    /// pagina»). In the interface only: in game Start is the game's button, and L3 + Start the
    /// quick menu.
    Start,
    /// Guide / Home while the interface reads the buttons itself ([`Router::listen`]: a button's
    /// capture, the button test), its way out. Anywhere else Home opens or closes the quick menu.
    Home,
    /// Y: open the search (X01, the shell's palette over games, actions and settings). In the
    /// interface only: in game Y is the game's button, and L3 + Y swaps the screens.
    Search,
    /// The right stick pushed past `pad.stickdpad`, one step per direction, repeating like the
    /// d-pad: a screen's second pair of arrows (the C09 editor resizes a screen with it).
    #[serde(rename = "stickUp")]
    StickUp,
    #[serde(rename = "stickDown")]
    StickDown,
    #[serde(rename = "stickLeft")]
    StickLeft,
    #[serde(rename = "stickRight")]
    StickRight,
}

impl Nav {
    fn repeats(self) -> bool {
        match self {
            Nav::Up
            | Nav::Down
            | Nav::Left
            | Nav::Right
            | Nav::StickUp
            | Nav::StickDown
            | Nav::StickLeft
            | Nav::StickRight => true,
            Nav::Confirm
            | Nav::Back
            | Nav::Prev
            | Nav::Next
            | Nav::PrevLevel
            | Nav::NextLevel
            | Nav::More
            | Nav::Select
            | Nav::Start
            | Nav::Home
            | Nav::Search => false,
        }
    }
}

/// Buttons that navigate the interface while it has the input, confirm and back aside
/// (they follow [`Bindings::confirm`]).
const NAV_BUTTONS: &[(Button, Nav)] = &[
    (Button::Up, Nav::Up),
    (Button::Down, Nav::Down),
    (Button::Left, Nav::Left),
    (Button::Right, Nav::Right),
    (Button::L, Nav::Prev),
    (Button::R, Nav::Next),
    (Button::L2, Nav::PrevLevel),
    (Button::R2, Nav::NextLevel),
    (Button::X, Nav::More),
    (Button::Select, Nav::Select),
    (Button::Start, Nav::Start),
    (Button::Y, Nav::Search),
];

/// The right stick's directions while the interface has the input ([`PadInput::stick`], as
/// d-pad bits).
const STICK_NAV: &[(Button, Nav)] = &[
    (Button::Up, Nav::StickUp),
    (Button::Down, Nav::StickDown),
    (Button::Left, Nav::StickLeft),
    (Button::Right, Nav::StickRight),
];

/// What a repeating step is held by: a button (the d-pad, the left stick folded in) or a
/// direction of the right stick.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Held {
    Button(Button),
    Stick(Button),
}

impl Held {
    fn still(self, input: &PadInput) -> bool {
        match self {
            Held::Button(b) => input.buttons & b.bit() != 0,
            Held::Stick(b) => input.stick & b.bit() != 0,
        }
    }
}

/// A shell feature reachable from the controller.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Hotkey {
    /// Open or close the quick menu.
    ToggleMenu,
    /// Save to the current slot.
    SaveState,
    /// Load from the current slot.
    LoadState,
    NextSlot,
    PreviousSlot,
    /// Fast forward while the button stays held: a [`Action::Release`] follows.
    FastForwardHold,
    FastForwardToggle,
    /// Slow motion (`speed.slow`) on/off.
    SlowMotionToggle,
    /// Rewind while the button stays held (with `a11y.toggle`, on at one press and off at the
    /// next: the shell decides, the router always sends press and release).
    Rewind,
    /// Pause on/off, without opening the menu.
    Pause,
    /// Take a screenshot (PNG next to the saves).
    Screenshot,
    /// FPS overlay on/off.
    FpsOverlay,
    /// Swap the two screens ([`Status::DualScreen`]). A hold: the router sends press and release,
    /// the shell decides (`screens.swap`: toggled at each press, or swapped while held).
    SwapScreens,
    /// Next screen layout ([`Status::DualScreen`]).
    NextLayout,
    /// Close / open the lid, also from the quick menu ([`Status::DualScreen`]).
    Lid,
    /// The game hears the microphone while it is held (#419): the shell presses the core's own
    /// microphone button ([`crate::core_profile::CoreProfile::mic_button`], melonDS DS's L3). A
    /// [`Status::DualScreen`] row that acts on DS games only: the 3DS core hears its microphone
    /// without a button. No default combo: every position already has one ([`DEFAULT_COMBOS`]).
    Microphone,
}

/// Whether a hotkey does something yet. TypeScript: `HotkeyStatus` (generated).
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "HotkeyStatus")]
pub enum Status {
    /// It works.
    Active,
    /// Its feature does not exist yet: the combo is listed and reserved, and does nothing.
    Later,
    /// It works with Nintendo DS and 3DS games only (Trello #28): with any other game it does
    /// nothing.
    DualScreen,
}

impl Hotkey {
    /// Every hotkey, in the order of the shortcut lists (C01, C03; the G12 overlay later).
    pub const ALL: [Hotkey; 16] = [
        Hotkey::ToggleMenu,
        Hotkey::SaveState,
        Hotkey::LoadState,
        Hotkey::NextSlot,
        Hotkey::PreviousSlot,
        Hotkey::FastForwardHold,
        Hotkey::FastForwardToggle,
        Hotkey::SlowMotionToggle,
        Hotkey::Rewind,
        Hotkey::Pause,
        Hotkey::Screenshot,
        Hotkey::FpsOverlay,
        Hotkey::SwapScreens,
        Hotkey::NextLayout,
        Hotkey::Lid,
        Hotkey::Microphone,
    ];

    /// The stable id in `pad.combos` values and in the interface (`controls.hotkey.<id>`).
    pub fn id(self) -> &'static str {
        match self {
            Hotkey::ToggleMenu => "menu",
            Hotkey::SaveState => "save",
            Hotkey::LoadState => "load",
            Hotkey::NextSlot => "next_slot",
            Hotkey::PreviousSlot => "prev_slot",
            Hotkey::FastForwardHold => "ff_hold",
            Hotkey::FastForwardToggle => "ff_toggle",
            Hotkey::SlowMotionToggle => "slow",
            Hotkey::Rewind => "rewind",
            Hotkey::Pause => "pause",
            Hotkey::Screenshot => "screenshot",
            Hotkey::FpsOverlay => "fps",
            Hotkey::SwapScreens => "swap",
            Hotkey::NextLayout => "layout",
            Hotkey::Lid => "lid",
            Hotkey::Microphone => "mic",
        }
    }

    pub fn from_id(id: &str) -> Option<Hotkey> {
        Hotkey::ALL.into_iter().find(|h| h.id() == id)
    }

    /// Whether the hotkey does something yet. The router never fires the [`Status::Later`] ones.
    pub fn status(self) -> Status {
        match self {
            Hotkey::ToggleMenu
            | Hotkey::SaveState
            | Hotkey::LoadState
            | Hotkey::NextSlot
            | Hotkey::PreviousSlot
            | Hotkey::FastForwardHold
            | Hotkey::FastForwardToggle
            | Hotkey::SlowMotionToggle
            | Hotkey::Pause
            | Hotkey::FpsOverlay
            | Hotkey::Rewind
            | Hotkey::Screenshot => Status::Active,
            Hotkey::SwapScreens | Hotkey::NextLayout | Hotkey::Lid | Hotkey::Microphone => {
                Status::DualScreen
            }
        }
    }

    /// Listed among «Scorciatoie da ricordare» (C01, board Controlli2): every hotkey but the
    /// screen layout, which only C03 lists. The previous / next slot pair is one line there.
    pub fn to_remember(self) -> bool {
        self != Hotkey::NextLayout
    }

    /// Whether the action lasts while the button is held (and then gets a release).
    pub fn is_hold(self) -> bool {
        match self {
            Hotkey::FastForwardHold | Hotkey::Rewind | Hotkey::SwapScreens | Hotkey::Microphone => {
                true
            }
            Hotkey::ToggleMenu
            | Hotkey::SaveState
            | Hotkey::LoadState
            | Hotkey::NextSlot
            | Hotkey::PreviousSlot
            | Hotkey::FastForwardToggle
            | Hotkey::SlowMotionToggle
            | Hotkey::Pause
            | Hotkey::Screenshot
            | Hotkey::FpsOverlay
            | Hotkey::NextLayout
            | Hotkey::Lid => false,
        }
    }

    /// Whether it works while the interface has the input. Only the menu toggle does:
    /// the other combos act on the running game.
    fn works_in_ui(self) -> bool {
        self == Hotkey::ToggleMenu
    }
}

/// The combo modifier: held, it turns the other buttons into hotkeys.
/// L3 because GBA, NDS and 3DS games never use a stick click (docs/combo-tasti.md).
pub const DEFAULT_MODIFIER: Button = Button::L3;

/// Default combos, modifier + button → action, in [`Hotkey::ALL`] order, every hotkey but
/// [`Hotkey::Microphone`], which has none: the 15 other positions all have one (the user gives it
/// one in C03, `pad.combos`; the keyboard has M). Each fires once per
/// press of the button; the rows whose [`Hotkey::status`] is [`Status::Later`] are reserved and
/// do nothing ([`Status::DualScreen`] ones act on DS and 3DS games only). The Guide button alone also toggles the menu (it is not a RetroPad button, see
/// [`PadInput`]). Fullscreen has no combo: keyboard F11 and the quick menu only.
pub const DEFAULT_COMBOS: &[(Button, Hotkey)] = &[
    // Fallback for when Steam or the Xbox Game Bar take the Guide button.
    (Button::Start, Hotkey::ToggleMenu),
    (Button::R, Hotkey::SaveState),
    (Button::L, Hotkey::LoadState),
    (Button::Right, Hotkey::NextSlot),
    (Button::Left, Hotkey::PreviousSlot),
    (Button::R2, Hotkey::FastForwardHold),
    (Button::Up, Hotkey::FastForwardToggle),
    (Button::Down, Hotkey::SlowMotionToggle),
    (Button::L2, Hotkey::Rewind),
    (Button::A, Hotkey::Pause),
    (Button::B, Hotkey::Screenshot),
    (Button::X, Hotkey::FpsOverlay),
    (Button::Y, Hotkey::SwapScreens),
    (Button::R3, Hotkey::NextLayout),
    (Button::Select, Hotkey::Lid),
];

/// The quick save slots the current slot moves through (L3 + d-pad left / right, keyboard
/// F2 / F3), wrapping around.
pub const FIRST_SLOT: u8 = 1;
pub const LAST_SLOT: u8 = 9;

/// The current slot after one step (`forward`: next, else previous), wrapping between
/// [`FIRST_SLOT`] and [`LAST_SLOT`]. From a slot out of that range the next is the first and
/// the previous the last.
pub fn step_slot(slot: u8, forward: bool) -> u8 {
    let in_range = (FIRST_SLOT..=LAST_SLOT).contains(&slot);
    match (forward, in_range) {
        (true, true) if slot < LAST_SLOT => slot + 1,
        (false, true) if slot > FIRST_SLOT => slot - 1,
        (true, true | false) => FIRST_SLOT,
        (false, true | false) => LAST_SLOT,
    }
}

/// The controller bindings the router follows, built from the settings by
/// [`crate::bindings::PadConfig::bindings`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Bindings {
    pub modifier: Button,
    pub combos: Vec<(Button, Hotkey)>,
    /// The position that confirms in the menus (`pad.confirm`): [`Button::A`] (right, like
    /// Nintendo) or [`Button::B`] (bottom, like Xbox). The other one goes back.
    pub confirm: Button,
    /// Menu key repeat (`pad.repeat`): first repeat after `repeat_delay`, then every
    /// `repeat_interval`.
    pub repeat_delay: Duration,
    pub repeat_interval: Duration,
}

impl Default for Bindings {
    fn default() -> Self {
        Self {
            modifier: DEFAULT_MODIFIER,
            combos: DEFAULT_COMBOS.to_vec(),
            confirm: Button::A,
            repeat_delay: REPEAT_DELAY,
            repeat_interval: REPEAT_INTERVAL,
        }
    }
}

impl Bindings {
    /// The navigation step of a position while the interface has the input.
    fn nav(&self, button: Button) -> Option<Nav> {
        if button == self.confirm {
            return Some(Nav::Confirm);
        }
        let back = if self.confirm == Button::B {
            Button::A
        } else {
            Button::B
        };
        if button == back {
            return Some(Nav::Back);
        }
        NAV_BUTTONS
            .iter()
            .find(|(b, _)| *b == button)
            .map(|(_, nav)| *nav)
    }
}

/// The controllers read at one poll, all pads merged.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct PadInput {
    /// RetroPad mask ([`Button::bit`]), triggers and stick directions already folded in.
    pub buttons: u16,
    /// The Guide / Home button.
    pub guide: bool,
    /// The right stick past `pad.stickdpad`, as d-pad bits ([`Button::Up`]…): steps of its own
    /// for the interface ([`Nav::StickUp`]…), nothing for the game (the core reads the stick
    /// itself, as an analog).
    pub stick: u16,
}

/// Something the shell has to do.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Action {
    Press(Hotkey),
    /// End of a hold hotkey ([`Hotkey::is_hold`]): its button was released.
    Release(Hotkey),
    /// A navigation step, at the press of its button.
    Nav(Nav),
    /// The same step again while its direction stays held (`pad.repeat`): the interface takes it
    /// where a step moves along a list, and drops it where one step is a whole menu (the
    /// sections' bar, a value changed in place).
    NavRepeat(Nav),
}

/// Result of one [`Router::step`].
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Routed {
    /// What the core sees from the controllers.
    pub game_mask: u16,
    /// The game has the controllers' input (no menu, no combo modifier held): the analog sticks
    /// reach the core only then, centred otherwise.
    pub game_has_input: bool,
    pub actions: Vec<Action>,
}

/// The routing state between two polls.
#[derive(Debug, Default)]
pub struct Router {
    bindings: Bindings,
    prev: PadInput,
    /// Buttons kept away from the game until released: those used in a combo, and those
    /// held when the input moved between game and interface (the A that confirmed
    /// "Resume" must not reach the game).
    suppressed: u16,
    /// Hold hotkeys in progress, with their button.
    holds: Vec<(Button, Hotkey)>,
    /// The held direction, and when it fires again.
    repeat: Option<(Held, Nav, Instant)>,
    ui_had_input: bool,
}

impl Router {
    pub fn new(bindings: Bindings) -> Self {
        Self {
            bindings,
            ..Self::default()
        }
    }

    /// New bindings from the settings; the routing state carries on.
    pub fn set_bindings(&mut self, bindings: Bindings) {
        self.bindings = bindings;
    }

    /// A poll the router must not act on (a controller is being set up): nothing fires, the game
    /// gets nothing, and the buttons held now stay away from the game and from the menu until
    /// released, so the button just assigned does not also click.
    pub fn absorb(&mut self, input: PadInput) {
        self.suppressed |= input.buttons;
        self.repeat = None;
        self.prev = input;
    }

    /// [`Router::absorb`] while the interface reads the buttons itself (a button's capture, the
    /// button test): Guide / Home alone still reaches it, as [`Nav::Home`] at its press (no button
    /// that can be assigned or tried is left to get out with). It opens no quick menu meanwhile,
    /// nor at its release once the interface stops listening.
    pub fn listen(&mut self, input: PadInput) -> Vec<Action> {
        let home = input.guide && !self.prev.guide;
        self.absorb(input);
        home.then_some(Action::Nav(Nav::Home)).into_iter().collect()
    }

    /// Routes one poll. `ui_has_input` is true while the interface takes the controller
    /// (quick menu open, or no game running).
    pub fn step(&mut self, input: PadInput, ui_has_input: bool, now: Instant) -> Routed {
        let held = input.buttons;
        let pressed = held & !self.prev.buttons;
        let modifier = self.bindings.modifier.bit();
        let modifier_held = held & modifier != 0;
        let mut actions = Vec::new();

        self.suppressed &= held;
        if ui_has_input != self.ui_had_input {
            self.suppressed |= held;
            self.repeat = None;
            self.ui_had_input = ui_has_input;
        }

        // Hold hotkeys end when their button is released, whatever else happens.
        self.holds.retain(|(button, hotkey)| {
            let still = held & button.bit() != 0;
            if !still {
                actions.push(Action::Release(*hotkey));
            }
            still
        });

        if input.guide && !self.prev.guide {
            actions.push(Action::Press(Hotkey::ToggleMenu));
        }

        if modifier_held {
            for &(button, hotkey) in &self.bindings.combos {
                // A reserved row (feature still to come) does nothing: its button only stays
                // away from the game, like any button held with the modifier.
                let reserved = hotkey.status() == Status::Later;
                if pressed & button.bit() == 0
                    || reserved
                    || (ui_has_input && !hotkey.works_in_ui())
                {
                    continue;
                }
                actions.push(Action::Press(hotkey));
                if hotkey.is_hold() {
                    self.holds.push((button, hotkey));
                }
            }
            // Whatever is held with the modifier stays away from the game until released.
            self.suppressed |= held & !modifier;
            self.repeat = None;
        } else if ui_has_input {
            // A button absorbed during a capture does not navigate until released.
            let pressed = pressed & !self.suppressed;
            for button in Button::ALL {
                let Some(nav) = self.bindings.nav(button) else {
                    continue;
                };
                if pressed & button.bit() != 0 {
                    actions.push(Action::Nav(nav));
                    if nav.repeats() {
                        self.repeat =
                            Some((Held::Button(button), nav, now + self.bindings.repeat_delay));
                    }
                }
            }
            let stick_pushed = input.stick & !self.prev.stick;
            for &(direction, nav) in STICK_NAV {
                if stick_pushed & direction.bit() != 0 {
                    actions.push(Action::Nav(nav));
                    self.repeat = Some((
                        Held::Stick(direction),
                        nav,
                        now + self.bindings.repeat_delay,
                    ));
                }
            }
            if let Some((source, nav, next)) = self.repeat {
                if !source.still(&input) {
                    self.repeat = None;
                } else if now >= next {
                    actions.push(Action::NavRepeat(nav));
                    // A late poll does not fire a burst to catch up.
                    let on_time = next + self.bindings.repeat_interval;
                    let after = if on_time > now {
                        on_time
                    } else {
                        now + self.bindings.repeat_interval
                    };
                    self.repeat = Some((source, nav, after));
                }
            }
        }

        self.prev = input;
        let game_has_input = !(ui_has_input || modifier_held);
        let game_mask = if game_has_input {
            held & !self.suppressed & !modifier
        } else {
            0
        };
        Routed {
            game_mask,
            game_has_input,
            actions,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{
        step_slot, Action, Bindings, Hotkey, Nav, PadInput, Router, Status, DEFAULT_COMBOS,
        FIRST_SLOT, LAST_SLOT, REPEAT_DELAY, REPEAT_INTERVAL,
    };
    use crate::input::Button;
    use std::time::{Duration, Instant};

    fn pad(buttons: &[Button]) -> PadInput {
        PadInput {
            buttons: buttons.iter().fold(0, |m, b| m | b.bit()),
            ..PadInput::default()
        }
    }

    /// The right stick pushed towards `directions` (d-pad bits), nothing else held.
    fn stick(directions: &[Button]) -> PadInput {
        PadInput {
            stick: directions.iter().fold(0, |m, b| m | b.bit()),
            ..PadInput::default()
        }
    }

    #[test]
    fn select_and_the_right_stick_step_the_interface_only() {
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[]), true, t);
        assert_eq!(
            r.step(pad(&[Button::Select]), true, t).actions,
            vec![Action::Nav(Nav::Select)]
        );
        // Held: no repeat.
        assert!(r
            .step(pad(&[Button::Select]), true, t + REPEAT_DELAY * 2)
            .actions
            .is_empty());
        r.step(pad(&[]), true, t);
        let out = r.step(stick(&[Button::Right]), true, t);
        assert_eq!(out.actions, vec![Action::Nav(Nav::StickRight)]);
        assert_eq!(out.game_mask, 0);
        // The stick held repeats like the d-pad, and stops when let go.
        assert_eq!(
            r.step(stick(&[Button::Right]), true, t + REPEAT_DELAY)
                .actions,
            vec![Action::NavRepeat(Nav::StickRight)]
        );
        assert!(r
            .step(pad(&[]), true, t + REPEAT_DELAY + REPEAT_INTERVAL)
            .actions
            .is_empty());
        assert_eq!(
            r.step(stick(&[Button::Up]), true, t).actions,
            vec![Action::Nav(Nav::StickUp)]
        );
        // In game the stick is the core's analog and Select the game's button: no step.
        let mut game = router();
        let out = game.step(stick(&[Button::Left]), false, t);
        assert!(out.actions.is_empty());
        assert_eq!(out.game_mask, 0);
        let out = game.step(pad(&[Button::Select]), false, t);
        assert!(out.actions.is_empty());
        assert_eq!(out.game_mask, Button::Select.bit());
    }

    #[test]
    fn y_opens_the_search_in_the_interface_only() {
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[]), true, t);
        let out = r.step(pad(&[Button::Y]), true, t);
        assert_eq!(out.actions, vec![Action::Nav(Nav::Search)]);
        assert_eq!(out.game_mask, 0);
        // Held: no repeat.
        assert!(r
            .step(pad(&[Button::Y]), true, t + REPEAT_DELAY * 2)
            .actions
            .is_empty());
        // In game Y is the game's button, never a step.
        let mut game = router();
        game.step(pad(&[]), false, t);
        let out = game.step(pad(&[Button::Y]), false, t);
        assert!(out.actions.is_empty());
        assert_eq!(out.game_mask, Button::Y.bit());
        // With the modifier, in the interface: neither the search nor the screens' swap.
        let mut held = router();
        held.step(pad(&[Button::L3]), true, t);
        assert!(held
            .step(pad(&[Button::L3, Button::Y]), true, t)
            .actions
            .is_empty());
        // With the confirm button moved to B, Y still searches.
        let mut swapped = Router::new(Bindings {
            confirm: Button::B,
            ..Bindings::default()
        });
        swapped.step(pad(&[]), true, t);
        assert_eq!(
            swapped.step(pad(&[Button::Y]), true, t).actions,
            vec![Action::Nav(Nav::Search)]
        );
    }

    #[test]
    fn the_new_steps_have_the_names_the_interface_reads() {
        for (nav, name) in [
            (Nav::Select, "select"),
            (Nav::Start, "start"),
            (Nav::Home, "home"),
            (Nav::StickUp, "stickUp"),
            (Nav::StickDown, "stickDown"),
            (Nav::StickLeft, "stickLeft"),
            (Nav::StickRight, "stickRight"),
            (Nav::More, "more"),
            (Nav::Search, "search"),
            (Nav::PrevLevel, "prevLevel"),
            (Nav::NextLevel, "nextLevel"),
        ] {
            assert_eq!(serde_json::to_value(nav).unwrap(), serde_json::json!(name));
        }
    }

    fn router() -> Router {
        Router::new(Bindings::default())
    }

    #[test]
    fn in_game_buttons_reach_the_game() {
        let mut r = router();
        let out = r.step(pad(&[Button::A, Button::Up]), false, Instant::now());
        assert_eq!(out.game_mask, Button::A.bit() | Button::Up.bit());
        assert!(out.actions.is_empty());
        assert!(out.game_has_input);
    }

    #[test]
    fn the_sticks_are_the_games_only_without_menu_or_modifier() {
        let t = Instant::now();
        assert!(!router().step(pad(&[]), true, t).game_has_input);
        assert!(!router().step(pad(&[Button::L3]), false, t).game_has_input);
        assert!(router().step(pad(&[]), false, t).game_has_input);
    }

    #[test]
    fn the_modifier_never_reaches_the_game() {
        let mut r = router();
        let t = Instant::now();
        let out = r.step(pad(&[Button::L3]), false, t);
        assert_eq!(out.game_mask, 0);
        assert!(out.actions.is_empty());
        let out = r.step(pad(&[]), false, t);
        assert_eq!(out.game_mask, 0);
        assert!(out.actions.is_empty());
    }

    #[test]
    fn a_combo_fires_once_per_press_and_blocks_the_game() {
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[Button::L3]), false, t);
        let out = r.step(pad(&[Button::L3, Button::R]), false, t);
        assert_eq!(out.actions, vec![Action::Press(Hotkey::SaveState)]);
        assert_eq!(out.game_mask, 0);
        // Still held: nothing more.
        let out = r.step(pad(&[Button::L3, Button::R]), false, t);
        assert!(out.actions.is_empty());
        // Released and pressed again: fires again.
        r.step(pad(&[Button::L3]), false, t);
        let out = r.step(pad(&[Button::L3, Button::R]), false, t);
        assert_eq!(out.actions, vec![Action::Press(Hotkey::SaveState)]);
    }

    #[test]
    fn a_combo_button_stays_away_from_the_game_after_the_modifier_is_released() {
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[Button::L3]), false, t);
        r.step(pad(&[Button::L3, Button::R]), false, t);
        let out = r.step(pad(&[Button::R]), false, t);
        assert_eq!(out.game_mask, 0);
        assert!(out.actions.is_empty());
        r.step(pad(&[]), false, t);
        let out = r.step(pad(&[Button::R]), false, t);
        assert_eq!(out.game_mask, Button::R.bit());
    }

    #[test]
    fn a_button_held_before_the_modifier_does_not_fire() {
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[Button::R]), false, t);
        let out = r.step(pad(&[Button::R, Button::L3]), false, t);
        assert!(out.actions.is_empty());
        assert_eq!(out.game_mask, 0);
    }

    #[test]
    fn every_default_combo_maps_to_its_action() {
        let expected = [
            (Button::Start, Hotkey::ToggleMenu),
            (Button::R, Hotkey::SaveState),
            (Button::L, Hotkey::LoadState),
            (Button::Right, Hotkey::NextSlot),
            (Button::Left, Hotkey::PreviousSlot),
            (Button::R2, Hotkey::FastForwardHold),
            (Button::Up, Hotkey::FastForwardToggle),
            (Button::Down, Hotkey::SlowMotionToggle),
            (Button::X, Hotkey::FpsOverlay),
            (Button::A, Hotkey::Pause),
        ];
        for (button, hotkey) in expected {
            assert_eq!(hotkey.status(), Status::Active, "{hotkey:?}");
            let mut r = router();
            let t = Instant::now();
            r.step(pad(&[Button::L3]), false, t);
            let out = r.step(pad(&[Button::L3, button]), false, t);
            assert_eq!(out.actions, vec![Action::Press(hotkey)], "{button:?}");
        }
    }

    #[test]
    fn fast_forward_hold_releases_with_its_button_even_without_the_modifier() {
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[Button::L3]), false, t);
        let out = r.step(pad(&[Button::L3, Button::R2]), false, t);
        assert_eq!(out.actions, vec![Action::Press(Hotkey::FastForwardHold)]);
        let out = r.step(pad(&[Button::R2]), false, t);
        assert!(out.actions.is_empty());
        let out = r.step(pad(&[]), false, t);
        assert_eq!(out.actions, vec![Action::Release(Hotkey::FastForwardHold)]);
    }

    #[test]
    fn guide_toggles_the_menu_on_the_press_edge() {
        let mut r = router();
        let t = Instant::now();
        let guide = PadInput {
            guide: true,
            ..PadInput::default()
        };
        assert_eq!(
            r.step(guide, false, t).actions,
            vec![Action::Press(Hotkey::ToggleMenu)]
        );
        assert!(r.step(guide, false, t).actions.is_empty());
        r.step(PadInput::default(), true, t);
        assert_eq!(
            r.step(guide, true, t).actions,
            vec![Action::Press(Hotkey::ToggleMenu)]
        );
    }

    #[test]
    fn in_the_ui_the_pad_navigates_and_the_game_gets_nothing() {
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[]), true, t);
        let out = r.step(pad(&[Button::Down]), true, t);
        assert_eq!(out.actions, vec![Action::Nav(Nav::Down)]);
        assert_eq!(out.game_mask, 0);
        r.step(pad(&[]), true, t);
        assert_eq!(
            r.step(pad(&[Button::A]), true, t).actions,
            vec![Action::Nav(Nav::Confirm)]
        );
        r.step(pad(&[]), true, t);
        assert_eq!(
            r.step(pad(&[Button::B]), true, t).actions,
            vec![Action::Nav(Nav::Back)]
        );
        r.step(pad(&[]), true, t);
        assert_eq!(
            r.step(pad(&[Button::L]), true, t).actions,
            vec![Action::Nav(Nav::Prev)]
        );
        r.step(pad(&[]), true, t);
        let out = r.step(pad(&[Button::R]), true, t);
        assert_eq!(out.actions, vec![Action::Nav(Nav::Next)]);
        assert_eq!(out.game_mask, 0);
        r.step(pad(&[]), true, t);
        // X: the focused item's other actions; it does not repeat while held.
        let out = r.step(pad(&[Button::X]), true, t);
        assert_eq!(out.actions, vec![Action::Nav(Nav::More)]);
        assert_eq!(out.game_mask, 0);
        assert!(r
            .step(pad(&[Button::X]), true, t + REPEAT_DELAY)
            .actions
            .is_empty());
    }

    #[test]
    fn triggers_step_the_level_in_the_ui_and_stay_the_games_in_game() {
        let mut r = router();
        let t = Instant::now();
        // The interface: L2 / R2 are the level keys, once per press, nothing to the game.
        r.step(pad(&[]), true, t);
        let out = r.step(pad(&[Button::L2]), true, t);
        assert_eq!(out.actions, vec![Action::Nav(Nav::PrevLevel)]);
        assert_eq!(out.game_mask, 0);
        assert!(r
            .step(pad(&[Button::L2]), true, t + REPEAT_DELAY)
            .actions
            .is_empty());
        r.step(pad(&[]), true, t);
        let out = r.step(pad(&[Button::R2]), true, t);
        assert_eq!(out.actions, vec![Action::Nav(Nav::NextLevel)]);
        assert_eq!(out.game_mask, 0);
        // In game: plain L2 / R2 reach the core, L3 + L2 is still Rewind and L3 + R2 the held
        // fast forward.
        r.step(pad(&[]), false, t);
        let out = r.step(pad(&[Button::L2]), false, t);
        assert!(out.actions.is_empty());
        assert_eq!(out.game_mask, Button::L2.bit());
        r.step(pad(&[]), false, t);
        let out = r.step(pad(&[Button::R2]), false, t);
        assert!(out.actions.is_empty());
        assert_eq!(out.game_mask, Button::R2.bit());
        r.step(pad(&[]), false, t);
        r.step(pad(&[Button::L3]), false, t);
        let out = r.step(pad(&[Button::L3, Button::L2]), false, t);
        assert_eq!(out.actions, vec![Action::Press(Hotkey::Rewind)]);
        r.step(pad(&[]), false, t);
        r.step(pad(&[Button::L3]), false, t);
        let out = r.step(pad(&[Button::L3, Button::R2]), false, t);
        assert_eq!(out.actions, vec![Action::Press(Hotkey::FastForwardHold)]);
    }

    #[test]
    fn in_the_ui_only_the_menu_combo_works() {
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[Button::L3]), true, t);
        assert!(r
            .step(pad(&[Button::L3, Button::R]), true, t)
            .actions
            .is_empty());
        assert_eq!(
            r.step(pad(&[Button::L3, Button::R, Button::Start]), true, t)
                .actions,
            vec![Action::Press(Hotkey::ToggleMenu)]
        );
    }

    #[test]
    fn a_held_direction_repeats_after_the_delay() {
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[]), true, t);
        let navs =
            |r: &mut Router, at: Duration| r.step(pad(&[Button::Right]), true, t + at).actions;
        assert_eq!(navs(&mut r, Duration::ZERO), vec![Action::Nav(Nav::Right)]);
        assert!(navs(&mut r, REPEAT_DELAY - Duration::from_millis(1)).is_empty());
        // The repeats say they are repeats: the interface drops them where one step is a menu.
        assert_eq!(
            navs(&mut r, REPEAT_DELAY),
            vec![Action::NavRepeat(Nav::Right)]
        );
        assert!(navs(&mut r, REPEAT_DELAY + REPEAT_INTERVAL / 2).is_empty());
        assert_eq!(
            navs(&mut r, REPEAT_DELAY + REPEAT_INTERVAL),
            vec![Action::NavRepeat(Nav::Right)]
        );
        // Released: no more repeats.
        r.step(pad(&[]), true, t + REPEAT_DELAY * 2);
        assert!(r
            .step(pad(&[]), true, t + REPEAT_DELAY * 10)
            .actions
            .is_empty());
    }

    #[test]
    fn a_held_press_is_one_press_however_long_it_lasts() {
        // The owner's TV case: ▶ held for 0.8 s on the sections' bar. One press, the rest repeats
        // (the interface drops those there); every poll at 4 ms, as the controller thread does.
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[]), true, t);
        let actions: Vec<Action> = (0..=800)
            .step_by(4)
            .flat_map(|ms| {
                r.step(pad(&[Button::Right]), true, t + Duration::from_millis(ms))
                    .actions
            })
            .collect();
        let mut expected = vec![Action::Nav(Nav::Right)];
        // 400 ms, then every 120 ms up to 800 ms.
        expected.extend([Action::NavRepeat(Nav::Right); 4]);
        assert_eq!(actions, expected);
        // Let go and pressed again before the delay: a press again, not a repeat.
        let later = t + Duration::from_millis(900);
        r.step(pad(&[]), true, later);
        assert_eq!(
            r.step(pad(&[Button::Right]), true, later).actions,
            vec![Action::Nav(Nav::Right)]
        );
    }

    #[test]
    fn a_late_poll_fires_one_repeat_not_a_burst() {
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[]), true, t);
        r.step(pad(&[Button::Up]), true, t);
        let late = t + REPEAT_DELAY + REPEAT_INTERVAL * 10;
        assert_eq!(
            r.step(pad(&[Button::Up]), true, late).actions,
            vec![Action::NavRepeat(Nav::Up)]
        );
        assert!(r
            .step(pad(&[Button::Up]), true, late + REPEAT_INTERVAL / 2)
            .actions
            .is_empty());
    }

    #[test]
    fn confirm_and_back_do_not_repeat() {
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[]), true, t);
        r.step(pad(&[Button::A]), true, t);
        assert!(r
            .step(pad(&[Button::A]), true, t + REPEAT_DELAY * 3)
            .actions
            .is_empty());
    }

    #[test]
    fn the_button_that_closes_the_menu_does_not_reach_the_game() {
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[]), true, t);
        r.step(pad(&[Button::A]), true, t);
        // The interface closed the menu while A is still held.
        let out = r.step(pad(&[Button::A, Button::Up]), false, t);
        assert_eq!(out.game_mask, 0);
        let out = r.step(pad(&[Button::A, Button::Up]), false, t);
        assert_eq!(out.game_mask, 0);
        let out = r.step(pad(&[Button::A]), false, t);
        assert_eq!(out.game_mask, 0);
        r.step(pad(&[]), false, t);
        assert_eq!(
            r.step(pad(&[Button::A]), false, t).game_mask,
            Button::A.bit()
        );
    }

    #[test]
    fn opening_the_ui_stops_a_direction_repeat_and_closing_it_does_not_navigate() {
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[]), true, t);
        r.step(pad(&[Button::Down]), true, t);
        let out = r.step(pad(&[Button::Down]), false, t + REPEAT_DELAY);
        assert!(out.actions.is_empty());
        assert_eq!(out.game_mask, 0);
    }

    #[test]
    fn confirm_at_the_bottom_swaps_confirm_and_back() {
        let mut r = Router::new(Bindings {
            confirm: Button::B,
            ..Bindings::default()
        });
        let t = Instant::now();
        r.step(pad(&[]), true, t);
        assert_eq!(
            r.step(pad(&[Button::B]), true, t).actions,
            vec![Action::Nav(Nav::Confirm)]
        );
        r.step(pad(&[]), true, t);
        assert_eq!(
            r.step(pad(&[Button::A]), true, t).actions,
            vec![Action::Nav(Nav::Back)]
        );
    }

    #[test]
    fn the_repeat_follows_the_bindings() {
        let delay = Duration::from_millis(250);
        let interval = Duration::from_millis(70);
        let mut r = Router::new(Bindings {
            repeat_delay: delay,
            repeat_interval: interval,
            ..Bindings::default()
        });
        let t = Instant::now();
        r.step(pad(&[]), true, t);
        r.step(pad(&[Button::Up]), true, t);
        assert_eq!(
            r.step(pad(&[Button::Up]), true, t + delay).actions,
            vec![Action::NavRepeat(Nav::Up)]
        );
        assert_eq!(
            r.step(pad(&[Button::Up]), true, t + delay + interval)
                .actions,
            vec![Action::NavRepeat(Nav::Up)]
        );
    }

    #[test]
    fn a_button_absorbed_by_a_capture_neither_navigates_nor_plays_until_released() {
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[]), true, t);
        // Captured while held: the capture ends with B still down.
        r.absorb(pad(&[Button::B]));
        assert!(r.step(pad(&[Button::B]), true, t).actions.is_empty());
        r.step(pad(&[]), true, t);
        assert_eq!(
            r.step(pad(&[Button::B]), true, t).actions,
            vec![Action::Nav(Nav::Back)]
        );
        // In game too.
        r.absorb(pad(&[Button::A]));
        assert_eq!(r.step(pad(&[Button::A]), false, t).game_mask, 0);
        r.step(pad(&[]), false, t);
        assert_eq!(
            r.step(pad(&[Button::A]), false, t).game_mask,
            Button::A.bit()
        );
    }

    fn guide() -> PadInput {
        PadInput {
            guide: true,
            ..PadInput::default()
        }
    }

    #[test]
    fn while_the_interface_listens_home_is_its_way_out_and_nothing_else_fires() {
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[]), true, t);
        // Every button is the capture's or the test's: no step, no combo, no quick menu.
        assert!(r
            .listen(pad(&[Button::A, Button::B, Button::Start]))
            .is_empty());
        assert!(r.listen(pad(&[])).is_empty());
        assert!(r.listen(pad(&[Button::L3, Button::Start])).is_empty());
        assert!(r.listen(pad(&[])).is_empty());
        // Home: once at its press, as a step of the interface, never the quick menu.
        assert_eq!(r.listen(guide()), vec![Action::Nav(Nav::Home)]);
        assert!(r.listen(guide()).is_empty());
        assert!(r.listen(pad(&[])).is_empty());
        assert_eq!(r.listen(guide()), vec![Action::Nav(Nav::Home)]);
    }

    #[test]
    fn home_held_as_the_interface_stops_listening_opens_no_menu() {
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[]), true, t);
        assert_eq!(r.listen(guide()), vec![Action::Nav(Nav::Home)]);
        // The test ended with Home still down.
        assert!(r.step(guide(), true, t).actions.is_empty());
        assert!(r.step(pad(&[]), true, t).actions.is_empty());
        // Pressed again, it is the quick menu's button as everywhere.
        assert_eq!(
            r.step(guide(), true, t).actions,
            vec![Action::Press(Hotkey::ToggleMenu)]
        );
    }

    #[test]
    fn after_listening_home_and_the_combos_work_in_game() {
        let mut r = router();
        let t = Instant::now();
        r.listen(guide());
        r.listen(pad(&[]));
        r.step(pad(&[]), false, t);
        assert_eq!(
            r.step(guide(), false, t).actions,
            vec![Action::Press(Hotkey::ToggleMenu)]
        );
        r.step(pad(&[]), false, t);
        r.step(pad(&[Button::L3]), false, t);
        assert_eq!(
            r.step(pad(&[Button::L3, Button::R]), false, t).actions,
            vec![Action::Press(Hotkey::SaveState)]
        );
    }

    #[test]
    fn start_is_a_step_in_the_interface_only() {
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[]), true, t);
        let out = r.step(pad(&[Button::Start]), true, t);
        assert_eq!(out.actions, vec![Action::Nav(Nav::Start)]);
        assert_eq!(out.game_mask, 0);
        // Held: no repeat.
        assert!(r
            .step(pad(&[Button::Start]), true, t + REPEAT_DELAY * 2)
            .actions
            .is_empty());
        // In game it is the game's button.
        let mut game = router();
        game.step(pad(&[]), false, t);
        let out = game.step(pad(&[Button::Start]), false, t);
        assert!(out.actions.is_empty());
        assert_eq!(out.game_mask, Button::Start.bit());
        // With the modifier it is the quick menu's combo, never the step too.
        let mut combo = router();
        combo.step(pad(&[Button::L3]), true, t);
        assert_eq!(
            combo
                .step(pad(&[Button::L3, Button::Start]), true, t)
                .actions,
            vec![Action::Press(Hotkey::ToggleMenu)]
        );
        assert!(combo
            .step(pad(&[Button::Start]), true, t)
            .actions
            .is_empty());
    }

    #[test]
    fn the_table_lists_every_hotkey_once_in_the_order_of_the_lists() {
        let order: Vec<Hotkey> = DEFAULT_COMBOS.iter().map(|(_, h)| *h).collect();
        // Every hotkey but the microphone, which has no default combo (#419).
        let with_combo: Vec<Hotkey> = Hotkey::ALL
            .into_iter()
            .filter(|h| *h != Hotkey::Microphone)
            .collect();
        assert_eq!(order, with_combo);
        // No position is left for it: the modifier and the 15 combos take all 16.
        assert_eq!(DEFAULT_COMBOS.len() + 1, Button::ALL.len());
        for (i, (button, _)) in DEFAULT_COMBOS.iter().enumerate() {
            assert!(
                DEFAULT_COMBOS[..i].iter().all(|(b, _)| b != button),
                "{button:?} twice"
            );
        }
    }

    #[test]
    fn the_dual_screen_rows_are_the_screens_and_the_lid() {
        let dual = [
            (Button::Y, Hotkey::SwapScreens, Status::DualScreen),
            (Button::R3, Hotkey::NextLayout, Status::DualScreen),
            (Button::Select, Hotkey::Lid, Status::DualScreen),
        ];
        for (button, hotkey, status) in dual {
            assert!(DEFAULT_COMBOS.contains(&(button, hotkey)), "{hotkey:?}");
            assert_eq!(hotkey.status(), status, "{hotkey:?}");
        }
        assert_eq!(Hotkey::Microphone.status(), Status::DualScreen);
        let active = Hotkey::ALL
            .iter()
            .filter(|h| h.status() == Status::Active)
            .count();
        assert_eq!(active, 12);
        assert!(Hotkey::ALL.iter().all(|h| h.status() != Status::Later));
    }

    #[test]
    fn rewind_lasts_while_l2_is_held_and_the_screenshot_fires_once() {
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[Button::L3]), false, t);
        let out = r.step(pad(&[Button::L3, Button::L2]), false, t);
        assert_eq!(out.actions, vec![Action::Press(Hotkey::Rewind)]);
        assert_eq!(out.game_mask, 0);
        // L3 let go first: still rewinding, L2 still away from the game.
        let out = r.step(pad(&[Button::L2]), false, t);
        assert!(out.actions.is_empty());
        assert_eq!(out.game_mask, 0);
        let out = r.step(pad(&[]), false, t);
        assert_eq!(out.actions, vec![Action::Release(Hotkey::Rewind)]);

        r.step(pad(&[Button::L3]), false, t);
        let out = r.step(pad(&[Button::L3, Button::B]), false, t);
        assert_eq!(out.actions, vec![Action::Press(Hotkey::Screenshot)]);
        assert!(r
            .step(pad(&[Button::L3, Button::B]), false, t)
            .actions
            .is_empty());
        assert!(r.step(pad(&[Button::L3]), false, t).actions.is_empty());
        // Not from the menu: only the menu combo works there.
        let out = r.step(pad(&[Button::L3, Button::B]), true, t);
        assert!(out.actions.is_empty());
    }

    #[test]
    fn the_microphone_has_no_combo_by_default_and_lasts_while_its_combo_is_held() {
        let t = Instant::now();
        // By default no combo fires it: L3 with any position is another shortcut.
        let mut r = router();
        for button in Button::ALL {
            r.step(pad(&[Button::L3]), false, t);
            let out = r.step(pad(&[Button::L3, button]), false, t);
            assert!(
                !out.actions.contains(&Action::Press(Hotkey::Microphone)),
                "{button:?}"
            );
            r.step(pad(&[]), false, t);
        }
        // Given a combo (C03, `pad.combos`), it is a hold like rewind: L3 may be let go first.
        let combos = DEFAULT_COMBOS
            .iter()
            .map(|&(b, h)| {
                if b == Button::X {
                    (b, Hotkey::Microphone)
                } else {
                    (b, h)
                }
            })
            .collect();
        let mut r = Router::new(Bindings {
            combos,
            ..Bindings::default()
        });
        r.step(pad(&[Button::L3]), false, t);
        let out = r.step(pad(&[Button::L3, Button::X]), false, t);
        assert_eq!(out.actions, vec![Action::Press(Hotkey::Microphone)]);
        assert_eq!(out.game_mask, 0);
        let out = r.step(pad(&[Button::X]), false, t);
        assert!(out.actions.is_empty());
        assert_eq!(out.game_mask, 0, "X stays away from the game");
        let out = r.step(pad(&[]), false, t);
        assert_eq!(out.actions, vec![Action::Release(Hotkey::Microphone)]);
    }

    #[test]
    fn the_dual_screen_combos_fire_and_keep_their_button_from_the_game() {
        // The shell does nothing with them for a one-screen game (app/src-tauri/src/screens.rs).
        for (button, hotkey) in [
            (Button::R3, Hotkey::NextLayout),
            (Button::Select, Hotkey::Lid),
        ] {
            let mut r = router();
            let t = Instant::now();
            r.step(pad(&[Button::L3]), false, t);
            let out = r.step(pad(&[Button::L3, button]), false, t);
            assert_eq!(out.actions, vec![Action::Press(hotkey)], "{button:?}");
            assert_eq!(out.game_mask, 0, "{button:?}");
            // Released with the modifier gone: no release action (not a hold), and it reaches
            // the game only after a new press.
            let out = r.step(pad(&[button]), false, t);
            assert!(out.actions.is_empty(), "{button:?}");
            assert_eq!(out.game_mask, 0, "{button:?}");
            let out = r.step(pad(&[]), false, t);
            assert!(out.actions.is_empty(), "{button:?}");
        }
        // Swap is a hold: its release follows Y, for `screens.swap` = hold.
        let mut r = router();
        let t = Instant::now();
        r.step(pad(&[Button::L3]), false, t);
        let out = r.step(pad(&[Button::L3, Button::Y]), false, t);
        assert_eq!(out.actions, vec![Action::Press(Hotkey::SwapScreens)]);
        let out = r.step(pad(&[Button::Y]), false, t);
        assert!(out.actions.is_empty());
        let out = r.step(pad(&[]), false, t);
        assert_eq!(out.actions, vec![Action::Release(Hotkey::SwapScreens)]);
        // Not from the menu.
        r.step(pad(&[Button::L3]), true, t);
        assert!(r
            .step(pad(&[Button::L3, Button::R3]), true, t)
            .actions
            .is_empty());
    }

    #[test]
    fn c01_remembers_every_shortcut_but_the_screen_layout() {
        let listed = Hotkey::ALL.iter().filter(|h| h.to_remember()).count();
        // 15 hotkeys, the slot pair on one line: the board's 13 rows and the microphone (#419).
        assert_eq!(listed, 15);
        assert!(!Hotkey::NextLayout.to_remember());
    }

    #[test]
    fn the_slot_steps_and_wraps() {
        assert_eq!(step_slot(1, true), 2);
        assert_eq!(step_slot(2, false), 1);
        assert_eq!(step_slot(LAST_SLOT, true), FIRST_SLOT);
        assert_eq!(step_slot(FIRST_SLOT, false), LAST_SLOT);
        // Out of range (the auto slot, a stale value): the first forward, the last backward.
        assert_eq!(step_slot(0, true), FIRST_SLOT);
        assert_eq!(step_slot(0, false), LAST_SLOT);
        assert_eq!(step_slot(200, true), FIRST_SLOT);
    }

    #[test]
    fn hotkey_ids_round_trip() {
        for h in Hotkey::ALL {
            assert_eq!(Hotkey::from_id(h.id()), Some(h));
        }
        for b in Button::ALL {
            assert_eq!(Button::from_id(b.id()), Some(b));
        }
    }
}
