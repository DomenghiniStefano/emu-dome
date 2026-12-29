import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'
import { FOUND } from '@/design-system/components/setting'

// Kit «SettingRow» (DS v2): one setting in a group of rows (`ed-list`, beside ListItems): its name,
// what it does, the control, and where the value comes from. The ListItem's sizes (at least 44 · 56
// · 96, padding 10 × 16 · 12 × 16 · 20 × 32), name and control 24 apart (12 on the phone).

// Where the control goes (Kit «Dove va il controllo»).
export const SettingLayout = {
  // Beside the name on the desktop, under it at the whole width on the phone and in TV: Segmented,
  // Select, Slider, Input, DateTimeField, the accent circles.
  Beside: 'beside',
  // Beside in every density (`ed-setting__control--keep`): Switch, Button, a value.
  Keep: 'keep',
  // Under the name in every density (`ed-setting--under`): choice cards, lists, an ordered choice.
  Under: 'under',
  // Ridisegno 24 (not a Kit name): a button that opens something (an editor, a file's picker, an
  // action) beside the name on the desktop (`--keep`, r11 «Righe che aprono gli editor» -d) and in
  // TV, under it on the phone, where those frames (-p, «Controlli di riga» -p) draw no `--keep`.
  Action: 'action',
} as const
export type SettingLayout = (typeof SettingLayout)[keyof typeof SettingLayout]

// The separator between two rows of a list (a SettingRow after a SettingRow or a ListItem), from
// the row's padding to its right edge (bundle.css `.ed-list > :is(.ed-setting,.ed-item) +
// .ed-setting::before`).
const SEPARATOR =
  'before:absolute before:top-0 before:right-0 before:left-(--d-card-pad) before:border-t before:border-outline-variant not-[[data-slot=ed-list]>:is([data-slot=ed-item],[data-slot=ed-setting])+&]:before:hidden'

// The row. In TV it is the focus' unit: `surface-bright` and the ring on the whole row while its
// control has the focus (the control draws none, styles/focus.css). A row that is its Switch's
// label (`label.ed-setting`) is pressed anywhere: the hover veil under a pointer and on the press,
// the ring on the row. Highlighted (`is-focus`, the arrival from a search): the ring in every
// density. Unavailable or locked: no veil, the pointer says it.
export const settingRowVariants = cva(
  `group/setting relative box-border flex min-h-(--d-row-min) gap-x-6 gap-y-3 px-(--d-card-pad) py-(--d-row-py) font-sans text-ink touch:gap-x-3 tv:has-nav-focus:rounded-sm tv:has-nav-focus:bg-surface-bright tv:has-nav-focus:outline-solid tv:has-nav-focus:outline-(length:--d-ring) tv:has-nav-focus:-outline-offset-(--d-ring) tv:has-nav-focus:outline-focus-ring ${SEPARATOR}`,
  {
    variants: {
      layout: {
        [SettingLayout.Beside]:
          'items-start touch:flex-col touch:items-stretch tv:flex-col tv:items-stretch',
        [SettingLayout.Keep]: 'items-start',
        [SettingLayout.Under]: 'flex-col items-stretch',
        [SettingLayout.Action]: 'items-start touch:flex-col touch:items-stretch',
      },
      label: { true: '', false: '' },
      unavailable: { true: '', false: '' },
      // Ridisegno 2 · 03 (`is-found`): the row opened from a search result, an ink edge of 2 inside
      // for 2 s (SettingRow's timer), in every density.
      highlighted: { true: FOUND, false: '' },
      // Ridisegno 2 · 03 (`ed-setting--go`): the whole row opens a page (`ed-setting__go`, its
      // first child, under the rest), room on the right for its ›; under a pointer on the link the
      // row takes the hover veil. The text lets the press through to the link; the control and
      // the origin's Button stay above it and work as always.
      go: {
        true: 'pr-(--d-setting-go-pad) pointer-hover:has-setting-go-hover:bg-state-hover setting-text:pointer-events-none setting-control:relative setting-control:z-raised setting-origin-btn:pointer-events-auto setting-origin-btn:relative setting-origin-btn:z-raised',
        false: '',
      },
    },
    compoundVariants: [
      {
        label: true,
        unavailable: false,
        class: `cursor-pointer pointer-hover:bg-tonal-hover active:bg-tonal-hover has-nav-focus:outline-solid has-nav-focus:outline-(length:--d-ring) has-nav-focus:-outline-offset-(--d-ring) has-nav-focus:outline-focus-ring`,
      },
      { label: true, unavailable: true, class: 'cursor-not-allowed' },
    ],
    defaultVariants: {
      layout: SettingLayout.Beside,
      label: false,
      unavailable: false,
      highlighted: false,
      go: false,
    },
  },
)
export type SettingRowVariants = VariantProps<typeof settingRowVariants>

