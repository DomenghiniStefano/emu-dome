import { cva } from 'class-variance-authority'

// A progress bar: a 6px track on raised surface, near-square corners, the done part in accent text. Its width is the
// caller's (a scan's `max-w-legacy-scan`, a scene's `w-legacy-progress`).
export const progressVariants = cva(
  'block h-legacy-6 overflow-hidden rounded-legacy-badge bg-legacy-surface-raised',
)

// The band: the done part when the total is known, else a third of the track sweeping across it
// (`animate-legacy-progress-sweep`, utilities.css; still and full with «Riduci le animazioni»).
export const progressIndicatorVariants = cva('block h-full bg-legacy-accent-text', {
  variants: {
    indeterminate: {
      true: 'w-legacy-3/10 animate-legacy-progress-sweep',
      false: 'transition-[width] duration-legacy-panel ease-legacy-out',
    },
  },
  defaultVariants: { indeterminate: false },
})
