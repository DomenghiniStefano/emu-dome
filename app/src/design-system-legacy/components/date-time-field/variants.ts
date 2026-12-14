import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

export const DateTimeFieldVariant = {
  // The field of a setting row (SettingRow, `saves.rtcdate`): the Select field's box (200px at
  // least, a control high, an edge on surface-raised), the date and time in it, a calendar icon at the
  // end; the segments open in a popover under it.
  Field: 'field',
} as const
export type DateTimeFieldVariant = (typeof DateTimeFieldVariant)[keyof typeof DateTimeFieldVariant]

export const dateTimeFieldVariants = cva(
  'flex max-w-full cursor-pointer items-center gap-legacy-6 rounded-legacy-control border px-legacy-field-pad text-left font-legacy-sans text-legacy-label enabled:hover:bg-legacy-surface-hover disabled:cursor-not-allowed disabled:opacity-legacy-disabled',
  {
    variants: {
      variant: {
        [DateTimeFieldVariant.Field]:
          'h-legacy-control min-w-legacy-field border-legacy-line bg-legacy-surface-raised text-inherit tabular-nums',
      },
    },
    defaultVariants: { variant: DateTimeFieldVariant.Field },
  },
)
export type DateTimeFieldVariants = VariantProps<typeof dateTimeFieldVariants>

/** One segment of the open field (day, month, year, hour, minute; a literal between them). */
export const dateSegmentVariants = cva('font-legacy-sans text-legacy-lead tabular-nums', {
  variants: {
    literal: {
      true: 'text-legacy-ink-muted',
      false:
        'rounded-legacy-control px-legacy-4 py-legacy-2 text-legacy-ink outline-none focus:bg-legacy-accent-soft',
    },
  },
  defaultVariants: { literal: false },
})
