import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Words that take somewhere (Kit «Link»): another page, an explanation. Never an action (that is a
// Button) and never the accent. Ink, always underlined: the edge's line in `outline`, `ink` under
// the pointer. It takes its size and weight from the text around it.
export const LinkPlacement = {
  // Inside a sentence: it follows the text.
  Inline: 'inline',
  // On its own (`--standalone`): with its arrow, and on the phone a target of 48.
  Standalone: 'standalone',
  // Ridisegno 09: the way back of a page (`ed-hero__back`, «Libreria»): on its own, its arrow
  // (`chevron-left`) before the words.
  Back: 'back',
} as const
export type LinkPlacement = (typeof LinkPlacement)[keyof typeof LinkPlacement]

export const linkVariants = cva(
  'inline-flex cursor-pointer items-center gap-1 rounded-xs border-0 bg-transparent -mx-0.5 px-0.5 py-0 text-ink decoration-outline transition-[text-decoration-color] duration-fast ease-out link-underline not-aria-disabled:hover:decoration-ink aria-disabled:cursor-not-allowed aria-disabled:decoration-current aria-disabled:opacity-disabled',
  {
    variants: {
      placement: {
        [LinkPlacement.Inline]: '',
        [LinkPlacement.Standalone]: 'touch-target',
        [LinkPlacement.Back]: 'touch-target',
      },
    },
    defaultVariants: { placement: LinkPlacement.Inline },
  },
)
export type LinkVariants = VariantProps<typeof linkVariants>
