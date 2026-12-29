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
  // Ridisegno 2 · 02: «Prossimamente» (`ed-badge--soon`): the dome → berry → iris gradient flowing
  // in 9 s (stopped by «Riduci le animazioni»), white words at 600; full also in an unavailable row.
  // Always this tone for a feature not there yet: the words alone are not enough.
  Soon: 'soon',
} as const
export type BadgeTone = (typeof BadgeTone)[keyof typeof BadgeTone]

// One size per density, the Kbd's: 20 · 24 · 36 tall, radius 4 (TV 8), the caption at 500; the
// states' text in ink with the colour on their icon only.
export const badgeVariants = cva(
  'inline-flex h-(--d-tag-h) flex-none items-center gap-1 rounded-(--d-r-tag) px-(--d-tag-pad) font-sans text-(length:--d-caption-fs) leading-none font-medium whitespace-nowrap',
  {
    variants: {
      tone: {
        [BadgeTone.Neutral]: 'bg-tonal text-ink-muted',
        [BadgeTone.Success]: 'bg-tonal text-ink',
        [BadgeTone.Warning]: 'bg-tonal text-ink',
        [BadgeTone.Danger]: 'bg-tonal text-ink',
        // The glass alone: no tonal under it, so the picture shows through its blur.
        [BadgeTone.Cover]: 'text-ink glass',
        [BadgeTone.Soon]: 'font-semibold badge-soon motion-ok:badge-soon-flow',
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
