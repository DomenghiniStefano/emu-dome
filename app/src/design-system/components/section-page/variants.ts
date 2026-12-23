import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «SectionPage» (`main.ed-page`): a section's page, its title and its blocks with the density's
// margins (32 / 16 / 96 at the sides, 16 · 12 · 60 above, 24 · 12 and the system's bar · 60 below),
// 32 · 28 · 56 between the blocks. It scrolls by itself inside the shell and keeps 48 of room for
// what the focus brings into view (on the phone the section bar and 64 more). In TV it always takes
// the whole width.

// How far its content goes: it stops at a width and stays on the left.
export const SectionPageWidth = {
  // No limit: the library's grids, the game's details.
  Full: 'full',
  // `ed-page--page`, `container-4xl` 896: Settings and the controls' pages, rows to read.
  Page: 'page',
  // `ed-page--wide`, `container-6xl` 1152: Saves with the game's panel, two-column pages.
  Wide: 'wide',
} as const
export type SectionPageWidth = (typeof SectionPageWidth)[keyof typeof SectionPageWidth]

export const sectionPageVariants = cva(
  'flex min-h-0 w-full min-w-0 flex-col gap-(--d-block-gap) font-sans text-ink *:w-full tv:*:max-w-none',
  {
    variants: {
      width: {
        [SectionPageWidth.Full]: '',
        [SectionPageWidth.Page]: '*:max-w-4xl',
        [SectionPageWidth.Wide]: '*:max-w-6xl',
      },
      // `ed-page--grow`: inside something that scrolls (the game's details), no scrolling and no
      // margins of its own; it grows with its content.
      grow: {
        true: 'overflow-visible p-0',
        false:
          'overflow-auto scroll-pt-(--d-page-scroll-t) scroll-pb-(--d-page-scroll-b) px-(--d-page-x) pt-(--d-page-top) pb-(--d-page-bottom) in-shell-main:pt-(--d-shell-top)',
      },
    },
    defaultVariants: { width: SectionPageWidth.Full, grow: false },
  },
)
export type SectionPageVariants = VariantProps<typeof sectionPageVariants>

// The head: the title (and the lead under it) on the left, the page's actions on the right.
export const PAGE_HEAD =
  'flex flex-wrap items-center justify-between gap-x-(--d-page-head-gx) gap-y-(--d-page-head-gy)'
// A head with the title alone takes no room where the title is not shown (the phone; TV at a
// section's root, `PAGE_HEAD_TAB`), so no block gap stands for it.
export const PAGE_HEAD_TITLE_ONLY = 'touch:hidden'
// The head itself goes out of the flow (screen reader only), so no empty flex item draws a gap.
export const PAGE_HEAD_TAB = 'tv:sr-only'
// The title, `h1`: `title` 24 · 28 · 48, 600 (TV 500). On the phone it is in the shell's top bar,
// so the page's own is not shown (the page keeps its name from it).
export const PAGE_TITLE =
  'm-0 text-(length:--d-title-fs) leading-(--d-title-lh) font-semibold tracking-title touch:hidden tv:font-medium'
// At a section's root in TV the tab is the title: the `h1` is for the screen reader only.
export const PAGE_TITLE_TAB = 'tv:sr-only'
// The lead: `body` in `ink-muted`, at most 60 characters a line.
export const PAGE_LEAD =
  'mt-(--d-page-lead-mt) mb-0 max-w-text text-(length:--d-body-fs) leading-(--d-body-lh) font-normal text-pretty text-ink-muted tv:font-book'
// Ridisegno 26: a page under another one (`back`). Its way back, `ed-hero__back` (bundle.css 913,
// 914, 1589): on its own at the start, `caption` in `ink-muted`, not underlined; none in TV, where B
// goes back.
export const PAGE_BACK =
  'self-start no-underline text-(length:--d-caption-fs) leading-(--d-caption-lh) text-ink-muted tv:hidden'
// Its title shows on the phone too: the top bar holds the section's name, not the page's.
export const PAGE_TITLE_SUB = 'touch:block'
export const PAGE_ACTIONS = 'flex flex-none items-center gap-(--d-page-actions-gap)'
