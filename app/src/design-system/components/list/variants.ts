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
        'rounded-lg bg-surface in-data-[slot=ed-dialog]:bg-surface-highest touch:rounded-xl tv:rounded-2xl ' +
        // Ridisegno 05: in a Popover's body edge to edge, no ground (bundle.css `.ed-popover__body > .ed-list`).
        // `\_`: Tailwind reads a bare `_` in a bracket as a space.
        'in-data-[slot=ed-popover\\_\\_body]:-mx-4 in-data-[slot=ed-popover\\_\\_body]:rounded-none in-data-[slot=ed-popover\\_\\_body]:bg-transparent',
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
  'before:absolute before:top-0 before:right-0 before:left-4 before:border-t before:border-outline-variant tv:before:left-8',
  '[[data-slot=ed-item]:has(>[data-slot=ed-item\\_\\_lead])+&]:has-[>[data-slot=ed-item\\_\\_lead]]:before:left-item-rule',
  'touch:[[data-slot=ed-item]:has(>[data-slot=ed-item\\_\\_lead])+&]:has-[>[data-slot=ed-item\\_\\_lead]]:before:left-item-rule-touch',
  'tv:[[data-slot=ed-item]:has(>[data-slot=ed-item\\_\\_lead])+&]:has-[>[data-slot=ed-item\\_\\_lead]]:before:left-item-rule-tv',
  'not-[[data-slot=ed-list]>[data-slot=ed-item]+&]:before:hidden',
].join(' ')

// The row: at least 44 · 56 · 96 tall, padding 10 × 16 · 12 × 16 · 20 × 32. A row that does
// something (a <button>) takes the hover veil under a pointer and on the press, the ring inside it
// (rows sit flush), and in TV `surface-bright` with the ring: the whole row is the focus' unit.
// Unavailable: `aria-disabled`, icon and tail at `opacity-muted`, the title in `ink-muted`, the
// reason (the subtitle) full.
export const listItemVariants = cva(
  'group/item relative flex min-h-row-min w-full items-center gap-3 border-0 bg-transparent px-4 py-2.5 text-left font-sans text-ink no-underline touch:min-h-row-min-touch touch:py-3 tv:min-h-row-min-tv tv:px-8 tv:py-5 tv:has-nav-focus:bg-surface-bright ' +
    SEPARATOR,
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

export const ITEM_LEAD = `grid flex-none place-items-center text-ink-muted group-data-[tone=danger]/item:text-danger ${DIMS}`
export const ITEM_LEAD_ICON = 'icon size-icon touch:size-icon-lg tv:size-icon-xl'
// The text column.
export const ITEM_TEXT = 'flex min-w-0 flex-1 flex-col'
export const ITEM_TITLE =
  'truncate text-label font-normal touch:text-label-touch tv:text-label-tv tv:font-book group-aria-disabled/item:text-ink-muted group-data-[tone=danger]/item:text-danger'
export const ITEM_SUB =
  'truncate text-caption text-ink-muted touch:text-caption-touch tv:text-caption-tv'
export const itemTrailVariants = cva(
  `flex flex-none items-center gap-2 font-normal text-ink-muted ${DIMS}`,
  {
    variants: {
      trail: {
        [ListItemTrail.None]: 'text-body touch:text-body-touch tv:text-body-tv',
        [ListItemTrail.Page]: 'text-body touch:text-body-touch tv:text-body-tv',
        [ListItemTrail.Jump]: 'text-caption touch:text-caption-touch tv:text-caption-tv',
      },
    },
    defaultVariants: { trail: ListItemTrail.None },
  },
)
export const ITEM_TRAIL_ICON = 'icon size-icon-sm touch:size-icon tv:size-icon-lg'
