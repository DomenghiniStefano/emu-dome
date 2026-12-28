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
// The check of the chosen slot: 24, 4 from the corner, concentric with the slot's 16 (1833), its
// tick 16 (1835). Ridisegno 2 · 04 (bundle.css 3369-3370): as the Radio, `accent` with the
// `on-accent` tick, in the light theme a 1.5 `accent-text` ring.
export const SLOT_CHECK =
  'absolute top-1 right-1 hidden size-check place-items-center rounded-full bg-accent text-on-accent light:inset-ring-(length:--border-width-check) light:inset-ring-accent-text group-data-[state=checked]/slot:grid'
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

// ---- Ridisegno 2 · 04: the slot list, row and strip (DS.md §4 «SlotTile · SlotRow · SlotStrip»,
// bundle-aggiunte-dal-v2.2.css 801-866 and the later rules named beside each constant). They take
// the place of SlotTile / SlotTiles (`ed-slot`, `ed-slots`), which stay until the screens move.

/** Where a slot list is: the quick menu (`Menu`: a radio choice, the check on the chosen one, the
 * free slot last) or the game's details (`Game`, `ed-slotlist--game`: no radio, the whole row
 * opens the slot, «Gioca da qui» and «…» at its end, the 3 newest then «Mostra altri N»). */
export const SlotListForm = { Menu: 'menu', Game: 'game' } as const
export type SlotListForm = (typeof SlotListForm)[keyof typeof SlotListForm]

/** The game's details show the 3 newest slots, the others behind «Mostra altri N» (1613). */
export const SLOTS_SHOWN = 3
/** The FLIP move after a save: 280 (`--dur-3`), the list taking no taps meanwhile (1279-1290). */
export const SLOT_MOVE_MS = 280
export const SLOT_MOVE = 'ed-slot-move'

export const SLOT_LIST_BLOCK = 'flex flex-col gap-(--d-slotlist-gap)'
export const slotListVariants = cva('m-0 flex list-none flex-col gap-(--d-slotlist-gap) p-0', {
  variants: { reordering: { true: 'pointer-events-none', false: '' } },
  defaultVariants: { reordering: false },
})
/** «Mostra altri N» under the game's list, on its start (1614-1621); TV in `ink`. */
// Open it is a button that showed and hides, not an open menu: no fill but the hover, press and
// focus ones (the last slot rule of bundle-aggiunte-dal-v2.2.css).
export const SLOT_LIST_MORE =
  'self-start tv:text-ink aria-expanded:not-hover:not-active:not-focus-visible:not-data-nav-focus:bg-transparent'

// A row (801-847): picture · words · end, on the tonal veil, the field's radius; chosen (a radio
// checked inside it): the `selected` veil and a 2 `ink` edge in every theme, «quando» in `ink`
// (994). Empty: low, no picture, a 1 `line` edge, «Slot 3 · Vuoto» on one line. The focus ring is
// the row's while its hit has the focus (`slotrow-focus:`), as a game row's.
export const slotRowVariants = cva(
  'group/slotrow relative box-border grid min-h-(--d-slot-row) items-center rounded-(--d-r-field) font-sans text-ink slotrow-focus:outline-solid slotrow-focus:outline-(length:--d-ring) slotrow-focus:outline-offset-(--d-ring-off) slotrow-focus:outline-focus-ring has-data-[state=checked]:bg-selected has-data-[state=checked]:inset-ring-(length:--border-width-strong) has-data-[state=checked]:inset-ring-ink',
  {
    variants: {
      empty: {
        false:
          'grid-cols-(--slotrow-cols) gap-x-(--d-slotrow-gap) bg-tonal px-(--d-slotrow-pad) py-(--d-slotrow-pad-y)',
        true: 'min-h-(--d-slot-empty) grid-cols-(--slotrow-empty-cols) gap-x-(--d-slotrow-gap) bg-transparent py-1 pr-(--d-slotrow-empty-pr) pl-(--d-slotrow-empty-pl) inset-ring-(length:--border-width) inset-ring-outline-variant',
      },
      // The game's list: the row lit under a pointer and pressed (1521-1525).
      game: {
        true: 'pointer-hover:has-[[data-slot=ed-slotrow__hit]:hover]:bg-tonal-hover has-[[data-slot=ed-slotrow__hit]:active]:bg-tonal-press',
        false: '',
      },
    },
    defaultVariants: { empty: false, game: false },
  },
)
/** The row's hit (a radio in the menu, the open button in the game's list, 813, 1520): it holds the
 * name, when and warning, so its focus box is the words alone and the controller steps from it to
 * «Rendi rapido» below and to ▷ and «…» beside it (nav.ts refuses a target inside the source's box);
 * its click area is the whole row (`before:inset-0` against the row), under the end's buttons and
 * the action, which come after it. Its ring is the row's (`data-ring=inner`, `slotrow-focus:`). */
export const slotRowHitVariants = cva(
  'm-0 flex min-w-0 cursor-pointer appearance-none border-0 bg-transparent p-0 text-left font-inherit text-inherit before:absolute before:inset-0 before:rounded-(--d-r-field)',
  {
    variants: {
      empty: { false: 'flex-col gap-0.5', true: 'flex-row items-baseline gap-2' },
    },
    defaultVariants: { empty: false },
  },
)
/** A slot's picture (566-567): the game's screen covering it in whole pixels, its middle kept, or
 * its top (`top`, `ed-shot--top`: a DS game's upper screen). */
