// Kit «GameRow» (DS v2): a game in a list (a ListItem in an `ed-list`): the phone's Library, and
// every list of games (search, folders); `--saves`, a game in the Saves' column.

// Which row (Kit `ed-gamerow`, `ed-gamerow--saves`).
export const GameRowKind = {
  // The whole row opens the game's details; «Gioca» on it, a Low icon.
  Game: 'game',
  // The Saves' column (`--saves`): the whole row opens the game's saves; what is saved and how much
  // it weighs, «Messo da parte» when the game's save could not be read; the open one is «where you
  // are» on the desktop and in TV; the chevron at its end.
  Saves: 'saves',
} as const
export type GameRowKind = (typeof GameRowKind)[keyof typeof GameRowKind]

/** A game row: cover and text 16 apart, both centred in the row (its link fills ListItem's default
 * slot, which ListItem would take for running text and top-align); the ring inside the whole row
 * while its link has the focus; the separator after the 48 cover. */
export const GAMEROW =
  'items-center gap-4 lead-after-lead:before:left-(--gamerow-rule) gamerow-focus:outline-solid gamerow-focus:outline-(length:--d-ring) gamerow-focus:-outline-offset-(--d-ring) gamerow-focus:outline-focus-ring'

/** A row with «Scarica» in words (E02's list, a02-012): the name on two lines, and where the text
 * column would be under 64 (a 360 phone) the button goes on its own line, at the end: beside it the
 * names were cut to «Coral…» and the line broke in three. At 393 it stays beside, as the frame. */
export const GAMEROW_WORDS = 'flex-wrap gap-y-2 item-text:basis-16 item-trail:ml-auto'

/** The link over the whole row (`ed-gamerow__open`): its words are the row's, so its name says the
 * state and the time too; the row's buttons sit above it. */
export const GAMEROW_OPEN =
  'm-0 flex min-w-0 cursor-pointer appearance-none flex-col gap-0.5 border-0 bg-transparent p-0 text-left font-sans text-ink before:absolute before:inset-0'

export const GAMEROW_TITLE = {
  plain: 'truncate text-(length:--d-label-fs) leading-(--d-label-lh) font-normal tv:font-book',
  missing:
    'truncate text-(length:--d-label-fs) leading-(--d-label-lh) font-normal tv:font-book text-ink-muted',
  // In the Saves (and beside «Scarica» in words): up to two lines.
  saves: 'line-clamp-2 text-(length:--d-label-fs) leading-(--d-label-lh) font-normal tv:font-book',
} as const
export const GAMEROW_SUB =
  'flex flex-wrap items-center gap-x-1.5 gap-y-1 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted tv:font-medium'
export const GAMEROW_SUB_ICON = 'icon size-icon-sm text-ink-muted'

/** «Gioca», a Low icon in `ink-muted`, in TV too (`.ed-gamerow .ed-item__trail .ed-btn--icon`). */
export const GAMEROW_PLAY = 'text-ink-muted tv:text-ink-muted'

/** A Saves row (centred, as GAMEROW): the open game's mark of «where you are», as the Navigation's current section:
 * `accent-text`, `--d-mark` wide, 24 tall, on the left edge. */
export const GAMEROW_SAVES =
  'items-center aria-[current=true]:after:absolute aria-[current=true]:after:top-1/2 aria-[current=true]:after:left-0 aria-[current=true]:after:h-6 aria-[current=true]:after:w-(--d-mark) aria-[current=true]:after:-translate-y-1/2 aria-[current=true]:after:rounded-r-full aria-[current=true]:after:bg-accent-text'
/** «Messo da parte» (frames r08-v01): on the desktop at the row's end; on the phone and in TV
 * under the sub line, 4 · 8 below it. One copy per place, the other not laid out. */
export const GAMEROW_ASIDE_END = 'flex touch:hidden tv:hidden'
export const GAMEROW_ASIDE_UNDER = 'hidden touch:flex touch:mt-1 tv:flex tv:mt-2'
/** A Saves row’s chevron: it opens a page (a08-002, every density). */
export const GAMEROW_CHEVRON = 'icon block size-(--d-icon)'
/** «Scegli il gioco» (`pick`, frame r08-v05-p-2): on the phone the chosen game has no mark on the
 * left; its check at the row's end, as the chevron is drawn. */
export const GAMEROW_PICK = 'touch:after:hidden'
export const GAMEROW_PICKED = 'icon hidden size-(--d-icon) touch:block'
