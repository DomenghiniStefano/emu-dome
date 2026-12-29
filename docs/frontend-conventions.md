# Frontend conventions

How `app/src` is put together, and which rules a script holds and which only review holds. The reasons
behind the design system's choices are in `docs/specs/2026-11-18-design-system-foundations.md` (a record of
cycle 1; where it and this file disagree, this file is current). The look itself is the Kit (EmuDome Design
System v2.1) and the Screens artifact linked from `CLAUDE.md` «Interface and tone»: the code ports them 1:1.

## Layout of `app/src`

- `design-system/`: the Kit's design system, the only one, mapped in its own `README.md`: `index.css` (the
  interface's one Tailwind entry), `tokens/`, `styles/`, `lib/` (`cn`, `themeKeys`, `accent`…), `components/<name>/`
  (the components, the only place a raw `<button>` / `<input>` is written), `brand/` (the app's mark), `kit/` (the
  Kit page). It imports nothing of the app but `@/nav` and `@/generated/…`; `kit/` may import the feature
  components. Held by ESLint (`app/eslint.config.js`, its fixture test `app/src/lib/lintRules.lint.test.ts`).
- `components/<feature>/`: everything one feature is, together: its screen root (`library/LibraryView.vue`,
  `quick-menu/QuickMenu.vue`…), its parts, its composables (`useX.ts`), its pure modules (`x.ts`) and their
  tests. A screen composes panels, a panel composes primitives. A component another feature reuses stays
  with the feature it belongs to and is imported from there (`settings/SettingRow.vue`,
  `saves/SettingsSubpage.vue`). Features today: `about`, `closing`, `cloud`, `controls`, `cover`,
  `details`, `first-run`, `game`, `input-display`, `key-table`, `library`, `notifications`,
  `quick-menu`, `saves`, `screen-editor`, `search`, `settings`, `shell`, `storage`, `toasts`, `toolbar`,
  `touch`, `tv-mode`, `updates`. Tailwind reads classes from the whole of `app/src`
  (`@source` in `design-system/index.css`), so a new folder needs no line there.
- `composables/`: the `useX` functions used by two or more features or by the app root (`useDeviceLayout`,
  `useItemFocusKept`, `useListeners`, `useSettingsChanged`, `useToasts` with `useErrorSink`, `useUiMode`); `lib/`: plain modules and
  helpers shared the same way (`cycle`, `settingsModel`, `controls`, `theme`, `appearance`…). A
  module only one feature uses moves into that feature's folder.
- The root holds the app's wiring only: `main.ts`, `App.vue`, `emu.ts` (the only file that calls
  `invoke`, the typed bridge to Rust), `nav.ts` (the focus navigation), `styles.css`, `i18n/`
  (messages, `Message` / `useSay`, code → text labels), `design-system/`, `generated/` (the bridge's types and the catalogue's keys, written by the Rust
  contract tests, never edited by hand; import them through `@/emu`, and type a setting key as
  `SettingKey`, never `string`).

## Imports

`./name` for a file in the same folder, `@/path` for anything else; never `../`, never `./sub/x`. A path
reads the same in every file, and a move changes only the moved file's importers. `vi.mock` and
`import()` name the module the same way. Checked by ESLint (`no-restricted-imports` and
`no-restricted-syntax` in `app/eslint.config.js`); blind spot: a path that is not a plain string literal.

## Bridge calls (`emu.*`)

