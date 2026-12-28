// The Cloud pages' own layout (a10 frames): where the design system's components sit on the page.
// The components draw themselves; these place them as the frames do.

/** The section's nav scope, the page filling the shell's main. */
export const ROOT = 'flex min-h-0 flex-1'

/** A page's blocks a block gap apart. */
export const PANEL_BLOCKS = 'flex flex-col gap-(--d-block-gap)'

/** The page's rows: one list, in TV two side by side (a10-018). */
export const PAGE_ROWS =
  'flex flex-col gap-(--d-block-gap) tv:grid tv:grid-cols-2 tv:items-start tv:gap-x-6'

/** «Account Google collegato» and «Esci» on a row (space-between); the words over which account it
 * is, the account cut short rather than pushing «Esci». */
export const ACCOUNT_ROW = 'flex items-center justify-between gap-3'
export const ACCOUNT_WHO = 'flex min-w-0 flex-col'
export const ACCOUNT_ID = 'truncate'

/** The folder question's body: the folders found, then the new folder's name and «Crea la
 * cartella» on one row (the name taking the room); on the phone one under the other, across. */
export const FOLDER_BODY = 'flex flex-col gap-3 tv:gap-4'
export const FOLDER_NEW = 'flex flex-wrap items-center gap-2 touch:flex-col touch:items-stretch'
export const FOLDER_NAME = 'min-w-0 flex-1 touch:flex-none'

/** The Drive folder's actions under its row, side by side, moved out by a button's padding. */
export const FOLDER_ACTIONS = 'flex flex-wrap gap-2 -ml-(--d-pad-x-sm)'

/** «Giochi»: the list, then «Aggiorna» moved out by its padding so its word lines up. */
export const GAMES = 'flex flex-col gap-2'
/** The search and the console Chips over the list (not in the frames: the old list's filter). */
export const GAMES_FILTER = 'flex flex-col gap-2'
export const GAMES_SEARCH = 'w-full'
export const GAMES_REFRESH = 'self-start -ml-(--d-pad-x-sm)'

/** The status card's meter note, a card's description under the bar. */
export const METER_NOTE = 'mt-1'

/** A game's place under its sub on the phone (the frame's flex and spacing-1), in the trail
 * elsewhere. */
export const BADGE_BELOW = 'mt-1 hidden touch:flex'
export const BADGE_TRAIL = 'touch:hidden'

/** Signed out (r10-y01): a 560 column in the middle of the desktop's page; on the phone at its
 * bottom, the button across it. */
export const SIGNED_OUT_PLACE =
  'grid flex-1 place-items-center pb-16 touch:flex touch:flex-col touch:justify-end touch:pb-2'
export const SIGNED_OUT = 'flex w-library-empty max-w-full flex-col gap-6 touch:w-auto touch:gap-7'
export const SIGNED_OUT_POINTS = 'm-0 flex list-none flex-col gap-3 p-0'
export const SIGNED_OUT_POINT = 'flex items-start gap-3'
/** A point's check, as a row's lead (`ed-item__lead`: `ink-muted`, the solo icon's size). */
export const SIGNED_OUT_ICON = 'icon size-(--d-icon-solo) flex-none text-ink-muted'
export const SIGNED_OUT_ACT =
  'flex items-center gap-4 touch:flex-col touch:items-stretch touch:gap-3'

/** The page's live region: read by a screen reader, not drawn. */
export const SR = 'sr-only'
