import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

// Kit «Tabs» (Ridisegno 2 · 03, DS.md «Tabs»): the tabs of a page, views of one object (the game's
// details, Controller e tastiera, the Cloud), drawn as the Segmented's pills (`ed-seg ed-seg--tabs`):
// the open tab is the `selected` veil alone (a white cursor with a shadow in Chiaro), no tick, no ink
// bar; never the dots nor two lines. The 16 (TV 24) between a hero band and the tabs is the screen's
// under the band (bundle.css `.ed-hero + .ed-page > .ed-seg--tabs:first-child`), not the tabs'.

// What the row does when its tabs do not fit.
export const TabsOverflow = {
  // Up to four tabs: on the phone a track the whole width, the room shared (`ed-seg--block`); on the
  // desktop and in TV a track as wide as its tabs, on the left.
  Fit: 'fit',
  // Five or more, or four that do not fit (`ed-tabrail`): the track stays still, the pills scroll in
  // it, fading 24 where they go on, the open tab always whole (scroll padding 24). Never a column.
  Scroll: 'scroll',
} as const
export type TabsOverflow = (typeof TabsOverflow)[keyof typeof TabsOverflow]

// The rail (`ed-tabrail`): the still track, `tonal`, a pill; the whole width on the phone.
export const TAB_RAIL =
  'flex w-fit max-w-full min-w-0 flex-none self-start rounded-full bg-tonal p-0 touch:w-full touch:self-stretch'

// The row (`ed-seg ed-seg--tabs`): the Segmented's track, 4 in, 2 between the pills, as tall as a
// control (32 · 48 · 72), scrolling sideways with no scrollbar.
export const tabsListVariants = cva(
  'box-border flex h-(--d-ctl) max-w-full flex-none gap-0.5 rounded-full p-1 font-sans',
  {
    variants: {
      overflow: {
        [TabsOverflow.Fit]:
          'w-fit self-start overflow-x-auto bg-tonal scrollbar-none touch:w-full touch:self-stretch',
        [TabsOverflow.Scroll]: 'min-w-0 flex-1 chip-fade scroll-px-6',
      },
    },
    defaultVariants: { overflow: TabsOverflow.Fit },
  },
)
export type TabsListVariants = VariantProps<typeof tabsListVariants>

// A tab (`ed-seg__opt` under `ed-seg--tabs`): the label's words in `ink-muted`, its natural width
// (16 at the sides, 24 in TV; on the phone's whole-width track 8, sharing the room), never shrunk.
// Open: `selected` and `on-selected`; in Chiaro the white cursor. Pressed (not open): the hover veil;
// the open one does not shrink on a press. The ring inside the pill; a focused closed tab also takes
// `ink` and the hover veil. Unavailable: `aria-disabled` at `opacity-disabled`, its reason under the row.
export const TAB =
  'inline-flex h-full shrink-0 grow-0 basis-auto cursor-pointer items-center justify-center gap-1.5 rounded-full border-0 bg-transparent px-(--d-tab-px) text-(length:--d-label-fs) leading-(--d-label-lh) font-medium whitespace-nowrap text-ink-muted ed-hit touch:in-data-block:grow touch:in-data-block:px-2 motion-ok:transition-choice motion-ok:not-aria-disabled:not-aria-selected:active:scale-(--scale-press) not-aria-disabled:not-aria-selected:active:bg-tonal-hover not-aria-disabled:not-aria-selected:pointer-hover:text-ink not-aria-selected:nav-focus:bg-tonal-hover not-aria-selected:nav-focus:text-ink aria-selected:text-on-selected not-light:aria-selected:bg-selected light:aria-selected:bg-selected-cursor light:aria-selected:shadow-cursor aria-disabled:cursor-not-allowed aria-disabled:opacity-disabled'