- **Errors never vanish**: a call is awaited where its error is handled (try / catch, a dialog, a
  row's message), or handed to `lib/errors.ts`: `report(p)` (logged and toasted), `ignore(p, why)`
  (logged only, with the reason), `settle(p)` (awaited, reported, the sequence goes on). `main.ts`
  installs `catchEverything` (Vue's `errorHandler`, `unhandledrejection`) as the last net. ESLint
  refuses `void emu.x()` and a bare `emu.x()` statement; blind spots: an alias, a wrapper, a
  `.then()` without `.catch` (`app/eslint.config.js`, fixture in `lib/lintRules.lint.test.ts`).
- **No error relays**: a component that does not show a failure itself sends it to `useErrorSink()`
  (logged, then a toast) and a notice to `useToasts().notify`; both are `provide`d once by App.vue
  (`composables/useToasts.ts`). No `error` / `notice` emits passed up from parent to parent. The toast
  list lives in the composable, so a toast pushed before the stack mounts is shown once it does.
- **Stale answers are dropped**: a load that can be overtaken (scope, game, reload) takes a token
  from `lib/latest.ts` (`latest()`, `latestBy()`) and applies its answer, or shows its error, only
  if still fresh. Held by review.
- A count goes through vue-i18n's plural form (`"{n} game | {n} games"`, `t(key, { n }, n)`).

## Watchers

- **No `watch` on a getter that returns an array** (Trello #184): `watch(() => [a, b], cb)` builds a
  new array at every run, so Vue sees a change each time anything the getter reads is replaced, equal
  values included, and runs `cb` again (a Drive list once reloaded in a loop). Watch an array of
  sources, `watch([() => a, () => b], cb)` (each compared on its own, `cb` gets the same tuple), or a
  getter returning a primitive key (`` () => `${id}:${lastPlayed}` ``, `JSON.stringify` of a value whose
  contents matter). Checked by ESLint (`WATCH_ARRAY_GETTER` in `app/eslint.config.js`, fixture in
  `lib/lintRules.lint.test.ts`); blind spots: `watch` under another name, an array built elsewhere
  (`return pair`, `.map`, a helper), a `return` inside an `if` or a loop, and an object literal
  (`() => ({ a, b })`), which has the same problem and is held by review.

## Components (`design-system/components/`)

The pattern is in `design-system/README.md` («A component: the pattern»); in short:

- On **Reka UI** wherever it has the primitive. One folder per component: `index.ts` exports only the
  components, the axis enums and the types; `variants.ts` holds the `as const` axes and their `cva` tables; the
  parts are `.vue` files; `<name>.test.ts` drives it through `components/navHarness.ts`. A part's `data-slot` is
  the Kit's class (`ed-…`).
- Variants are `as const` objects (`ButtonEmphasis.High`, `ButtonTone.…`, `ButtonSize.…`). A screen passes the
  constant (`:emphasis="ButtonEmphasis.High"`), never a string.
- A screen never restyles a component (no extra colours, sizes or `!` overrides on it): a missing look is a new
  variant, added to the Kit page first.
- Widgets with a role (dialog, popover, menu, radio group, checkbox, select, switch, tabs) are always the
  component: Dialog, Popover, Menu, RadioGroup, Checkbox, Select, Switch, Tabs. Checked by `hand-role` (below).
- Icons on buttons (Trello #104): Button's `icon` prop draws the Lucide icon, sized by the density. With `label`
  the icon is drawn alone: the label (an existing text, never a new one) is the accessible name and the Tooltip
  (after a rest of the mouse, and at once on the controller's or the keyboard's focus). The rule: a view's main
  action and the actions of a dialog, card, banner or step foot are icon + words; actions repeated on every row or
  tile and toolbars are the icon alone, except where the icon alone could be misread (refresh, sync, remove):
  those take their words too, since a phone shows no Tooltip; links, option pickers whose words are the value,
  tabs, page lists, click areas and the gamepad's keys stay words. A dialog's quiet way out («Annulla»,
  «Chiudi», «Non ora») stays words, so the main action stands out.

## Kit page

`#kit` (`design-system/kit/`): the design system's page, development only (`lib/devRoutes.ts`, mounted by
`main.ts` only under `import.meta.env.DEV`). Switches for theme, accent and density at its top (also read from the
query: `?theme=light&accent=cobalt&density=tv&nav`); the Foundations section (every colour in the three themes with
its computed value, the accents' roles in the five accents, type, spacing, sizes, radii, elevation, movement,
stacking); one section per component, each `kit/sections/<Name>Section.vue`, found by file name; under a section,
`KitIssue`s for the review, counted by `KitIndex`. A component is compared with the Kit's card there:
`scripts/headless/compare-design.mjs` shoots a Kit card (`project/components/<Name>/preview.html`) or a Screens frame
(`project/<area>-….dc.html`), copied out of the repository with the Screens artifact's `ds/emudome/` (tokens.css,
bundle.css, fonts/), and the same section or screen of the app at one size, side by side in one PNG.
`scripts/headless/kit-nav.mjs` drives its components with the keyboard and the controller in a real browser.

Input and TextArea read their text themselves instead of Vue's `v-model` directive on the element (#169):
`:value` with `@input` and `@compositionend` through `components/input/follow.ts`, where only the keyboard's own
composing steps (`isComposing`) wait for `compositionend`. So a search emptied by its «Cancella» or by the browser's
own «×» loses its text even while an Android keyboard composes the word at the caret. Tested in
`components/input/composition.test.ts` and, with the browser's «×» on a phone-sized touch screen,
`scripts/headless/search-clear.mjs`.

## Tokens (`design-system/tokens/`)

The Kit's `tokens.json` (DS v2.1, v4), value for value, under the Kit's names; the rules of use are the Kit's
`docs/FOUNDATIONS.md`. Tailwind v4 reads the token files with its default scales **reset** (`--<namespace>-*:
initial`): a value that is not a token generates no class. Preflight is off; the document's base is `styles.css`.
One file per family, imported by `design-system/index.css`:

| File | Family | Classes |
| --- | --- | --- |
| `colors.css` | primitives (no class); semantics per theme on `[data-theme]`; the accents on `[data-accent]`, their roles with `light-dark()`; mapped with `@theme inline` | `bg-surface`, `bg-tonal`, `text-ink-muted`, `bg-selected`, `text-accent-text` |
| `typography.css` | Geist, Geist Pixel; the type roles | `text-body`, `text-caption`, `font-pixel` |
| `density.css` | the Kit's density variables (`--d-*`), desktop on the root, re-set under `[data-density="touch"]` and `[data-layout="tv"]` | `h-(--d-ctl)`, `px-(--d-pad-x)`, `text-(length:--d-body-fs) leading-(--d-body-lh)`, `rounded-(--d-r-field)` |
| `spacing.css` | the 4 px scale; sizes (`--size-*`) and the page (`--layout-*`); widths | `p-4`, `gap-0.5`, `h-control`, `size-icon`, `px-layout-margin`, `max-w-sm` |
| `radius.css` | 4 · 8 · 12 · 16 · 20 · 28 · pill | `rounded-md`, `rounded-full` |
| `border.css` | edges, the focus ring | `border`, `border-strong`, `outline-ring`, `outline-offset-ring` |
| `shadow.css` | elevation (per theme), blurs | `shadow-lg`, `backdrop-blur-glass` |
| `opacity.css` | `disabled`, `muted`; the haze's opacity per theme | `opacity-disabled` |
| `motion.css` | durations, curves, the enter / press / TV focus transforms (variables); the package's `--dur-1..4`, `--stagger`, `--dur-outcome*` and its four curves | `duration-fast`, `ease-out`, `scale-(--scale-press)`, `duration-(--dur-2)`, `ease-enter` |
| `layers.css` | stacking order (named utilities: z-index has no theme namespace) | `z-menu`, `z-dialog` |

- **Every visual value is a token**, the Kit's: colours, edges, margins, paddings, gaps, radii, shadows, opacity,
  type, durations, stacking. A value the Kit lacks is a design question («Dubbi UX» card), never a literal.
  Tokens are internal design variables, never user settings.
- **Densities by the Kit's variables**: a value the Kit varies by density is its `--d-*` variable
  (`tokens/density.css`), used by name (`h-(--d-ctl)`, `text-(length:--d-body-fs) leading-(--d-body-lh)` with
  the role's weight beside it), never an `x touch:x-touch tv:x-tv` triplet; a value the Kit varies without a
  variable takes the `touch:` and `tv:` variants. The TV values are drawn for 1920 × 1080 and multiplied by
  `--tv-scale`. The rule and the weights: `design-system/README.md`.
- Compound looks are named utilities in `design-system/styles/utilities.css`: glass (`glass`, `glass-thin`,
  `glass-bar`, with their blur), the game's colour at a fixed lightness (`bg-game-card`, `bg-game-well`,
  `bg-cover-generated`, `text-cover-mark`, from `--game` / `--cover-bg` with `oklch(from …)`), the haze (`haze`).
- Themes and accents are attributes (`data-theme` from `lib/theme.ts`, `data-accent` from `lib/appearance.ts`
  through `design-system/lib/accent.ts`); classes point at the variables, so a change needs no class, and the
  nearest ancestor with the attribute wins.
- `cn()` (`design-system/lib/cn.ts`) merges classes; it learns the token names from the token CSS itself
  (`design-system/lib/themeKeys.ts`), so `cn('text-body', 'text-ink')` keeps both.
- A bare `transition` class takes `duration-fast` and `ease-out` (`--default-transition-*` in `motion.css`).

## Touch density

The phone, upright or on its side, sets `data-density="touch"` on `<html>` once
(`composables/useDensity.ts`, called by `App.vue`, Trello #29). Where the shell's sections sit (the
rail, the phone's tab bar, on its side the column on the left) is `lib/phoneLayout.ts`'s decision, read
through `composables/useDeviceLayout.ts` (`nav`, `camera`); the system's bars and the notch are kept
clear with the `safe-*` spacing tokens (the shell: `safe-top-touch`, `safe-right-touch`; the
Navigation its own). Primitives and screens style their touch look with the `touch:` variant (`touch:h-control-touch`).
A component never takes a `phone` / `touch` prop only to change its look; such a prop is fine only
when it changes structure (what is rendered, `v-if`).

## TV mode

The same rule for the sofa (Trello #30): `data-layout="tv"` on `<html>`, set once by
`composables/useUiMode.ts` (called by `App.vue`; the decision is `lib/uiMode.ts`'s, tested), and the
`tv:` variant. The TV sizes are the «TV» tokens (`text-tv-*`, `*-tv-*` spacing, the 4px TV focus
ring), drawn for 1920 × 1080 and multiplied by `--tv-scale` on a larger screen. A screen whose
structure changes in TV reads `uiMode.tv` and renders its TV part (the shell's Navigation in the head,
`library/tv/`) from the same state as the desk's; Settings keeps one structure, its Kit rows and
SettingsView's `tv:` sizes, with ◀ ▶ changing a row in place (`settings/tvStep.ts`). A part with steps of its own
in a section (a TV settings row's ◀ ▶) takes them with `useNavSection`'s `own`. Controller glyphs
come from `lib/padGlyphs.ts` (by position and `pad.confirm`; the d-pad's ◀ ▶ as arrows), drawn by
`shell/TvGlyph.vue`.

## Controller navigation (`nav.ts`)

- Every screen calls `useNavScope(root, { back })` and marks its first element `data-nav-initial`;
  every menu works with d-pad / A / B as well as mouse and keyboard.
- Scopes form a tree that follows the component tree (provide / inject): the steps go down to the newest
  shown child at each level, so a child wins over its parent whatever the mount order. A part of a
  screen with its own `back` / `tab` (the shell's Settings, Controls, a game's details) calls
  `useNavSection(root, { back, tab })`: it does not hold the focus, and a step it leaves (its handler
  returns `false`, or it has none) bubbles to the screen; bubbling stops at a scope, so a screen behind
  a dialog gets nothing. Never drive a child's steps through a template ref.
- A step looks in the focused element's scroll container first and in the whole scope only when nothing
  is there in that direction; disabled, `aria-disabled`, `inert` and `visibility:hidden` elements are
  never landed on. Entering a radio group lands on its chosen radio, a row of tabs on its selected tab.
- A bar that stays on top while rows scroll under it is marked `data-nav-sticky` (the scope bar in TV): ↑
  reaches the rows under it before the bar, and a focused row is scrolled clear of it.
- A long grid that renders only part of its items (the library's covers, `library/useCoverWindow.ts`)
  moves the focus itself: `useNavGrid(root, step)` registers it, and a step from inside it asks `step`
  first, which answers the element to focus, a promise of it (rendered first), or `false` to leave the
  grid by the spatial rule. Tested in `nav.test.ts`, the cover moves in `library/coverGridNav.test.ts`,
  in a real browser by `scripts/headless/screens/library-scale.mjs --check`.
- Where the shell is, is one typed `Route` (`components/shell/route.ts`) held by App.vue and passed as
  props; a section reads what it was opened for (its arrival) once, on mount. No module-level refs a
  screen reads and clears.
- Steps from `emu://nav` (the controller, routed in Rust) and the arrows / Enter move the focus
  spatially; `confirm` clicks; `back` calls the scope's `back`. The focus ring shows only while moving
  without the mouse (`data-nav` on `<html>`).
- A screen that works by steps of its own (the C09 screens editor: the d-pad moves a screen, Select
  folds its panel, the right stick resizes) passes `own` to `useNavScope`: every step reaches it first
  while the focus moves in its scope, and one it returns `false` for goes on to nav.ts. `select` and
  the right stick's `stick*` steps mean nothing elsewhere. Tested in `nav.test.ts`.
- One generic rule for elements that own their keys, recognised by the attributes Reka renders (never
  by component name): they take the arrows along their axis and Enter; at their ends the focus moves
  spatially. Select and Dialog take B while open and give the focus back on close. The keyboard's
  up / down on a horizontal slider and on a closed Select are steps as the d-pad's: `Slider.vue` and
  `Select.vue` take them from Reka in a capture handler (Reka would step the value or open the list).
  Any other keyboard arrow a control already handled (`defaultPrevented` when the window's listener
  reads it) is not a step too, except on a roving group's item and in an open menu, where Reka stops
  arrows that move nothing; the controller's steps never pass that check.
  A component that handles an arrow in a capture listener and still wants nav.ts to step calls
  `keyToNav` before `preventDefault` (`card/ChoiceGroup.vue`).
- A slider owns its arrows except the one past its end (`aria-valuenow` at `aria-valuemin` / `-max`), which
  moves the focus spatially; a held (repeated) ◀ ▶ stops at the end, only a new press leaves the slider.
- An element with a child marked `data-nav-box` is measured at that child, not at its own box: a setting row's
  link covers the whole row and is measured at its ›, so ◀ ▶ reach the row's control.
- Tested in Vitest (`nav.test.ts`, and each component's test through `design-system/components/navHarness.ts`) and in a real browser
  (`scripts/headless/kit-nav.mjs`).

## Text (`i18n/`)

- No visible text in a template or a script: everything goes through vue-i18n (`t()`, `<I18nT>`);
  `en.json` is the reference and fallback, `it.json` has the same keys.
- The backend sends codes and values; `i18n/labels.ts` turns them into text (`errorText`,
  `speedLabel`, `gamepadName`).
- Tone: the Kit's PATTERNS «Testi» (CLAUDE.md «Interface and tone»): an impersonal voice, «tu» only in the
  imperative, a button is a verb that says the result, no exclamation marks; errors say what is wrong and what to do.

## What the scripts hold

`scripts/scan-conventions.mjs` (run by `scripts/check`, `--self-test` first: every rule must fire on its
fixture in `scripts/scan-conventions/`, and `clean.*.fixture` must stay silent). Every rule blocks in
every `.vue` and `.ts` file of `app/src` (`legacy-free` in its `.css` files too). It reads source text, so a comment that quotes a forbidden
class fires too.

| Rule | Forbids | Cannot see |
| --- | --- | --- |
| `literal-colour` | a colour in brackets: `bg-[#fff]`, `text-[rgb(…)]` | colours built at run time, in `style`, named ones (`bg-[red]`) |
| `alpha-modifier` | `bg-ink/50` | — |
| `dark-variant` | `dark:` | — |
| `literal-variant` | `variant="primary"` / `size="…"` on a component | a string through a variable; other closed-set props |
| `raw-control` | `<button>` / `<input>` outside `design-system/components` | render functions, `<component :is>` |
| `style-block` | any `<style>` block | — |
| `arbitrary-length` | px / rem / em in brackets: `w-[13px]`, `top-[calc(100%+4px)]`, `[@media(max-width:900px)]:` | % / vh / vw, `style` bindings, component props (`:size="14"` on an icon), classes built from numbers |
| `arbitrary-scale` | `opacity-[…]`, `z-[…]`, `duration-[…]`, `delay-[…]`, `ease-[…]` | `style` bindings |
| `numeric-scale` | bare-number utilities the theme cannot reset: `opacity-40`, `z-5`, `duration-300`, `border-2`, `outline-offset-2`, `ring-2`, `scale-95` | layout counts are allowed on purpose (`grid-cols-3`, `aspect-3/2`, `rotate-90`) |
| `important` | `w-48!`, `!w-48` | in scripts and `.ts`, a `!` class with no `-` or `:` (`flex!`) |
| `look-only-prop` | a `phone` / `touch` prop used only in `:class` | a prop read in `<script>`, passed down, or of another name |
| `button-name` | a `<Button>` with both `aria-label` and `title` (static or bound) outside `design-system/components`: an icon alone takes `label` (accessible name and Tooltip) | a Button in a render function or `<component :is>`, attributes in a `v-bind="{…}"` object |
| `dead-button` | a `<Button>`, `<Link>`, `<ListItem>`, `<MenuItem>` or `<Card as="button">` outside `design-system/components` and the Kit page with no action: none of `@click` / `@select` / `@pointerdown` / `v-on`, `to`, `type="submit"`, `as-child`, `v-bind="…"`, a static `disabled`; allowed as the only child of RadioGroupItem / Checkbox / a `…Trigger` / `…Close` / an `as-child` tag, as the component's root (the caller's listeners fall through), as another element (`as="div"`), or after `<!-- no-action: why -->` | a handler that does nothing, an emit no parent listens to, a root whose callers pass no listener, a `v-bind` object without one, render functions, `<component :is>`, the Kit page |
| `hand-role` | `role="dialog"`, `alertdialog`, `radio`, `radiogroup`, `checkbox`, `menu`, `menuitem`, `listbox`, `option`, `switch`, `tab`, `tablist` (static or `:role`) outside `design-system/components` | a role set from a script, a render function, a `:role` built from a variable |
| `legacy-free` | anywhere in `app/src`, `.css` files included: the old design system's `design-system-legacy` path (an import, a path) and any `legacy-` name (`p-legacy-12`, `var(--legacy-ink)`, `legacy-glass`) | a name built at run time |

Allowed by construction: values built only from tokens (`calc(100%+var(--spacing-6))`, grid templates
of `fr` / `minmax` / `auto` / `var`), keywords (`text-[length:inherit]`), property lists
(`transition-[background]`). An exception with no token form goes in the scanner's `ALLOWED_LENGTHS`
by exact class, with its reason (empty today).

The rest of Tailwind's default palette and scales (`text-red-500`, `rounded-lg`, `shadow-md`,
`text-sm`, `md:`) generates nothing after the theme reset, so no rule is needed for it.

Other gates on the frontend: `scripts/visible-text.mjs` (hardcoded text in templates), `invoke` only in
`emu.ts`, no emoji, `vue-tsc` (strict, with `noUncheckedIndexedAccess`: an index read is
`T | undefined` until checked), ESLint, Prettier, Vitest.

## What only review holds

- Text built in `<script>` or TypeScript goes through `t()`.
- The look (graphite, accent only on the main action, glass, Lucide icons) and every value the scanner
  cannot see: % / viewport lengths, icon sizes as props, `style` bindings.
- A `phone` / `touch` prop that only changes the look but escapes `look-only-prop`.
- A control does what it says (#112): `dead-button` sees only that an action is bound, not that the
  handler does something or that a parent listens to the event it emits. A feature that is not
  ready is shown disabled with its reason (`settingsUi.notYet`, X05), never live with no effect.
- Which form a button takes (#104: icon + words, the icon alone with `label`, or words), and that its
  icon comes through `icon` rather than the slot (a slot glyph stays only where its size is its own:
  the phone's 24 px chevron, the bell with its badge).
- Clean code: small components with one job, logic in composables and tested pure functions,
  nothing duplicated across screens, names that say what a thing is for.
