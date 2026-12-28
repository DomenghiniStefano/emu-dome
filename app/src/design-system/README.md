# EmuDome Design System

The Kit's design system (EmuDome Design System v2.1, https://claude.ai/artifact/X8dmuhRq3kQuCNE4wuafck)
in the code, the interface's only design system: its tokens, its named looks, its components on Reka UI and
the Kit page that shows them. The Kit is the source: its `tokens.json` and its `docs/FOUNDATIONS.md`
(when to use each token) and `docs/PATTERNS.md` (the rules between components, the texts). The code
follows it 1:1; a doubt about the design does not change the port, it goes to the Trello card «Dubbi UX
sul nuovo design».

The look in words (Kit README, FOUNDATIONS): a handheld console's **shell** holding a **screen**. The
interface is the shell: warm graphite, levels told apart by tone, not by lines; the colour and the light
come from the games (the haze of the covers, cards tinted with the game's colour, generated covers). The
accent (amber unless the user picks another of the five) fills only the Emphasis High, one per decision
context. Action, choice, focus and «where you are» never look alike, and what is chosen always has a mark
that is not only colour. Glass only on the functional layer (bars, the quick menu over the game), never
on content cards. Lucide icons at 1.75 stroke, no emoji. Geist, with Geist Pixel only as a signature.

## Map

```
design-system/
  README.md          this map
  index.css          the interface's one Tailwind entry: Tailwind (no preflight), the `touch:` and `tv:`
                     variants, the tokens, the named looks; `@source` is the whole of app/src
  tokens/            one file per family, the Kit's values under the Kit's names
    colors.css         primitives; semantics per theme (`[data-theme]`: dark, black, light); the five
                       accents (`[data-accent]`: dome, iris, cobalt, lagoon, berry) and their roles
    typography.css     Geist and Geist Pixel; the roles (`text-body`…) per density (`-touch`, `-tv`)
    spacing.css        the 4 px scale (`p-4` is 16 px); sizes (`size-*`) and the page (`layout-*`)
    radius.css         4 · 8 · 12 · 16 · 20 · 28 · pill (`rounded-xs` … `rounded-2xl`, `rounded-full`)
    border.css         edges and the focus ring
    shadow.css         elevation (per theme) and blurs
    opacity.css        `opacity-disabled`, `opacity-muted`, the haze's opacity per theme
    motion.css         durations, curves, the enter / press / TV focus transforms
    layers.css         stacking order (`z-*` utilities)
    density.css        the Kit's density variables (`--d-*`), desktop on the root, re-set for touch and TV
                       (every value the Kit carries in one, #457)
  styles/
    utilities.css    the looks made of more than one property: glass, the game's colour brought to a
                     fixed lightness (`bg-game-card`, `bg-game-well`, `bg-cover-generated`,
                     `text-cover-mark`), the haze; `icon` (a Lucide icon's stroke), `touch-target`
                     (the phone's 48 around a control), `glass-thick`, the Button's and the Link's
                     compound looks
    focus.css        the app's one focus ring while `data-nav` is on <html>, at the density's
                     `--d-ring`; `[data-ring]` moves it inside, around a group or row, or off
    motion.css       a busy spinner three times slower under «reduce motion» (unlayered, to beat the
                     app's own switch in styles.css); the package's enter / exit classes
                     (`ed-enter-sheet` … `ed-stagger`) with their 120 ms fades under «reduce motion»
    (scenes)         the designer's scenes.css, split by family (Ridisegno 2 · 04): Domì's core in
                     components/domi/domi.css (global, imported last, recoloured by its own
                     properties); the others beside the component that draws them and imported by
                     it (empty-state/illo.css, scan/scan.css, game-open/game-open.css with the plain colours for its
                     `oklch(from …)`,
                     onboarding/onboarding.css), out of the startup CSS; reduced motion from the app's switch
                     (`data-motion`); not Prettier-formatted
  lib/
    cn.ts            merges class lists, knowing the token names (read from tokens/ by themeKeys.ts)
    themeKeys.ts     the token names each Tailwind namespace declares, read from the CSS itself
    accent.ts        `general.accent`'s swatch → its `data-accent` (dome, iris, cobalt, lagoon, berry)
    zoomed.ts        Reka's floating content placed right at any interface zoom (the poppers)
    surface.ts       `Surface`: the context a container gives the controls in it (`data-surface`)
    colour.ts        colour arithmetic: OKLCH, WCAG contrast (the cover haze and the game's surround)
  kit/               the Kit page, `#kit` (development only, never in the build)
    KitPage.vue        index; theme, accent and density switches
    sections/          one `<Name>Section.vue` per section, found by file name (import.meta.glob):
                       a card adds its file and touches no list
    (Ridisegno 12)     KitPage's switches also take «Telefono orizzontale» (`?density=touch-land`)
                       and «Riduci la trasparenza / le animazioni» (`?transp`, `?motion`, set on
                       <html> as appearance.ts does); review.ts + KitSection / KitIssue / KitIndex:
                       the review board (each section's group, issues «Ora» / «Proposta», open
                       counts); a new section also adds its name to review.ts's groups;
                       features/<Name>Feature.vue: screens composed with fake data;
                       coverage.test.ts: a component folder without its section fails
  components/        the components, one folder each, on Reka UI (button, link, kbd, badge, tooltip,
                     dialog, menu, select… every Kit card); `tag.ts` what Badge and Kbd share;
                     `navHarness.ts` the tests' stubbed layout, keyboard and nav scope
  brand/             the mark, «Domì spento»: `emudome-mark.svg` (with its glow, above 40 px; the startup
                     splash in index.html) and `-40` … `-16.svg`, redrawn for those sizes; the desktop
                     and Android icons and the favicon come from them (scripts/app-icons.mjs). domiWake.ts
                     (pure: springs, timeline) and domiWakeMount.ts wake it into Domì in the first run's
                     splash
```

## A component: the pattern

Every card of the redesign (Trello «Ridisegno 02» on) adds its components the same way:

- **One folder** `components/<name>/`: `index.ts` (the only import path: `@/design-system/components/<name>`;
  it exports the components, the axis enums and the types, nothing else), `variants.ts`, the `.vue` parts,
  `<name>.test.ts`. On Reka UI where Reka has the primitive (Tooltip); a native element where
  the browser has it (`<button>`, `<kbd>`).
- **`variants.ts`**: each axis of the Kit card as an `as const` object with its type (`ButtonEmphasis.High`,
  `ButtonTone.Danger`, `KbdShape.Face`), a comment per value saying when to use it (the card's words), and
  one `cva` built from tokens only. Compounds for the axes that combine (Emphasis × Tone). Class strings a
  part needs twice (an icon's size) are constants in `variants.ts` (`BUTTON_ICON`), shared ones in
  `components/tag.ts`; never re-exported.
- **Densities never by prop**: a value the Kit carries in a `--d-*` variable is that variable, declared in
  `tokens/density.css` as bundle.css does and used by name (`w-(--d-dialog-w)`, `text-(length:--d-body-fs)`,
  `rounded-(--d-r-sheet)`), with no `touch:` / `tv:` class for it; another value the Kit varies by density
  takes `touch:` / `tv:` classes; never a literal. A type role read from its variables
  (`text-(length:--d-caption-fs) leading-(--d-caption-lh)`) sets no weight: the role's is written beside
  it (caption `font-normal tv:font-medium`, body and a 400 label `font-normal tv:font-book`, the others
  `font-medium`; stat also `tracking-stat`).
- **Contexts are the container's**: a look the card gives a component inside a container (a Medium in a
  Dialog, on a cover tile) is read from an ancestor's `data-surface` (`Surface`, `lib/surface.ts`) with
  `in-data-[surface=…]:` classes, never a prop (surfaces are not nested: with two, the later class wins).
- **`data-slot`** is the Kit's class itself, `ed-` included (`ed-dialog`, a part `ed-dialog__foot`), and a
  Kit modifier is a variant whose value is the modifier's word (`ed-dialog--wide` → `wide`): every name is
  the Kit's, letter for letter. A modifier that names a component of its own is an attribute named after
  the block, beside the block's slot (`ed-card--choice` → `data-slot="ed-card" data-card="choice"`,
  `ed-pad--outline` → `data-pad="outline"`). A part the Kit has no class for gets one in its style
  (`ed-nav__pill`, `ed-choicegroup`, `ed-radio-group`).
- **Focus**: a focusable root carries `data-ring` (styles/focus.css draws the Kit's ring, TV 4 + 4); a look
  that goes with the ring uses the `nav-focus:` variant. Unavailable is `aria-disabled`, never `disabled`:
  it keeps its place in the Tab order and a screen reader finds it (nav.ts skips both alike), and a
  capture-phase click listener on the root stops the press before any of the caller's.
- **Hover and movement**: `pointer-hover:` (a pointer, never in the touch density) instead of `hover:`;
  transitions and press scales only under `motion-ok:` (neither «reduce motion» is on).
- **Icons**: a Lucide component prop (`icon`), drawn with the `icon` utility and the density's size class;
  a stroke icon stays opaque, a faded control fades as a whole (`opacity-disabled` on the root).
- **Tests**: `<name>/<name>.test.ts`, with `components/navHarness.ts` (`useNavHarness()`, `scope()`,
  `place()`, `key()`): nav.ts steps and keys reach and confirm it, the states (unavailable, busy), the
  behaviour (a tooltip's delay with fake timers), the pure helpers (`badgeCount`). They import
  `./variants`, not the barrel; no test re-reads a class string.
- **Kit**: `kit/sections/<Name>Section.vue` (found by its file name) mirrors the card's `preview.html` block
  by block, its labels plain text; a state that cannot be drawn at rest (hover) says so in its comment.
  Compared with the card in headless Chrome (`scripts/headless/compare-design.mjs`; the page takes
  `?theme=`, `?accent=`, `?density=` and `?nav` for the focus ring).

## Kit names and Tailwind classes

Every token of the Kit's `tokens.json` is a CSS variable under its Kit name (`--surface`, `--size-control`,
`--radius-lg`, `--duration-fast`, `--z-menu`). The classes:

| Kit token | Class |
| --- | --- |
| colour `<name>` (semantic) | `bg-<name>`, `text-<name>`, `border-<name>`… (`bg-surface`, `text-ink-muted`, `bg-tonal`) |
| `spacing-<n>` | `p-<n>`, `gap-<n>`, `w-<n>`… (`p-4` = 16 px, `gap-0.5` = 2 px) |
| `size-<name>` | `h-<name>`, `size-<name>`… (`h-control`, `size-icon`); per density its `--d-*` (`h-(--d-ctl)`) |
| `layout-<name>` | `px-layout-margin`, `gap-layout-gutter`… |
| `container-<name>` | `max-w-<name>` |
| type role `<role>`, `<role>-touch`, `<role>-tv` | `text-<role>` (size, line, weight, tracking together) |
| `radius-<name>` | `rounded-<name>` |
| `border-width-strong` · `ring-width` · `ring-offset` (+ `-tv`, `ring-offset-inset`) | `border-strong` · `outline-ring` · `outline-offset-ring` (+ `-tv`, `outline-offset-ring-inset`) |
| `shadow-<name>` · `blur-<name>` | `shadow-<name>` · `blur-<name>`, `backdrop-blur-<name>` |
| `opacity-<name>` | `opacity-<name>` |
| `duration-<name>` · `ease-<name>` | `duration-<name>` · `ease-<name>` |
| `z-<name>` | `z-<name>` |
| `rise-enter`, `scale-enter`, `scale-press`, `scale-focus-tv`, `size-icon-stroke`, `haze-opacity` | variables only (`scale-(--scale-press)`) |

The primitives (`graphite-*`, `dome-*`, the other ramps) and the Kit's v1 names (`surface-raised`,
`surface-hover`, `glass-thick`, `glass-edge`, `line`, `line-strong`, `*-soft`, `accent-crown`,
`accent-deep`, `accent-glow`, the `overline` type role) have no class: components use the semantics.

## Seeing it: the Kit page

```
cd app
pnpm install
pnpm dev            then open http://localhost:5173/#kit
```

No Rust, no cores, no Tauri: in a plain browser `emu.ts` stands in for the backend. The switches at the
top set `data-theme`, `data-accent` and the density on the page's root; the Foundations section shows
every colour in the three themes with the value the browser computes (to compare with FOUNDATIONS'
tables), the accents' roles in the five accents, and type, spacing, sizes, radii, elevation, movement in
the chosen density. To put a Kit card or a Screens frame beside the app at one size:
`scripts/headless/compare-design.mjs` (its header has the usage).

## How a change is made

- **A value** comes from the Kit: its `tokens.json` is the source, never the repository (the Kit says so
  too). A value that is not a token generates no class: Tailwind's scales are reset, so `p-13`,
  `bg-red-500` or `rounded-[5px]` do not exist, and `scripts/scan-conventions.mjs` refuses literals.
- **A compound look**: a named utility in `styles/utilities.css`.
- **A component**: a folder in `components/` (`index.ts`, `variants.ts` with `as const` variants, the
  `.vue` parts) on Reka UI, its section in `kit/sections/`, compared with the Kit's card.
- **The densities**: `touch:` and `tv:` variants; a component never takes a `phone`, `touch` or `tv` prop
  to change its look.

## Rules that hold everywhere

- Every user-visible text is in `app/src/i18n/` (`en.json`, `it.json`), written by the Kit's rules
  (PATTERNS «Testi»).
- Every menu is fully usable with a controller (d-pad, A, B) as well as mouse, keyboard and touch.
- Fonts, icons and images need a licence compatible with GPL-3.0-or-later, listed in `THIRD_PARTY.md`
  (Geist and Geist Pixel: SIL OFL 1.1, as separate font files).
- No Nintendo material, not even as a placeholder.

## The boundary

This folder imports nothing of the app except `@/nav` and `@/generated/…`: ESLint (`app/eslint.config.js`,
tested in `src/lib/lintRules.lint.test.ts`). `kit/` may import the app's feature components.

## Checks

From `app/`: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm format`; from the repo root:
`node scripts/scan-conventions.mjs`. `./scripts/check.ps1` runs everything.

## Fields and choices (Ridisegno 03)

- `components/fieldBox.ts`: the field's box (`ed-input`) shared by Input, Select, DateTimeField and
  CaptureField (`FieldBoxKind` Text / Search / Control); `components/choice.ts`: the choice row
  (`ed-choice`) shared by Checkbox, RadioGroup and Switch, a native input hidden in a `<label>`.
- `field/`: Field (label, help, error, warning, the ids for the control), Unavailable (a control and
  its reason); `input/`: Input (text and search), InputAction, InputTrigger (the top bar's search);
  `date-time-field/`; `checkbox/`; `radio-group/`; `switch/`; `slider/`; `segmented/`; `chip/`;
  `select/` (`SelectForm` Field / Inline); `capture-field/` (drawn only, the screen listens).
- Ridisegno 25g: `select/SelectSheet.vue`, the phone's sheet of a list (the Dialog with a RadioGroup;
  a choice closes it); Select's `sheet` (with its required `title`) opens it from the field, and
  `SelectForm.Row` is the Kit's phone row (the chevron only, inside a SettingRow `as="label"` with
  `chosen` under the name: the Settings rows on the phone); `select/SelectValue.vue` is what both
  triggers show (the name, the short name on the phone, the chevron).
