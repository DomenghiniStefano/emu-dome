// X03's notifications (Ridisegno 2 · 14), composed of the design system's Popover, List,
// NoticeItem, Segmented, EmptyState, Banner: only where the parts sit, no look of their own.

import { GROUP_LABEL } from '@/design-system/components/popover/variants'
import { cn } from '@/design-system/lib/cn'

/** A row: the browser leaves a sideways drag to the row's script (the phone's swipe to remove,
 * swipe.ts), a vertical one scrolls the list. */
export const NOTICE_ROW = 'touch-pan-y'
/** A row's action words: the Button (`shrink`) never wider than the text column, so a long one
 * («Apri le impostazioni audio» on a 360 phone) ends in «…» before the row's check and ×, never under
 * them; the whole words stay its name. */
export const NOTICE_ACTION_LABEL = 'truncate'
/** The filters at the head of the body (bundle.css `.ed-popover--notices .ed-popover__body >
 * .ed-seg`: 4 more under them in the Popover). */
export const NOTICE_FILTERS = 'flex-none in-popover-body:mb-1'
/** A group's label «Oggi» / «Prima» (`.ed-notices > .ed-group-label`: 16 above, 4 for the first;
 * the Popover's body 8). */
export const NOTICE_GROUP_LABEL = cn(GROUP_LABEL, 'mt-4 first:mt-1 in-popover-body:mt-2')
/** A filter with nothing in it; in the Popover 24 above (`.ed-popover__body > .ed-empty--compact`). */
export const NOTICE_EMPTY = 'in-popover-body:pt-6'
/** Nothing at all: the page's whole empty state 64 lower (a13-007), the Popover's as a filter's. */
export const NOTICE_EMPTY_ALL = 'mt-16 in-popover-body:mt-0 in-popover-body:pt-6'
/** The phone's Notifiche page (`.ed-notices`): one column, 8 apart. */
export const NOTICE_PAGE = 'flex flex-col gap-2'
/** The head's check-check and «…» side by side (`.ed-popover__acts`, the phone's bar). */
export const NOTICE_ACTS = 'flex items-center gap-1'
/** check-check's reason while nothing is unread, for a screen reader (a13-011 `ed-sr`). */
export const NOTICE_SR = 'sr-only'

/** An arriving one's foot: «ora», then the bar counting its time down; the whole foot line wide
 * (Banner's foot is a flex row, where it would shrink to «ora» and leave the bar no width). */
export const NOTICE_TIMER = 'flex w-full items-center gap-2'
export const NOTICE_TIMER_BAR = 'flex-1'

/** The arriving ones, placed as X06's floating Banner (frame r13-x06: `container-sm` wide, 12 from
 * the edge, `z-toast`), top right under the desktop's bar; the phone's whole width under the
 * system's bar within the margins; TV in the safe area, as wide as the TV-sized words ask up to a Dialog's width. Stacked 8 apart. */
export const NOTICE_BANNERS =
  'fixed top-shell-bar right-3 z-toast flex w-sm max-w-full flex-col gap-2 touch:top-safe-top-touch touch:inset-x-layout-margin-touch touch:w-auto tv:top-layout-margin-y-tv tv:right-layout-margin-tv tv:w-auto tv:max-w-(--d-dialog-w)'
