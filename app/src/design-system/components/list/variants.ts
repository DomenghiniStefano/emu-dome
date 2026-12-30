import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «ListItem» (DS v2): the group of rows (`ed-list`) and its row (`ed-item`).

// How a group of rows sits on the page.
export const ListShape = {
  // A tonal group on `surface`, no edge, the card's radius (16 · 20 · 28). In a Dialog it is one
  // level higher (`surface-highest`).
  Grouped: 'grouped',
  // Edge to edge (`ed-list--flush`): no ground, no radius; on the phone beyond the page's margins
  // (the Library).
  Flush: 'flush',
} as const
export type ListShape = (typeof ListShape)[keyof typeof ListShape]

// It never shrinks below its rows: clipping, in a page's or a Dialog's flex column it would be
// squashed (to 0 in TV) instead of letting the column scroll.
export const listVariants = cva('flex min-h-fit flex-col overflow-hidden font-sans', {
  variants: {
    shape: {
      [ListShape.Grouped]:
        'rounded-(--d-r-card) bg-surface in-data-[slot=ed-dialog]:bg-surface-highest ' +
        // Ridisegno 05: in a Popover's body edge to edge, no ground (bundle.css `.ed-popover__body > .ed-list`).
        // `in-popover-body:` lives in index.css: a `__` in a class's brackets never matches (#460).
        'in-popover-body:-mx-4 in-popover-body:rounded-none in-popover-body:bg-transparent',
      [ListShape.Flush]: 'touch:-mx-layout-margin-touch',
    },
  },
  defaultVariants: { shape: ListShape.Grouped },
})
export type ListVariants = VariantProps<typeof listVariants>

// What the row's tail says, after its value if any.
export const ListItemTrail = {
  // Nothing of its own: a value, or the caller's control in the `trail` slot.
  None: 'none',
  // It opens a page: `chevron-right`.
  Page: 'page',
  // It opens a page that lives in another section (`ed-item--jump`): the section's name and
  // `arrow-up-right`, so the change of section is known before the press (PATTERNS «Una sezione
  // che porta in un'altra»).
  Jump: 'jump',
} as const
export type ListItemTrail = (typeof ListItemTrail)[keyof typeof ListItemTrail]

export const ListItemTone = {
  Neutral: 'neutral',
  // A destructive action in a list: title and icon in `danger`; it asks for a confirmation.
  Danger: 'danger',
} as const
export type ListItemTone = (typeof ListItemTone)[keyof typeof ListItemTone]

// The separator, between two rows that are a list's own children only, from the row's padding to
// its right edge; from the text when both rows have an icon (bundle.css `.ed-item:has(>
// .ed-item__lead) + .ed-item:has(> .ed-item__lead)`). A cover's inset comes with the game row.
const SEPARATOR = [
  'before:absolute before:top-0 before:right-0 before:left-(--d-card-pad) before:border-t before:border-outline-variant',
  'lead-after-lead:before:left-(--d-item-rule)',
  // Ridisegno 07: after a SettingRow too (`.ed-list > .ed-setting + .ed-item`).
  'not-[[data-slot=ed-list]>:is([data-slot=ed-item],[data-slot=ed-setting])+&]:before:hidden',
].join(' ')

// Ridisegno 11: a row among the search's results (bundle.css `.ed-palette .ed-item*`): radius 8,
// a large control tall at least (the phone's 64), the row's own padding-block (`--d-row-py`, bundle.css 1462), 8 in (phone 16 and 16 between head and text, TV 16 and 20: `--d-palette-*`), the pointer's veil; the active
// one (`aria-selected`: the field keeps the focus) with the ring inside, none on the phone; the
// head one column for covers and icons; the value in `caption`. `in-palette-results:` lives in
// index.css (its selector outweighs the row's own classes).
const IN_PALETTE =
  'in-palette-results:min-h-(--d-palette-row) in-palette-results:cursor-pointer in-palette-results:rounded-sm in-palette-results:gap-(--d-palette-gap) in-palette-results:px-(--d-palette-in) in-palette-results:pointer-hover:bg-tonal-hover in-palette-results:aria-selected:outline-solid in-palette-results:aria-selected:outline-(length:--d-ring) in-palette-results:aria-selected:-outline-offset-(--d-ring) in-palette-results:aria-selected:outline-focus-ring touch:in-palette-results:aria-selected:outline-none'
