import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «Progress» (DS v2): what is happening above a tonal pill track with an `ink` fill (neutral:
// the accent stays on the main action); 4 · 4 · 8 tall. With no known length, a stroke sweeps
// across; under «reduce motion» the bar stays full and muted.

// How the work ended. Done and Stopped always put their icon before the words, never the colour
// alone (bundle.css v2 keeps the fill `ink` in every outcome: only the icon is coloured).
export const ProgressOutcome = {
  Running: 'running',
  // `circle-check` in `success`.
  Done: 'done',
  // `circle-x` in `danger`, the reason on the right or in a Banner.
  Stopped: 'stopped',
} as const
export type ProgressOutcome = (typeof ProgressOutcome)[keyof typeof ProgressOutcome]

export const PROGRESS = 'flex min-w-0 flex-col gap-1.5 font-sans in-data-[slot=ed-banner]:mt-1.5'
export const PROGRESS_HEAD =
  'flex justify-between gap-3 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted'
export const PROGRESS_LABEL = 'inline-flex items-center gap-1.5 font-medium text-ink'
export const PROGRESS_VALUE = 'tabular-nums'
export const PROGRESS_TRACK = 'relative h-(--d-bar) overflow-hidden rounded-full bg-tonal'

export const progressIconVariants = cva('icon size-(--d-icon)', {
  variants: {
    outcome: {
      [ProgressOutcome.Running]: '',
      [ProgressOutcome.Done]: 'text-success',
      [ProgressOutcome.Stopped]: 'text-danger',
    },
  },
  defaultVariants: { outcome: ProgressOutcome.Running },
})
export type ProgressIconVariants = VariantProps<typeof progressIconVariants>

export const progressFillVariants = cva('absolute inset-y-0 left-0 rounded-full bg-ink', {
  variants: {
    known: {
      true: 'motion-ok:transition-[width] motion-ok:duration-panel motion-ok:ease-out',
      false: 'w-full opacity-muted motion-ok:animate-sweep motion-ok:opacity-100',
    },
  },
  defaultVariants: { known: true },
})

// Ridisegno 2 · 04: how the head reads. `Label` (the Kit's): what is happening in `ink`, how much is
// left on the right. `Count` (the package's games search, `ed-scan`): only the count, muted and
// centred, announced as it changes; the label names the bar (`aria-label`) without showing.
export const ProgressForm = { Label: 'label', Count: 'count' } as const
export type ProgressForm = (typeof ProgressForm)[keyof typeof ProgressForm]
export const PROGRESS_HEAD_COUNT = 'justify-center'
// No count yet: the head stays, out of sight, so its live region is there before the first one.
export const PROGRESS_HEAD_WAITING = 'sr-only'
