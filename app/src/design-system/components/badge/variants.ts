import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// A short label that says what something is or what state it is in (Kit «Badge»). It is read,
// never pressed, and never a filter (that is a Chip). One or two words; a sentence is a Banner.
// The Kit's «Prossimamente» is a Neutral one.
export const BadgeTone = {
  // A fact: «Nuovo», «Solo su questo dispositivo», «Prossimamente».
  Neutral: 'neutral',
  // «Salvato», «Collegato»: with `circle-check`.
  Success: 'success',
  // «In ritardo», «Da controllare»: with `triangle-alert`.
  Warning: 'warning',
  // «Illeggibile», «Errore»: with `circle-x`.
  Danger: 'danger',
  // Over a cover or the game (the console: GB, GBA, 3DS): on the glass.
  Cover: 'cover',
  // A number of new things (notifications, games found): tabular figures, «99+» past 99. Never the
  // accent, never the light fill (that means «chosen»).
  Count: 'count',
} as const
export type BadgeTone = (typeof BadgeTone)[keyof typeof BadgeTone]

// One size per density, the Kbd's: 20 · 24 · 36 tall, radius 4 (TV 8), the caption at 500; the
// states' text in ink with the colour on their icon only.
export const badgeVariants = cva(
  'inline-flex h-tag flex-none items-center gap-1 rounded-xs px-1.5 font-sans text-caption leading-none font-medium whitespace-nowrap touch:h-tag-touch touch:px-2 touch:text-caption-touch tv:h-tag-tv tv:rounded-sm tv:px-3 tv:text-caption-tv',
  {
    variants: {
      tone: {
        [BadgeTone.Neutral]: 'bg-tonal text-ink-muted',
        [BadgeTone.Success]: 'bg-tonal text-ink',
        [BadgeTone.Warning]: 'bg-tonal text-ink',
        [BadgeTone.Danger]: 'bg-tonal text-ink',
        // The glass alone: no tonal under it, so the picture shows through its blur.
        [BadgeTone.Cover]: 'text-ink glass',
        [BadgeTone.Count]:
          'min-w-tag justify-center bg-tonal px-1 text-ink tabular-nums touch:min-w-tag-touch touch:px-1 tv:min-w-tag-tv tv:px-1',
      },
    },
    defaultVariants: { tone: BadgeTone.Neutral },
  },
)
export type BadgeVariants = VariantProps<typeof badgeVariants>

/** The state icons' colour per tone (their size: components/tag.ts). */
export const BADGE_ICON_TONE = {
  [BadgeTone.Success]: 'text-success',
  [BadgeTone.Warning]: 'text-warning',
  [BadgeTone.Danger]: 'text-danger',
} as const

/** A Count badge's text: the number, «99+» past 99. */
export const badgeCount = (n: number): string => (n > 99 ? '99+' : String(n))
