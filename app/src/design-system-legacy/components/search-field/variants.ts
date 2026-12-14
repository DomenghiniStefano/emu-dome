import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

export const SearchFieldSize = {
  // A control high: a list's search (Saves V01 `.search`).
  Default: 'default',
} as const
export type SearchFieldSize = (typeof SearchFieldSize)[keyof typeof SearchFieldSize]

// The field is the <label>: the icon, the (screen reader) label and the bare <input> sit in it,
// so a click anywhere on the field focuses the input. The input keeps the browser's own small
// padding, as the screens' search fields always had.
export const searchFieldVariants = cva(
  'flex items-center gap-legacy-6 border border-legacy-line-strong bg-legacy-surface-raised text-legacy-ink-muted',
  {
    variants: {
      size: {
        [SearchFieldSize.Default]: 'h-legacy-control rounded-legacy-control px-legacy-field-pad',
      },
    },
    defaultVariants: { size: SearchFieldSize.Default },
  },
)
export type SearchFieldVariants = VariantProps<typeof searchFieldVariants>