const LEAD_IN_PALETTE = 'in-palette-results:min-w-(--d-palette-lead)'
const TRAIL_IN_PALETTE =
  'in-palette-results:text-(length:--d-caption-fs) in-palette-results:leading-(--d-caption-lh)'

// The row: at least 44 · 56 · 96 tall, padding 10 × 16 · 12 × 16 · 20 × 32. A row that does
// something (a <button>) takes the hover veil under a pointer and on the press, the ring inside it
// (rows sit flush), and in TV `surface-bright` with the ring: the whole row is the focus' unit.
// Unavailable: `aria-disabled`, icon and tail at `opacity-muted`, the title in `ink-muted`, the
// reason (the subtitle) full.
export const listItemVariants = cva(
  'group/item relative flex min-h-(--d-row-min) w-full items-center gap-3 border-0 bg-transparent px-(--d-card-pad) py-(--d-row-py) text-left font-sans text-ink no-underline tv:has-nav-focus:bg-surface-bright ' +
    SEPARATOR +
    ' ' +
    IN_PALETTE,
  {
    variants: {
      interactive: {
        true: 'cursor-pointer not-aria-disabled:active:bg-tonal-hover not-aria-disabled:pointer-hover:bg-tonal-hover aria-disabled:cursor-not-allowed motion-ok:transition-[background-color] motion-ok:duration-fast motion-ok:ease-out tv:nav-focus:bg-surface-bright',
        false: '',
      },
      // Running text instead of a title: the icon stays at the first line.
      text: {
        true: 'items-start',
        false: '',
      },
    },
    defaultVariants: { interactive: true, text: false },
  },
)
export type ListItemVariants = VariantProps<typeof listItemVariants>

const DIMS = 'group-aria-disabled/item:opacity-muted'

export const ITEM_LEAD = `grid flex-none place-items-center text-ink-muted group-data-[tone=danger]/item:text-danger ${DIMS} ${LEAD_IN_PALETTE}`
export const ITEM_LEAD_ICON = 'icon size-(--d-icon-solo)'
// The text column.
export const ITEM_TEXT = 'flex min-w-0 flex-1 flex-col'
export const ITEM_TITLE =
  'truncate text-(length:--d-label-fs) leading-(--d-label-lh) font-normal tv:font-book group-aria-disabled/item:text-ink-muted group-data-[tone=danger]/item:text-danger'
export const ITEM_SUB =
  'truncate text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal tv:font-medium text-ink-muted'
export const itemTrailVariants = cva(
  `flex flex-none items-center gap-2 font-normal text-ink-muted ${DIMS} ${TRAIL_IN_PALETTE}`,
  {
    variants: {
      trail: {
        [ListItemTrail.None]: 'text-(length:--d-body-fs) leading-(--d-body-lh)',
        [ListItemTrail.Page]: 'text-(length:--d-body-fs) leading-(--d-body-lh)',
        [ListItemTrail.Jump]: 'text-(length:--d-caption-fs) leading-(--d-caption-lh)',
      },
    },
    defaultVariants: { trail: ListItemTrail.None },
  },
)
export const ITEM_TRAIL_ICON = 'icon size-(--d-icon)'

// Ridisegno 2 · 03 (`ed-item--cheat`, DS.md «Cheat»): a cheat's row, the name at 500 (in `ink` on or
// off), its format and lines under it; at its end the Switch named by the name and «…».
export const CHEAT_ROW =
  'cheat-focus:outline-solid cheat-focus:outline-(length:--d-ring) cheat-focus:-outline-offset-(--d-ring) cheat-focus:outline-focus-ring cheat-focus:tv:bg-surface-bright'
