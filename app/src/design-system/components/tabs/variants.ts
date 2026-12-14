import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «Tabs» (DS v2): the tabs of a page, views of one object (the game's details, Controller e
// tastiera, the Cloud). They say where you are, so they carry the accent's small mark: a 3 px pill
// in `accent-text` under the current tab's words; no line under the row.

// What the row does when its tabs do not fit.
export const TabsOverflow = {
  // Three tabs fit in 360: the row neither scrolls nor fades.
  Fit: 'fit',
  // On the phone (`ed-tabs--scroll`, the Cloud's five): flush with the screen's edges, the page's
  // margin as scroll padding, fading over 24 px on the edge where it goes on. The phone on its
  // side (the shell's rail, `data-shell="rail"` on an ancestor) keeps the row in its column: flush
  // with the screen's right edge only.
  Scroll: 'scroll',
} as const
export type TabsOverflow = (typeof TabsOverflow)[keyof typeof TabsOverflow]

export const tabsListVariants = cva(
  'flex shrink-0 gap-2 overflow-x-auto font-sans [scrollbar-width:none]',
  {
    variants: {
      overflow: {
        [TabsOverflow.Fit]: '',
        [TabsOverflow.Scroll]:
          'touch:-mx-layout-margin-touch touch:pr-layout-margin-touch touch:pl-0 touch:scroll-px-layout-margin-touch touch:mask-fade-end touch:data-scrolled:mask-fade-both touch:data-scrolled:data-end:mask-fade-start touch:in-data-[shell=rail]:-ml-4',
      },
    },
    defaultVariants: { overflow: TabsOverflow.Fit },
  },
)
export type TabsListVariants = VariantProps<typeof tabsListVariants>

// A tab: `label` in `ink-muted`, `ink` under a pointer and when current; 40 · 56 · 80 tall; a pill
// (the focus ring, inside it, is drawn on the small radius). The press gives the hover veil.
// Unavailable: `aria-disabled` at `opacity-disabled`, its reason under the row.
export const TAB =
  'relative inline-flex h-control-lg cursor-pointer items-center gap-1.5 rounded-full border-0 bg-transparent px-3 text-label whitespace-nowrap text-ink-muted after:absolute after:inset-x-3 after:bottom-0 after:h-tab-mark after:rounded-full not-aria-disabled:active:bg-tonal-hover not-aria-disabled:pointer-hover:text-ink aria-disabled:cursor-not-allowed aria-disabled:opacity-disabled data-[state=active]:text-ink data-[state=active]:after:bg-accent-text nav-focus:rounded-sm motion-ok:transition-[color] motion-ok:duration-fast motion-ok:ease-out touch:h-control-lg-touch touch:px-4 touch:text-label-touch touch:after:inset-x-4 tv:h-control-lg-tv tv:px-6 tv:text-label-tv tv:after:inset-x-6'