// The text column: centred on the control, at the top when a line goes under the name (the origin);
// where the control goes under it, the whole width.
export const settingTextVariants = cva('flex min-w-0 flex-1 flex-col gap-0.5', {
  variants: {
    top: { true: 'self-start', false: 'self-center' },
    layout: {
      [SettingLayout.Beside]: 'touch:self-stretch tv:self-stretch',
      [SettingLayout.Keep]: '',
      [SettingLayout.Under]: 'self-stretch',
      [SettingLayout.Action]: 'touch:self-stretch',
    },
  },
  defaultVariants: { top: false, layout: SettingLayout.Beside },
})

// The name: `label` at 400 (TV 450); locked in `ink-muted`; not there yet at `opacity-disabled`,
// its Badge at full.
export const settingTitleVariants = cva(
  'text-(length:--d-label-fs) leading-(--d-label-lh) font-normal tv:font-book',
  {
    variants: {
      locked: { true: 'text-ink-muted', false: '' },
      soon: { true: 'opacity-disabled', false: '' },
    },
    defaultVariants: { locked: false, soon: false },
  },
)
// What it does, in one sentence: `caption` in `ink-muted` (TV 500).
export const settingDescVariants = cva(
  'm-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal tv:font-medium text-ink-muted',
  {
    variants: { soon: { true: 'opacity-disabled', false: '' } },
    defaultVariants: { soon: false },
  },
)
// The value under the name in a game's summary (`ed-setting__value`): `body`, whole.
export const SETTING_VALUE =
  'm-0 text-(length:--d-body-fs) leading-(--d-body-lh) font-normal text-ink'
// The same on a row locked or not there yet: `ink-muted`.
export const SETTING_VALUE_MUTED =
  'm-0 text-(length:--d-body-fs) leading-(--d-body-lh) font-normal text-ink-muted'
// Ridisegno 25g: the chosen option under the name of a row that opens the phone's sheet (Kit
// Select «Telefono», `ed-item__sub`): `caption` in `ink-muted`, cut with an ellipsis.
export const SETTING_CHOSEN =
  'm-0 truncate text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal tv:font-medium text-ink-muted'
// Ridisegno 2 · 03 (`a.ed-setting__go`): the link over the whole row, its › at the top right on
// the name's line, `ink-muted` (`ink` under a pointer); the ring inside the row.
// It takes the row's radius (`border-radius:inherit`), so its inset ring follows the row's corners.
// A step measures it at its › (`data-nav-box`, nav.ts), so the control above it is reached by ◀ ▶.
export const SETTING_GO =
  'absolute inset-0 rounded-inherit text-ink-muted cursor-pointer pointer-hover:text-ink'
// A value shown still on such a row is no control: a press on it goes through to the link (its
// summary's reset Button still takes its own).
export const SETTING_GO_STILL = 'pointer-events-none [&_[data-slot=ed-btn]]:pointer-events-auto'
export const SETTING_GO_ICON =
  'icon absolute top-(--d-setting-go-top) right-(--d-card-pad) size-(--d-icon)'
// Ridisegno 2 · 03 (`ed-setting__override`, «Chi vince»): one sentence on a row where another level
// wins, after the `layers` icon (16, TV 24, `ink-muted`), `caption` in `ink`, no action.
export const SETTING_OVERRIDE =
  'mt-1 mb-0 flex items-start gap-1.5 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink'
export const SETTING_OVERRIDE_ICON =
  'icon mt-(--d-setting-override-top) size-(--d-setting-override-icon) flex-none text-ink-muted'
// The lock and why, side by side: the reason wraps beside the icon, never under it.
export const SETTING_LOCK = 'icon size-(--d-icon) flex-none'
export const SETTING_REASON = 'min-w-0 flex-1'

// A field beside the name is 240 wide, the whole width where it goes under (`--d-setting-field-w`);
// on the phone a Segmented takes the whole width, its options sharing what their words leave
// (bundle.css 655, 684-686; a11-047, 049: «Bilanciata» wider than «Bassa»). The options keep 8 at their sides, the rest of the room shared by
// `flex-auto`: with 16 the speed's «Audio fuori da 1×» (a11-049) wants 336 of the 329 a 393 phone has and
// fell back to radios (useSegmentsFit).
const FIELDS =
  '[&>:is([data-slot=ed-select],[data-slot=ed-input],[data-slot=ed-slider],[data-slot=ed-datetime])]:w-(--d-setting-field-w) touch:[&>[data-slot=ed-seg]]:flex touch:[&>[data-slot=ed-seg]]:w-full touch:[&>[data-slot=ed-seg]>*]:flex-auto touch:[&>[data-slot=ed-seg]>*]:px-2'
