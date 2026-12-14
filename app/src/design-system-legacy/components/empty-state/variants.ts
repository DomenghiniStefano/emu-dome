import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Where an empty state sits. Every one has the same parts in the same order: an icon tile, a
// title, a line of text, the actions, a footer line (each optional).
export const EmptyStateVariant = {
  // Fills the section it is the whole of (E03 no saves, E05 no controller), centred.
  Page: 'page',
  // A dashed box that invites a drop as well as a click (L02, the empty library).
  Framed: 'framed',
  // A card inside a list that has nothing to show (the settings' search with no results).
  Card: 'card',
} as const
export type EmptyStateVariant = (typeof EmptyStateVariant)[keyof typeof EmptyStateVariant]

export const emptyStateVariants = cva(
  // `tv:legacy-zoom-tv`: in TV mode the whole state is shown larger, as the dialogs are (#233).
  'flex flex-col items-center justify-center gap-legacy-8 text-center tv:legacy-zoom-tv',
  {
    variants: {
      variant: {
        [EmptyStateVariant.Page]: 'flex-1 p-legacy-16',
        [EmptyStateVariant.Framed]:
          'max-w-legacy-empty rounded-legacy-panel border border-dashed border-legacy-line-strong p-legacy-24',
        [EmptyStateVariant.Card]:
          'rounded-legacy-card border border-legacy-line bg-legacy-surface p-legacy-card-pad',
      },
    },
    defaultVariants: { variant: EmptyStateVariant.Page },
  },
)
export type EmptyStateVariants = VariantProps<typeof emptyStateVariants>
