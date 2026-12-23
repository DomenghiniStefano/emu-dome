import { cva } from 'class-variance-authority'
import { FieldBoxKind, fieldBoxVariants } from '@/design-system/components/fieldBox'

// Where a Select sits.
export const SelectForm = {
  // A field of its own, under its label (bundle.css `.ed-select`): the whole width, the value cut
  // with an ellipsis, the chevron `ink-muted`; open, the `ink-muted` edge.
  Field: 'field',
  // A choice inside a sentence or a title (`.ed-select--inline`): no box, the text and the size of
  // where it sits, the hover veil under the pointer.
  Inline: 'inline',
  // Ridisegno 25g (not a Kit name): the phone's row (Kit Select «Telefono», `ed-item` with
  // `ed-item__sub` and the chevron in `ed-item__trail`), with `sheet` only. The row around it
  // draws the name, the value under it and the ring; the Select is the chevron at the right
  // (`data-slot="ed-select-row"`: not a field, so a SettingRow does not give it a field's width).
  Row: 'row',
} as const
export type SelectForm = (typeof SelectForm)[keyof typeof SelectForm]

export const selectVariants = cva('cursor-pointer data-disabled:cursor-not-allowed', {
  variants: {
    form: {
      [SelectForm.Field]: [
        fieldBoxVariants({ kind: FieldBoxKind.Control }),
        'w-full aria-expanded:border-ink-muted data-disabled:opacity-disabled',
      ],
      [SelectForm.Inline]:
        'relative -mx-1 inline-flex items-center gap-1 rounded-(--d-r-field) border-0 bg-transparent px-1 text-inherit touch-target not-data-disabled:pointer-hover:bg-tonal-hover',
      [SelectForm.Row]:
        'grid flex-none place-items-center self-center border-0 bg-transparent p-0 text-ink-muted',
    },
  },
  defaultVariants: { form: SelectForm.Field },
})

export const SELECT_VALUE = 'min-w-0 flex-1 truncate'
export const SELECT_INLINE_VALUE = 'whitespace-nowrap'

export const SELECT_CHEVRON = 'icon size-(--d-icon) text-ink-muted'
// In a sentence the chevron takes its colour and grows with its text.
export const SELECT_INLINE_CHEVRON = 'icon size-inline-chevron text-inherit'
// The phone's row: the trail's chevron (bundle.css `.ed-item__trail > svg`).
export const SELECT_ROW_CHEVRON = 'icon size-(--d-icon)'

// The open list: a column 2 apart, 4 in, at least 200 and the field wide, 320 at most, on the thick
// glass at radius 16; it scrolls when the window is short.
export const SELECT_LIST =
  'z-menu box-border flex max-h-(--reka-select-content-available-height) max-w-xs min-w-(--reka-select-trigger-width) flex-col overflow-y-auto rounded-lg border border-outline-variant font-sans glass-list'
export const SELECT_VIEWPORT = 'flex min-w-list-min flex-col gap-0.5 p-1'

// An option: a control high, body text in `ink`; under the pointer the hover veil, the controller's
// cursor the ring drawn inside (`data-ring="inset"`); the chosen one at weight 500 with the mark (a `surface-inverse`
// circle, the tick in `ink-inverse`); unavailable at `opacity-disabled`.
export const SELECT_OPTION =
  'flex min-h-(--d-ctl) cursor-pointer items-center gap-(--d-gap) rounded-sm px-(--d-pad-x-sm) text-(length:--d-body-fs) leading-(--d-body-lh) font-normal text-ink select-none data-disabled:cursor-not-allowed data-disabled:opacity-disabled option-chosen:font-medium not-data-disabled:pointer-hover:bg-tonal-hover'
export const SELECT_OPTION_TEXT = 'flex-1'
export const SELECT_MARK =
  'invisible grid size-(--d-icon) flex-none place-items-center rounded-full bg-surface-inverse text-ink-inverse option-chosen:visible'
export const SELECT_MARK_GLYPH = 'size-(--d-glyph) stroke-3'

// The open list's nav scope (SelectNavScope) draws nothing: its options sit in the list.
export const SELECT_SCOPE = 'contents'

// Ridisegno 07: an option with a short name shows it on the phone, its whole name elsewhere.
export const SELECT_LONG = 'touch:hidden'
export const SELECT_SHORT = 'hidden touch:inline'
