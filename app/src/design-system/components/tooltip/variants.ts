import { cva } from 'class-variance-authority'

// The tooltip (Kit «Tooltip»): on the thick glass (its blur, its line of light, `shadow-md`), its
// edge, the radius of what floats; the
// caption at 500 in ink; a shortcut as a Kbd after the name. Over everything (`z-tooltip`), never in
// the way of a press.
export const tooltipVariants = cva(
  'pointer-events-none z-tooltip inline-flex max-w-xs items-center gap-2 rounded-lg border border-outline-variant px-2 py-1 font-sans text-caption font-medium text-ink select-none glass-thick',
)

/** A Kbd inside a tooltip: as tall as the caption's line, 4 at the sides. */
export const TOOLTIP_KBD = 'h-4 min-w-4 px-1'

/** How far a tooltip sits from its element (the Kit card's 6 px). */
export const TOOLTIP_GAP = '--spacing-1.5'
/** How close to a window edge it may come. */
export const TOOLTIP_EDGE = '--spacing-2'
