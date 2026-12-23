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

export const listVariants = cva('flex flex-col overflow-hidden font-sans', {
  variants: {
    shape: {
      [ListShape.Grouped]:
        // In a Dialog it keeps its height and the body scrolls: clipping, it would shrink instead
        // and cut its last rows (as the quick menu's MenuList).
        'rounded-(--d-r-card) bg-surface in-data-[slot=ed-dialog]:flex-none in-data-[slot=ed-dialog]:bg-surface-highest ' +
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
// a large control tall at least, the row's own padding-block (`--d-row-py`, bundle.css 1462), 8 in (TV 16, 20 between head and text: `--d-palette-*`), the pointer's veil; the active
// one (`aria-selected`: the field keeps the focus) with the ring inside, none on the phone; the
// head one column for covers and icons; the value in `caption`. `in-palette-results:` lives in
// index.css (its selector outweighs the row's own classes).
const IN_PALETTE =
  'in-palette-results:min-h-(--d-ctl-lg) in-palette-results:cursor-pointer in-palette-results:rounded-sm in-palette-results:gap-(--d-palette-gap) in-palette-results:px-(--d-palette-in) in-palette-results:pointer-hover:bg-tonal-hover in-palette-results:aria-selected:outline-solid in-palette-results:aria-selected:outline-(length:--d-ring) in-palette-results:aria-selected:-outline-offset-(--d-ring) in-palette-results:aria-selected:outline-focus-ring touch:in-palette-results:aria-selected:outline-none'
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
