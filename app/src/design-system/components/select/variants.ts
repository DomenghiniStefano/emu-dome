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
        'relative -mx-1 inline-flex items-center gap-1 rounded-md border-0 bg-transparent px-1 text-inherit touch-target pointer-hover:bg-tonal-hover',
    },
  },
  defaultVariants: { form: SelectForm.Field },
})

export const SELECT_VALUE = 'min-w-0 flex-1 truncate'
export const SELECT_INLINE_VALUE = 'whitespace-nowrap'

export const SELECT_CHEVRON = 'icon size-icon-sm text-ink-muted touch:size-icon tv:size-icon-lg'
// In a sentence the chevron takes its colour and grows with its text.
export const SELECT_INLINE_CHEVRON = 'icon size-inline-chevron text-inherit'

// The open list: a column 2 apart, 4 in, at least 200 and the field wide, 320 at most, on the thick
// glass at radius 16; it scrolls when the window is short.
export const SELECT_LIST =
  'z-menu box-border flex max-h-(--reka-select-content-available-height) max-w-xs min-w-(--reka-select-trigger-width) flex-col overflow-y-auto rounded-lg border border-outline-variant font-sans glass-list'
export const SELECT_VIEWPORT = 'flex min-w-list-min flex-col gap-0.5 p-1'

// An option: a control high, body text in `ink`; under the pointer the hover veil, the controller's
// cursor the ring drawn inside (`data-ring="inset"`); the chosen one at weight 500 with the mark (a `surface-inverse`
// circle, the tick in `ink-inverse`); unavailable at `opacity-disabled`.
export const SELECT_OPTION =
  'group/opt flex min-h-control cursor-pointer items-center gap-1.5 rounded-sm px-3 text-body text-ink select-none data-disabled:cursor-not-allowed data-disabled:opacity-disabled data-[state=checked]:font-medium pointer-hover:bg-tonal-hover touch:min-h-control-touch touch:gap-2 touch:px-4 touch:text-body-touch tv:min-h-control-tv tv:gap-3 tv:px-6 tv:text-body-tv'
export const SELECT_OPTION_TEXT = 'flex-1'
export const SELECT_MARK =
  'invisible grid size-icon-sm flex-none place-items-center rounded-full bg-surface-inverse text-ink-inverse group-data-[state=checked]/opt:visible touch:size-icon tv:size-icon-lg'
export const SELECT_MARK_GLYPH =
  'size-choice-glyph stroke-3 touch:size-choice-glyph-touch tv:size-choice-glyph-tv'

/** One option of a Select: its value, its name, and whether it can be chosen now. */
export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}
