// X03's notifications (Ridisegno 27), composed of the Kit's Popover, List, ListItem, Segmented,
// Banner: only where the parts sit, no look of their own.

/** A row's action under its line (as the Cloud's place badge under a row: `spacing-1` above). */
export const NOTICE_ACTION = 'mt-1 flex'
/** The filters' row at the head of the body: the filters at their own width; where the three do
 * not fit (the phone's sheet, 22 px short at 360) the row scrolls sideways, never wider than the
 * sheet (`contain-inline-size`, as the lists). */
export const NOTICE_FILTERS = 'flex flex-none overflow-x-auto touch-pan-x contain-inline-size'
/** One section's rows: as tall as they are (the body scrolls, never the lists squeezed). Their
 * one-line texts ask no width of their own (`contain-inline-size`): on the phone the sheet (a grid
 * item, Dialog) would otherwise grow as wide as the longest line, past the screen. */
export const NOTICE_LIST = 'flex-none contain-inline-size'
/** «Elimina le lette»: a Low in line with the text, as the Popover's foot action. */
export const NOTICE_CLEAR = '-ml-(--d-pad-x-sm) self-start'

/** The arriving ones, placed as X06's floating Banner (frame r13-x06: `container-sm` wide, 12 from
 * the edge, `z-toast`), top right under the desktop's bar; the phone's whole width under the
 * system's bar within the margins; TV in the safe area, as wide as the TV-sized words ask up to a Dialog's width. Stacked 8 apart. */
export const NOTICE_BANNERS =
  'fixed top-shell-bar right-3 z-toast flex w-sm max-w-full flex-col gap-2 touch:top-safe-top-touch touch:inset-x-layout-margin-touch touch:w-auto tv:top-layout-margin-y-tv tv:right-layout-margin-tv tv:w-auto tv:max-w-(--d-dialog-w)'
/** In game, over the game: the Snackbars' host (form Game) fixed to the window, one under another. */
export const NOTICE_GAME_HOST = 'fixed flex-col items-center gap-2'
