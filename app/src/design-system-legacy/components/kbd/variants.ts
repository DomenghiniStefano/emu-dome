import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// A key of the keyboard or a button of the controller, drawn as a key: an edge, no fill.
export const KbdVariant = {
  // On a surface: a strong edge, ink.
  Default: 'default',
  // On the main action's accent fill (the quick menu's «Riprendi il gioco»).
  OnAccent: 'onAccent',
  // A key beside a quiet text, in no more than a thin edge and muted ink (the quick menu's keys at the
  // right of its entries, G12).
  Hint: 'hint',
} as const
export type KbdVariant = (typeof KbdVariant)[keyof typeof KbdVariant]

export const KbdSize = {
  // In a line of text or a list (G06 «Esc o Home per il menu rapido», C01's shortcuts): 20 tall,
  // at least as wide (a one-character key is square), the caption on the body's line.
  Default: 'default',
  // A hint beside an action's label (Esc, B): 18 tall and at least as wide, the badge's type
  // (pending design).
  Small: 'small',
  // TV mode (#30): a face button of the connected controller, seen from the sofa (the button bar,
  // the hero's actions): a round key, 30 tall, the TV hint's type.
  TvFace: 'tvFace',
  // TV mode: a shoulder button (L1 R1, LB RB): the same key with a control's corners.
  TvShoulder: 'tvShoulder',
} as const
export type KbdSize = (typeof KbdSize)[keyof typeof KbdSize]

// The corners are the size's: a round TV key would lose to a shared radius.
export const kbdVariants = cva(
  'inline-flex items-center justify-center border font-legacy-sans font-legacy-semibold whitespace-nowrap',
  {
    variants: {
      variant: {
        [KbdVariant.Default]: 'border-legacy-line-strong text-legacy-ink',
        [KbdVariant.OnAccent]: 'border-legacy-on-accent-edge text-legacy-on-accent',
        [KbdVariant.Hint]: 'border-legacy-line text-legacy-ink-muted',
      },
      size: {
        [KbdSize.Default]:
          'h-legacy-20 min-w-legacy-20 rounded-legacy-badge px-legacy-6 text-legacy-caption-tall',
        [KbdSize.Small]:
          'h-legacy-18 min-w-legacy-18 rounded-legacy-badge px-legacy-5 text-legacy-badge',
        [KbdSize.TvFace]:
          'h-legacy-tv-glyph min-w-legacy-tv-glyph justify-center rounded-full px-legacy-8 text-legacy-tv-hint font-legacy-semibold',
        [KbdSize.TvShoulder]:
          'h-legacy-tv-glyph min-w-legacy-tv-glyph justify-center rounded-legacy-control px-legacy-8 text-legacy-tv-hint font-legacy-semibold',
      },
    },
    defaultVariants: { variant: KbdVariant.Default, size: KbdSize.Default },
  },
)
export type KbdVariants = VariantProps<typeof kbdVariants>
