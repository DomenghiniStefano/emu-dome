import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Running text (Kit `ed-text`, ListItem DS v2.1): a paragraph in `body` that wraps (`pretty`, at
// most 60 characters), for the rows and lists that are read («Come funziona» of the Cloud). In a
// list row or a <li> it takes the room left. Not a caption: a row's meta stays its subtitle.
export const TextTone = {
  Default: 'default',
  // A description.
  Muted: 'muted',
} as const
export type TextTone = (typeof TextTone)[keyof typeof TextTone]

export const textVariants = cva(
  'm-0 max-w-text text-(length:--d-body-fs) leading-(--d-body-lh) font-normal tv:font-book text-pretty in-data-[slot=ed-item]:max-w-none [li>&]:min-w-0 [li>&]:flex-1 [li>&]:max-w-none',
  {
    variants: {
      tone: {
        [TextTone.Default]: 'text-ink',
        [TextTone.Muted]: 'text-ink-muted',
      },
    },
    defaultVariants: { tone: TextTone.Default },
  },
)
export type TextVariants = VariantProps<typeof textVariants>
