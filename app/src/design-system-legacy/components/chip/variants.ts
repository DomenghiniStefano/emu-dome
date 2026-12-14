import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

export const ChipVariant = {
  // A filter of a list (the library's and the Cloud section's consoles): a control high, a chosen
  // one on accent-soft with a soft accent edge. On the phone drawn at control too, the touch
  // minimum taken by an invisible area as wide as the chip (as ButtonSize.RowTool), so a row of
  // filters stays small above the list.
  Filter: 'filter',
  // An option of a multiple choice (SettingRow `.chip`): control-sm, a chosen one edged in accent-text.
  Option: 'option',
} as const
export type ChipVariant = (typeof ChipVariant)[keyof typeof ChipVariant]

// A disabled chip looks like the others: today's screens fade the whole row that holds it
// (SettingRow `.locked`), not the chip.
// `data-selected` is set by Chip from its `selected` prop; aria-pressed / aria-checked stay the
// caller's, who knows which role the chip has.
export const chipVariants = cva(
  'inline-flex shrink-0 items-center gap-legacy-4 rounded-legacy-control border border-legacy-line bg-legacy-surface-raised font-legacy-sans text-legacy-label text-legacy-ink whitespace-nowrap enabled:cursor-pointer disabled:cursor-not-allowed data-selected:bg-legacy-accent-soft data-selected:text-legacy-accent-text',
  {
    variants: {
      variant: {
        [ChipVariant.Filter]:
          'relative h-legacy-control px-legacy-8 enabled:hover:not-data-selected:bg-legacy-surface-hover data-selected:border-legacy-accent-edge touch:before:absolute touch:before:inset-x-legacy-0 touch:before:top-1/2 touch:before:h-legacy-touch touch:before:-translate-y-1/2',
        [ChipVariant.Option]:
          'h-legacy-control-sm px-legacy-8 data-selected:border-legacy-accent-text',
      },
    },
    defaultVariants: { variant: ChipVariant.Filter },
  },
)
export type ChipVariants = VariantProps<typeof chipVariants>
