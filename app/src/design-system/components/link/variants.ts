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

// Ridisegno 2 · 02 (DS.md §4 «Link»): in TV a link on its own, which takes the focus, is a Button
// Low with the same icon: a pill a control tall, the label's words, no underline, `surface-bright`
// under the focus (button/variants.ts's Low). A link inside a sentence stays a link.
const LINK_TV =
  'tv:mx-0 tv:h-(--d-ctl) tv:gap-(--d-gap) tv:rounded-full tv:px-(--d-pad-x) tv:text-(length:--d-label-fs) tv:leading-(--d-label-lh) tv:font-medium tv:no-underline tv:nav-focus:bg-surface-bright'
/** The link's icon: the text's size; the phone 16 (bundle.css 2198), TV the Button's icon. */
export const LINK_ICON = 'icon size-em touch:size-4 tv:size-(--d-icon)'

export const linkVariants = cva(
  'inline-flex cursor-pointer items-center gap-1 rounded-xs border-0 bg-transparent -mx-0.5 px-0.5 py-0 text-ink decoration-outline transition-[text-decoration-color] duration-fast ease-out link-underline not-aria-disabled:hover:decoration-ink aria-disabled:cursor-not-allowed aria-disabled:decoration-current aria-disabled:opacity-disabled',
  {
    variants: {
      placement: {
        [LinkPlacement.Inline]: '',
        [LinkPlacement.Standalone]: `touch-target ${LINK_TV}`,
        [LinkPlacement.Back]: `touch-target ${LINK_TV}`,
      },
    },
    defaultVariants: { placement: LinkPlacement.Inline },
  },
)
export type LinkVariants = VariantProps<typeof linkVariants>