export const slotRowShotVariants = cva(
  'pointer-events-none relative aspect-3/2 w-(--d-slot-thumb) overflow-hidden rounded-(--d-r-slot-shot) bg-letterbox *:block *:size-full *:object-cover *:pixelated',
  { variants: { top: { true: '*:object-top', false: '' } }, defaultVariants: { top: false } },
)
export const SLOT_ROW_TEXT = 'flex min-w-0 flex-col items-start gap-0.5'
/** «Rendi rapido» under the words (bundle.css `.ed-slotrow__text > .ed-btn`): over the row's hit, at
 * its own width, 2 lower, its pill's padding hanging into the margin so its icon lines up. */
export const SLOT_ROW_ACTION = 'relative z-raised mt-0.5 -ml-(--d-pad-x-sm) flex self-start'
export const SLOT_ROW_NAME =
  'm-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-(length:--d-label-fs) leading-(--d-label-lh) font-medium'
export const SLOT_ROW_WHEN =
  'm-0 text-(length:--d-caption-fs) leading-(--d-caption-lh) text-ink-muted tabular-nums group-has-data-[state=checked]/slotrow:text-ink'
export const SLOT_ROW_WARN =
  'flex items-center gap-1 text-(length:--d-caption-fs) leading-(--d-caption-lh) text-ink'
export const SLOT_ROW_WARN_ICON = 'icon size-(--d-slot-warn) text-warning'
/** The end: over the hit (826-827); in the game's list its icons `ink`, 4 apart (0 on the phone,
 * 8 in TV, 1526-1530). */
export const slotRowTrailVariants = cva('relative flex items-center', {
  variants: {
    game: { true: 'gap-(--d-slotrow-trail-gap) *:text-ink', false: 'gap-2' },
  },
  defaultVariants: { game: false },
})
export const SLOT_ROW_CHECK =
  'pointer-events-none hidden size-(--d-slot-check) place-items-center rounded-full bg-accent text-on-accent light:inset-ring-(length:--border-width-check) light:inset-ring-accent-text group-has-data-[state=checked]/slotrow:grid'
export const SLOT_ROW_CHECK_GLYPH = 'size-(--d-slot-check-glyph) stroke-3'

// A slot tag (849-856, 995, 1040): «Rapido» full and neutral with the bolt, the automatic slot's
// interval («Ogni 5 min») faint; on a chosen row the interval is a 1 `line-strong` thread.
export const SlotTagKind = { Quick: 'quick', Auto: 'auto' } as const
export type SlotTagKind = (typeof SlotTagKind)[keyof typeof SlotTagKind]
export const slotTagVariants = cva(
  'inline-flex h-(--d-tag-h) items-center gap-(--d-tag-gap) rounded-full pr-(--d-tag-pr) pl-(--d-tag-pl) font-sans text-(length:--d-caption-fs) leading-none font-medium whitespace-nowrap',
  {
    variants: {
      kind: {
        [SlotTagKind.Quick]: 'bg-surface-inverse text-ink-inverse',
        [SlotTagKind.Auto]:
          'bg-tonal text-ink group-has-data-[state=checked]/slotrow:bg-transparent group-has-data-[state=checked]/slotrow:inset-ring-(length:--border-width) group-has-data-[state=checked]/slotrow:inset-ring-outline',
      },
    },
    defaultVariants: { kind: SlotTagKind.Auto },
  },
)
export const SLOT_TAG_ICON = 'size-(--d-tag-icon)'

// The strip (860-866): the first level of the quick menu on the computer and in TV, three slots and
// «Tutti gli slot»; a cell picture over name and when, chosen as the row.
export const SLOT_STRIP = 'grid grid-cols-(--slotstrip-cols) gap-(--d-slotstrip-gap)'
export const slotCellVariants = cva(
  'group/slotcell relative flex min-w-0 cursor-pointer flex-col rounded-(--d-r-field) border-0 bg-tonal text-left font-sans text-ink no-underline data-[state=checked]:bg-selected data-[state=checked]:inset-ring-(length:--border-width-strong) data-[state=checked]:inset-ring-ink',
  {
    variants: {
      more: {
        false:
          'gap-(--d-slotcell-gap) px-(--d-slotcell-pad-x) pt-(--d-slotcell-pt) pb-(--d-slotcell-pb)',
        true: 'items-center justify-center gap-1 px-(--d-slotcell-pad-x) pt-(--d-slotcell-pt) pb-(--d-slotcell-pb) text-center text-(length:--d-caption-fs) leading-stacked font-medium',
      },
    },
    defaultVariants: { more: false },
  },
)
export const slotCellShotVariants = cva(
  'relative aspect-3/2 overflow-hidden rounded-(--d-r-cell-shot)',
  {
    variants: {
      empty: {
        false: 'bg-letterbox',
        true: 'bg-transparent inset-ring-(length:--border-width) inset-ring-outline',
      },
    },
    defaultVariants: { empty: false },
  },
)
/** The picture under the tag (an <img> or any element), as a row's. */
export const slotCellPicVariants = cva(
  'absolute inset-0 *:block *:size-full *:object-cover *:pixelated',
  { variants: { top: { true: '*:object-top', false: '' } }, defaultVariants: { top: false } },
)
export const SLOT_CELL_TAG = 'absolute top-(--d-cell-tag-at) left-(--d-cell-tag-at) flex'
const CELL_LINE =
  'truncate px-1 text-(length:--d-caption-fs) leading-(--d-caption-lh) tv:overflow-visible tv:whitespace-normal'
export const SLOT_CELL_NAME = `${CELL_LINE} font-semibold`
export const SLOT_CELL_WHEN = `${CELL_LINE} text-ink-muted tabular-nums group-data-[state=checked]/slotcell:text-ink`
export const SLOT_CELL_MORE_ICON = 'icon size-(--d-icon-solo)'