// Locked or not there yet, the control fades as a whole: what inside it says it is unavailable
// does not fade again, and every part of it says it cannot be pressed (bundle.css 672, 673).
const NO_SECOND_FADE =
  '[&_:is(:disabled,[aria-disabled=true],[data-slot=ed-slider],[data-slot=ed-choice])]:opacity-100 [&_*]:cursor-not-allowed'

// The control: never shrunk, at most 55 % of the row, as tall as a name and its line so it does not
// move when «Modificato» and «Ripristina» come; under the name, the whole width.
export const settingControlVariants = cva(`flex flex-none items-center gap-2 ${FIELDS}`, {
  variants: {
    layout: {
      // Beside: at most 55 % and as tall as the name's lines; each layout sets its own, so no two
      // classes of one property meet (their order in the CSS is not the variants' order).
      [SettingLayout.Beside]:
        'max-w-setting-control min-h-(--d-setting-control-min) touch:max-w-none touch:min-h-0 tv:max-w-none tv:min-h-0',
      [SettingLayout.Keep]: 'max-w-setting-control min-h-(--d-setting-control-min)',
      [SettingLayout.Under]: 'flex-wrap',
      [SettingLayout.Action]:
        'max-w-setting-control min-h-(--d-setting-control-min) touch:max-w-none touch:min-h-0',
    },
    fade: {
      none: '',
      locked: `opacity-muted ${NO_SECOND_FADE}`,
      soon: `opacity-disabled ${NO_SECOND_FADE}`,
    },
  },
  defaultVariants: { layout: SettingLayout.Beside, fade: 'none' },
})

// An ordered choice (`ed-order`): the chosen items in a row with their number, no ground (they are
// not pressed one by one), and «Modifica l'elenco» after them.
export const ORDER = 'm-0 flex list-none flex-wrap gap-2 p-0'
export const ORDER_ITEM =
  'inline-flex h-(--d-ctl-sm) items-center gap-1.5 pr-1 text-(length:--d-label-fs) leading-(--d-label-lh)'
export const ORDER_NUM =
  'inline-grid h-(--d-order-num) min-w-(--d-order-num) place-items-center self-center rounded-xs bg-order-num text-(length:--d-caption-fs) leading-none text-ink-muted tabular-nums'
// In its Dialog a row's Checkbox takes the row's width.
export const ORDER_CHOICE = 'min-w-0 flex-1'

// The accent circles (`ed-swatches`): one circle per accent, the density's control wide (28 · 48 ·
// 64, on the phone already the touch area), the chosen one with the tick in its own `on-accent`,
// half its size; the chosen accent's name after them.
export const SWATCHES =
  'inline-flex flex-wrap items-center gap-x-(--d-swatches-gap) gap-y-(--d-gap)'
export const SWATCH_SET = 'inline-flex items-center gap-(--d-swatch-gap)'
export const SWATCH =
  'group/swatch relative box-border inline-grid size-(--d-ctl) flex-none cursor-pointer place-items-center rounded-full border-0 bg-accent p-0 text-on-accent inset-ring inset-ring-swatch-edge forced-color-adjust-none not-aria-checked:not-aria-disabled:pointer-hover:scale-(--scale-swatch-hover) not-aria-disabled:active:scale-(--scale-press) aria-disabled:cursor-not-allowed motion-ok:transition-transform motion-ok:duration-fast motion-ok:ease-out'
export const SWATCH_TICK =
  'icon size-(--d-swatch-glyph) stroke-3 invisible group-aria-checked/swatch:visible'
// 400 in TV too: bundle.css 1227 sets no weight, not in the TV 500 list (1640).
export const SWATCH_NAME =
  'min-w-swatch-name text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted'

// Ridisegno 2 · 03: `ed-modcount` (bundle.css additions): the caption at 500 in `danger`, its dot
// (`--d-dot`) in the same colour, 6 apart, on one line.
export const MOD_COUNT =
  'inline-flex items-center gap-1.5 font-sans text-(length:--d-caption-fs) leading-(--d-caption-lh) font-medium whitespace-nowrap text-danger before:size-(--d-dot) before:flex-none before:rounded-full before:bg-current'
