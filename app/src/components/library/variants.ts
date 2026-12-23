// The Library's own layout (r02 frames): where the design system's components sit on the page. The
// components draw themselves; these place them as the frames do.

/** The phone on its side (r02-l01-libreria-l): «Continua a giocare» a 300 column on the left, the
 * games beside it, 24 apart; the page states across both. */
export const PAGE_SIDE =
  'touch:landscape:grid touch:landscape:grid-cols-library-side touch:landscape:items-start touch:landscape:gap-x-6'
export const PAGE_SIDE_WIDE = 'touch:landscape:col-span-full'
export const PAGE_SIDE_GAMES = 'touch:landscape:col-start-2'

/** «I tuoi giochi»'s row: the chips, and the order's button at its end (16 apart, the phone 8). */
export const TOOLBAR = 'flex items-center justify-between gap-4 touch:gap-2'
/** On the phone the chips take the row and scroll sideways (ChipRow's own). */
export const TOOLBAR_CHIPS = 'touch:min-w-0 touch:flex-1'

/** L03 off the phone (r02-l03-ordina-e-filtra-d): «Ordina per» and «Mostra» side by side in the
 * wide Popover, 24 apart, each a column from the top. */
export const FILTERS_SIDE = 'grid grid-cols-2 items-start gap-x-6'
export const FILTERS_SIDE_COLUMN = 'flex min-w-0 flex-col'

/** The page's live region: read by a screen reader, not drawn. */
export const LIVE = 'sr-only'

/** L02: the framed empty state in the middle of the desktop's page, 560 wide; elsewhere the
 * page's empty state in the middle of its height. A cap, not a width: the page sets its blocks'
 * width (SectionPage `*:w-full`), which a width here would lose to. */
export const EMPTY = 'm-auto box-border max-w-library-empty touch:max-w-none tv:max-w-none'

/** The file dragged over the window (r02 «Trascina un file»): the scrim over everything, the framed
 * empty state 12 inside it. */
export const DROP_SCRIM = 'pointer-events-none fixed inset-0 z-dialog bg-scrim'
export const DROP = 'absolute inset-3 box-border justify-center'