export const CHEAT_TITLE = 'font-medium'
export const CHEAT_TRAIL = 'flex items-center gap-1'
// `ed-item__switch`: the Switch with room around it, its touch area 48 on the phone (`ed-hit`).
export const CHEAT_SWITCH = 'relative inline-flex cursor-pointer items-center px-2 ed-hit'

// Ridisegno 2 · 03 (`ed-item--notice`, DS.md «Centro notifiche»): a notification, the head at the
// top, 12 above and below, 4 at the end (8 in the computer's Popover). After another notice the
// separator starts after the round head.
export const NOTICE_ITEM =
  'items-start gap-3 py-3 pe-1 in-popover-body:pe-2 [[data-item=notice]+&]:before:left-(--d-notice-rule) in-popover-body:[[data-item=notice]+&]:before:left-(--d-notice-rule-popover)'
// The round head on `tonal` (40, 32 in the Popover), the type's icon 20 (16) in `ink-muted`,
// `ink` while unread.
export const NOTICE_LEAD =
  'relative grid size-10 flex-none place-items-center rounded-full bg-tonal text-ink-muted in-popover-body:size-8 group-data-unread/item:text-ink'
export const NOTICE_LEAD_ICON = 'icon size-5 in-popover-body:size-4'
// `ed-notice__dot`: unread, `accent-text` at the head's corner (10, 8 in the Popover), on a ring of
// the ground.
export const NOTICE_DOT =
  'absolute top-0 right-0 hidden size-2.5 rounded-full bg-accent-text ring-(length:--border-width-strong) ring-surface in-popover-body:size-2 in-popover-body:ring-surface-sheet group-data-unread/item:block'
export const NOTICE_BODY = 'flex min-w-0 flex-1 flex-col gap-0.5 pt-px'
// Title up to two lines (600 while unread), text up to two in `ink-muted` (`ink` while unread),
// the time on its own line with tabular figures; smaller in the Popover.
export const NOTICE_TITLE =
  'm-0 line-clamp-2 text-notice-title text-ink text-pretty in-popover-body:text-body group-data-unread/item:font-semibold'
export const NOTICE_TEXT =
  'm-0 line-clamp-2 text-body text-ink-muted text-pretty in-popover-body:text-caption-touch group-data-unread/item:text-ink'
export const NOTICE_TIME =
  'm-0 text-caption-touch text-ink-muted tabular-nums in-popover-body:text-caption'
// `ed-notice__actions`: «Leggi» and the like under the time. On the phone the row runs under the
// trail (48 at least, above it): «Impostazioni audio» stays whole on a 360 screen.
export const NOTICE_ACTIONS =
  'mt-2 flex flex-wrap items-center gap-2 touch:-me-12 in-popover-body:mt-1 in-popover-body:me-0 empty:hidden'
// `ed-notice__trail`: check «Segna come letta» (in `ink`) then × «Elimina», always last, at the top
// right; 48 on the phone, 28 on the computer.
export const NOTICE_TRAIL =
  '-me-1 -mt-1.5 flex flex-none items-start in-popover-body:m-0 in-popover-body:gap-1'
export const NOTICE_TRAIL_BUTTON = 'touch:size-12'
export const NOTICE_READ = 'text-ink'
// «Da leggere · » before the time, for the screen reader only.
export const NOTICE_SR = 'sr-only'

// Ridisegno 2 · 03: «Come funziona» (`ed-howto`, DS.md): rows of text with their icon that do
// nothing, two columns on the computer and in TV (the last one alone across both), a line between
// the rows of a column instead of the list's separators.
export const HOWTO = 'not-touch:grid not-touch:grid-cols-2'
export const HOWTO_ITEM =
  'cursor-default border-0 not-touch:border-t not-touch:border-solid not-touch:border-outline-variant not-touch:before:hidden not-touch:nth-[-n+2]:border-t-0 not-touch:last:odd:col-span-2'
export const HOWTO_TEXT = 'm-0 text-(length:--d-body-fs) leading-(--d-body-lh) text-ink'
