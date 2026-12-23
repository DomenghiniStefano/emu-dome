import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// The two uses of a slot (Kit «SlotTile», «Due usi»).
export const SlotTileUse = {
  // In the Saves and the game's details: an `article` with its own actions («Carica», «…»).
  Card: 'card',
  // In the quick menu's row: one of the slots to choose (a radio, the check when chosen); the
  // actions are under the row. A <button> the caller puts `as-child` under Reka's RadioGroupItem
  // inside a ChoiceGroup.
  Choice: 'choice',
} as const
export type SlotTileUse = (typeof SlotTileUse)[keyof typeof SlotTileUse]

// The tonal veil, radius 16 and padding 8 in every density (bundle.css 1570), 6 between the parts.
// A choice: under a pointer the ink veil (never chosen); chosen, `selected` (1832).
export const slotTileVariants = cva(
  'group/slot relative flex min-w-0 flex-col gap-1.5 rounded-lg bg-tonal p-2 text-left font-sans text-ink',
  {
    variants: {
      use: {
        [SlotTileUse.Card]: '',
        [SlotTileUse.Choice]:
          'cursor-pointer border-0 not-data-[state=checked]:pointer-hover:bg-veil data-[state=checked]:bg-selected data-[state=checked]:text-on-selected',
      },
    },
    defaultVariants: { use: SlotTileUse.Card },
  },
)
export type SlotTileVariants = VariantProps<typeof slotTileVariants>

// The picture: the game's screen on the letterbox, 3:2, radius 8 (1044, 1571). With no picture the
// `save` glyph on the ink at 4 % (1046); empty, the `surface-lowest` well with `plus` (1766, 1924),
// in TV with the dashed `outline` edge too (1767).
export const slotShotVariants = cva(
  'relative grid aspect-3/2 place-items-center overflow-hidden rounded-sm text-ink-faint',
  {
    variants: {
      look: {
        picture: 'bg-letterbox',
        none: 'bg-ink-veil-low',
        empty: 'bg-surface-lowest tv:border-strong tv:border-dashed tv:border-outline',
      },
    },
  },
)
/** The caller's picture fills the frame. */
export const SLOT_PICTURE = 'absolute inset-0 *:block *:size-full *:object-cover'
export const SLOT_GLYPH = 'icon size-(--d-icon)'
/** The Badge on the picture («Rapido»), top left (1339). */
export const SLOT_BADGE = 'absolute top-1 left-1'
export const SLOT_NAME =
  'm-0 truncate text-(length:--d-label-fs) leading-(--d-label-lh) font-medium'
export const SLOT_WHEN =
  'm-0 min-w-0 truncate text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal tv:font-medium tabular-nums text-ink-muted'
/** `when` and, after it, the warning's triangle (UX decision 36), on one line. */
export const SLOT_META = 'flex min-w-0 items-center gap-1'
/** The warning: the triangle alone, its text the accessible name (visually hidden) and Tooltip. */
export const SLOT_WARNING = 'inline-flex flex-none rounded-xs'
/** The triangle as the Field note's warning draws it: as tall as the caption's line, `warning`. */
export const SLOT_WARNING_ICON = 'icon size-(--d-caption-lh) p-px text-warning'
export const SLOT_WARNING_NAME = 'sr-only'
export const SLOT_ACTIONS = 'mt-auto flex gap-1 pt-1'
// The check of the chosen slot: 24 in `selected-mark`, 4 from the corner, concentric with the
// slot's 16 (1833), its tick 16 (1835).
export const SLOT_CHECK =
  'absolute top-1 right-1 hidden size-check place-items-center rounded-full bg-selected-mark text-on-selected-mark group-data-[state=checked]/slot:grid'
export const SLOT_CHECK_GLYPH = 'size-4 stroke-3'

// How the slots are laid out (`ed-slots` and its modifiers).
export const SlotTilesForm = {
  // The Saves, the game's details: columns of at least 160 · 140 · 240 (1039).
  Grid: 'grid',
  // The quick menu's row (`ed-slots--strip`): five columns; on the phone a row that scrolls
  // sideways from edge to edge of the sheet, slots of 120 (1040, 1062, 1063).
  Strip: 'strip',
  // «Tutti gli slot» in the quick menu's panel (`ed-slots--panel`): four columns, on the phone the
  // grid's, in TV six (1335-1337).
  Panel: 'panel',
} as const
export type SlotTilesForm = (typeof SlotTilesForm)[keyof typeof SlotTilesForm]

export const slotTilesVariants = cva('grid gap-(--d-slots-gap)', {
  variants: {
    form: {
      [SlotTilesForm.Grid]: 'grid-cols-slots',
      [SlotTilesForm.Strip]:
        'grid-cols-5 touch:flex touch:snap-x touch:snap-mandatory touch:overflow-x-auto touch:-mx-(--d-qm-pad-x) touch:px-(--d-qm-pad-x) touch:py-1 touch:scroll-px-(--d-qm-pad-x) touch:*:w-slot-strip touch:*:flex-none touch:*:snap-start',
      [SlotTilesForm.Panel]: 'grid-cols-4 touch:grid-cols-slots tv:grid-cols-6',
    },
  },
  defaultVariants: { form: SlotTilesForm.Grid },
})
export type SlotTilesVariants = VariantProps<typeof slotTilesVariants>
