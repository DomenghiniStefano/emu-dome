import { cva } from 'class-variance-authority'

// A tooltip (Trello #104): the name of an icon alone, a small raised label with a thin edge, over
// everything (`z-legacy-tooltip`), never in the way of a press. In TV mode it is portaled outside the
// zoomed screens, so it takes the TV label's type itself.
export const tooltipVariants = cva(
  'pointer-events-none z-legacy-tooltip rounded-legacy-control border border-legacy-line bg-legacy-surface-raised px-legacy-6 py-legacy-2 text-legacy-caption text-legacy-ink shadow-legacy-card select-none tv:px-legacy-12 tv:py-legacy-6 tv:text-legacy-tv-label',
)

/** How far a tooltip sits from its element: the `--spacing-legacy-4` token, in CSS px. */
export const TOOLTIP_GAP = '--spacing-legacy-4'
/** How close to a window edge it may come: the `--spacing-legacy-8` token. */
export const TOOLTIP_EDGE = '--spacing-legacy-8'
