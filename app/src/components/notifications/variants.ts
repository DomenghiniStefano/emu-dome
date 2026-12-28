// X03's notifications (Ridisegno 27), composed of the Kit's Popover, List, ListItem, Segmented,
// Banner: only where the parts sit, no look of their own.

import { cva } from 'class-variance-authority'
import { NoticeTone } from './notifications'

/** A row: the browser leaves a sideways drag to the row's script (the phone's swipe to remove,
 * swipe.ts), a vertical one scrolls the list. */
export const NOTICE_ROW = 'touch-pan-y'
/** Under a row's line: its action and «Da leggere» (as the Cloud's place badge under a row:
 * `spacing-1` above). */
export const NOTICE_BELOW = 'mt-1 flex flex-wrap items-center gap-2'
/** The row's head: the game's cover, with the type's icon on its corner; or the type's icon. */
export const NOTICE_LEAD = 'relative'
/** The type's icon on the cover's corner, on a disc of the row's ground. */
export const NOTICE_BADGE =
  'absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-surface-high'
export const NOTICE_BADGE_ICON = 'size-3'
/** The type's icon in its tone (the old rows' colours: an offer in the accent, something to look
 * at in warning, something not working in danger, a fact faint). */
export const noticeToneVariants = cva('', {
  variants: {
    tone: {
      [NoticeTone.Accent]: 'text-accent-text',
      [NoticeTone.Warning]: 'text-warning',
      [NoticeTone.Danger]: 'text-danger',
      [NoticeTone.Faint]: 'text-ink-faint',
    },
  },
})
/** A section: its label (and «Da fare»'s count at the end), then its rows. */
export const NOTICE_SECTION = 'flex flex-none flex-col gap-1'
export const NOTICE_SECTION_LABEL = 'flex items-baseline justify-between'
/** An arriving one's foot: «ora», then the bar counting its time down; the whole foot line wide
 * (Banner's foot is a flex row, where it would shrink to «ora» and leave the bar no width). */
export const NOTICE_TIMER = 'flex w-full items-center gap-2'
export const NOTICE_TIMER_BAR = 'flex-1'
/** The filters' row at the head of the body: the filters at their own width; where the three do
 * not fit (the phone's sheet, 22 px short at 360) the row scrolls sideways, inside the sheet's
 * width (the Dialog's one column holds it). */
export const NOTICE_FILTERS = 'flex flex-none overflow-x-auto touch-pan-x'
/** One section's rows: as tall as they are (the body scrolls, never the lists squeezed). */
export const NOTICE_LIST = 'flex-none'
/** «Elimina le lette» and «Elimina tutte»: Lows in line with the text, as the Popover's foot
 * action, side by side (one under the other where they do not fit). */
export const NOTICE_CLEAR = '-ml-(--d-pad-x-sm) flex flex-wrap self-start'
/** Ridisegno 2 · 05: the phone's Notifiche page (`ed-notices`), the Popover's body in a column. */
export const NOTICE_PAGE = 'flex flex-col gap-4'

/** The arriving ones, placed as X06's floating Banner (frame r13-x06: `container-sm` wide, 12 from
 * the edge, `z-toast`), top right under the desktop's bar; the phone's whole width under the
 * system's bar within the margins; TV in the safe area, as wide as the TV-sized words ask up to a Dialog's width. Stacked 8 apart. */
export const NOTICE_BANNERS =
  'fixed top-shell-bar right-3 z-toast flex w-sm max-w-full flex-col gap-2 touch:top-safe-top-touch touch:inset-x-layout-margin-touch touch:w-auto tv:top-layout-margin-y-tv tv:right-layout-margin-tv tv:w-auto tv:max-w-(--d-dialog-w)'