- Rings beyond the plain `data-ring` (`styles/focus.css`): `field` (the box while its input has the
  focus), `within` (a choice row), `inner` (the input inside them), `inset` (a Segmented option, a
  Select option), `group` (a Segmented whose chosen option has the focus).
- Edges: a Control field's `ink-muted` edge comes under the pointer (not while unavailable) and on the
  keyboard's or the controller's focus (`nav-focus:`), never on a mouse press; a state's own edge (a
  CaptureField listening in `ink`, in conflict in `warning`) holds over both (`FieldEdge.Held`).
- An unavailable option inside a roving group (a Segmented's) is natively `disabled`, the one
  exception to `aria-disabled`: the arrows (Reka's roving focus) and the controller (nav.ts) both pass
  over it, so the group's keys and nav.ts agree.
- The words a component says on its own («Cancella», «Premi un tasto», «Nessun tasto») are not props:
  `lib/texts.ts` (`useDsTexts`), which the app provides at its mount from i18n's `ds.*` texts
  (`i18n/dsTexts.ts`, main.ts), since the design system imports no i18n. The tests get English ones
  from `navHarness.ts` (`TEST_TEXTS`).
- Choice states as variants (`index.css`): `choice-on:`, `choice-mixed:` (a choice row's `data-state`)
  and `option-chosen:` (a Select option Reka marks `checked`).

<!-- Ridisegno 06 -->
## Navigation components (Trello «Ridisegno 06»)

- `components/navigation/`: Navigation, the app's sections in three looks by density (the side bar,
  the phone's tab bar or, on its side, a column on the left with `NavigationEdge`, the TV tabs with
  the shoulder keys). It takes its sections as props and emits `pick`; the bar is one Tab stop, the
  arrows move between its items. L / R reach it through `tab` on the scope whose root holds both
  the bar and the content (the shell's), `useNavScope(root, { tab: dir => navigation.step(dir) })`;
  the screens inside it are sections (`useNavSection`), and a Dialog, Menu or Popover open above,
  each a scope of its own, keeps them. After L / R the shell puts the focus on the first element of
  the new section.
- `components/sidenav/`: SideNav, the column of a section's categories (groups, items, the current
  one, the counts), desktop and TV; its default slot is the header above the groups (the section's
  title, its search on the desktop).
- `components/buttonbar/`: ButtonBar and ButtonHint, the keys' hints (`ButtonBarForm`: Row, Bar,
  Overlay, Stack; `onScrim` over a veil); the keys are Kbd, their names the caller's
  (lib/padGlyphs.ts).
- `data-ring="inset"` / `"inset-touch"` (styles/focus.css): the ring drawn inside, always / in the
  touch density only.

<!-- Ridisegno 05 -->
## Overlays (Trello «Ridisegno 05»)

- `components/dialog/`: Dialog (on Reka; a window, the phone's sheet, the TV panel by the density; on the
  phone on its side the 480 landscape window, following the phone as it turns while open, #461),
  DialogPanel (its panel, drawn at rest in the Kit), ImagePick / ImagePickOption / ImagePickAdd (the image
  choice).
- `components/menu/`: Menu (anchored on the desktop, a Dialog on the phone and in TV; `note`: why some items
  are missing, under them on the desktop, the Dialog's note in the sheet), MenuPanel, MenuItem,
  MenuSeparator. `components/popover/`: Popover, PopoverPanel (`action`: one button at the head's end;
  `stretch`: the body takes the height the panel is given and scrolls, for a panel the screen sizes),
  GroupLabel.
- `components/snackbar/`: Snackbar and SnackbarHost (one at a time, its queue in `snackbar.ts`).
- `components/overlay.ts`: what they share (where they open, read at each opening; the first focus).
- `components/banner/` (#461): Banner and BannerStack. A Banner has no live role of its own (one shown with
  `v-if` would arrive with its words and not be read): the page has one live region, `ed-banners__live`
  (`banner.ts`, made when the design system loads, `aria-atomic="false"`, additions only), where each Banner
  shown keeps one line, added when it appears or its words change, removed when it goes. Not read: the Status
  layout, a Banner under `aria-hidden` or with `role="none"` / `presentation`. Limit: while a modal Dialog is
  open the region is hidden with the rest of the page, so no Banner is read then.

<!-- Ridisegno 07 -->
## Settings components (Trello «Ridisegno 07»)

- `components/setting-row/`: SettingRow (a setting's row: name, description, «Modificato», the
  origin line, the control in its slot, beside / under / kept beside by `SettingLayout`; a `label`
  row for a Switch or a phone list's Select `Row` (`chosen` under the name); locked, «Prossimamente»,
  highlighted, a game's summary; in TV ◀ ▶ choose among
  the control's radios and X resets, through a capture keydown on the row (the arrow nav.ts sends a
  roving item, taken only when it chooses) and its `contextmenu` (X)), SettingOrder (an
  ordered choice with its Dialog), Swatches (the accent circles). Drawn only: the screens give the
  catalogue's data (cards 24 and 25).
- `components/scope-bar/`: ScopeBar (Ridisegno 2 · 03, the package's `ed-scope`: «Valgono per» over
  the voices `Tutti i giochi · <Console ⌄> · Un gioco ⌄` as radios, a second press on the chosen
  console or game opens its list under the voice (ScopeMenu) or a sheet on the phone; the note
  under them; «Solo le modificate»; the row with no levels; `step(dir)` for L2 / R2), and
  ScopeBarLevels (superseded: the Segmented's look and the console's Select, kept while screens
  still use it).
- `components/setting.ts`: what SettingRow and BindingRow share (the name's line, «Modificato», the
  origin line and its Button).
- A slot whose name has `__` is selected in index.css (`lead-after-lead:`, `in-popover-body:`),
  never inside a class's brackets (#460: the escape makes Tailwind generate a class the element does
  not carry).
