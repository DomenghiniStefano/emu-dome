// The Cloud section's own layout (r10 frames): where the design system's components sit on the
// page. The components draw themselves; these place them as the frames do.

/** The section's nav scope, the page filling the shell's main. */
export const ROOT = 'flex min-h-0 flex-1'

/** The phone on its side (r10-y02-y04-cloud-collegato-l): the account line and the status card a
 * 300 column on the left, the tabs and their panel beside it, 24 apart. */
export const PAGE_SIDE =
  'touch:landscape:grid touch:landscape:grid-cols-library-side touch:landscape:items-start touch:landscape:gap-x-6'
/** The account line over the status card, 8 apart (the phone upright too, r10-y02 p). */
export const PAGE_TOP = 'flex flex-col gap-2'
export const PAGE_SIDE_LEFT = 'touch:landscape:col-start-1'
export const PAGE_SIDE_RIGHT =
  'touch:landscape:col-start-2 touch:landscape:row-start-1 touch:landscape:row-span-2'

/** «Account Google collegato» and «Esci»: in the head on the desktop, a row across the page on the
 * phone (space-between), beside the tabs in TV. */
export const ACCOUNT = 'flex items-center gap-3 tv:gap-4'
export const ACCOUNT_ROW = 'flex items-center justify-between gap-3'
/** The frame's words over which account it is; the account cut short rather than pushing «Esci». */
export const ACCOUNT_WHO = 'flex min-w-0 flex-col'
export const ACCOUNT_ID = 'truncate'

/** The tabs and their panel, 16 apart (TV 20); in TV the tabs share a row with the account. */
export const TABS = 'flex flex-col gap-4 tv:gap-5'
export const TABS_ROW = 'flex items-center gap-8'
export const TABS_LIST_TV = 'min-w-0 flex-1'
/** The tabs move out by a tab's padding so the first word lines up with the page (desktop, TV). */
export const TABS_LIST = '-ml-(--d-pad-x-sm)'
/** «Cosa sincronizzare»: its blocks a block gap apart. */
export const PANEL_BLOCKS = 'flex flex-col gap-(--d-block-gap)'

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

/** G14's sign in the top bar on the desktop: the bell's box (a Small button), its icon the
 * Button's size, muted; the tick in `success`; the cloud pulsing (pending token, motion.css). */
export const SIGN = 'grid size-(--d-ctl-sm) flex-none place-items-center text-ink-muted'
export const SIGN_ICON = 'icon size-(--d-icon)'
export const SIGN_PULSE = 'motion-ok:animate-pulse-sign'
export const SIGN_DONE = 'text-success'
