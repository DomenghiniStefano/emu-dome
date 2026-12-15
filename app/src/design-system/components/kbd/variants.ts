import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// A key named in a hint (Kit «Kbd»): one shape per object. Not a button: it is never pressed.
export const KbdShape = {
  // A keyboard key (Esc, Ctrl, K, the arrows): radius 4 (TV 8), the edge thicker below.
  Key: 'key',
  // A face button of the controller (A B X Y): a circle.
  Face: 'face',
  // A shoulder or system button (L R, LB R1, Start, Select): a pill.
  Shoulder: 'shoulder',
  // The d-pad: a square key holding its glyph (`move-horizontal`, `chevron-left`…), named by the
  // caller's `aria-label`.
  Dpad: 'dpad',
} as const
export type KbdShape = (typeof KbdShape)[keyof typeof KbdShape]

export const KbdTone = {
  // On a surface, or inside a Medium button, where it loses its fill and goes to `ink-muted` by
  // itself so the button's name stays the strongest thing.
  Default: 'default',
  // Inside a High button («Riprendi il gioco Esc»): no fill, text and edge `on-accent`.
  OnAccent: 'onAccent',
} as const
export type KbdTone = (typeof KbdTone)[keyof typeof KbdTone]

// One size per density, the Badge's: 20 · 24 · 36 tall, the caption at 500. The side padding is
// the Badge's (6 · 8 · 12); a shoulder takes it one and a half times (9 · 12 · 18).
export const kbdVariants = cva(
  'inline-flex h-tag min-w-tag flex-none items-center justify-center border border-b-strong border-outline align-middle font-sans text-caption leading-none font-medium whitespace-nowrap touch:h-tag-touch touch:min-w-tag-touch touch:text-caption-touch tv:h-tag-tv tv:min-w-tag-tv tv:text-caption-tv',
  {
    variants: {
      shape: {
        [KbdShape.Key]: 'rounded-xs px-1.5 touch:px-2 tv:rounded-sm tv:px-3',
        [KbdShape.Face]: 'w-tag rounded-full border-b px-0 touch:w-tag-touch tv:w-tag-tv',
        [KbdShape.Shoulder]:
          'rounded-full border-b px-tag-shoulder-x touch:px-tag-shoulder-x-touch tv:px-tag-shoulder-x-tv',
        // Radius 4 in every density, TV included (bundle.css).
        [KbdShape.Dpad]: 'w-tag rounded-xs border-b px-0 touch:w-tag-touch tv:w-tag-tv',
      },
      tone: {
        [KbdTone.Default]:
          'bg-tonal text-ink in-data-[emphasis=medium]:bg-transparent in-data-[emphasis=medium]:text-ink-muted ' +
          // Ridisegno 05: in a Snackbar, on the inverse ground (bundle.css `.ed-snackbar .ed-kbd`).
          'in-data-[slot=ed-snackbar]:border-on-inverse-edge in-data-[slot=ed-snackbar]:bg-transparent in-data-[slot=ed-snackbar]:text-ink-inverse',
        [KbdTone.OnAccent]: 'border-on-accent-edge bg-transparent text-on-accent',
      },
    },
    defaultVariants: { shape: KbdShape.Key, tone: KbdTone.Default },
  },
)
export type KbdVariants = VariantProps<typeof kbdVariants>
