// Kit «CoverTile» (DS v2): a game in the Library's grid (`ed-tiles`), on the desktop, the phone
// (the compact grid) and in TV. The cover at the column's width, the name on two lines, the meta
// under it; the whole tile opens the game's details.

/** The grid (`ed-tiles`): columns of at least 152 · 104 (TV seven), 28 × 16 apart (phone 20 × 12,
 * TV 48 × 40). */
export const TILES =
  'grid grid-cols-(--d-tiles-cols) gap-x-(--d-tiles-gap-x) gap-y-(--d-tiles-gap-y)'

/** The tile: cover and text 10 apart (TV 16). */
export const TILE =
  'group/tile relative flex min-w-0 flex-col gap-(--d-tile-gap) font-sans text-ink'

/** The button over the whole tile that opens the details (`ed-tile__open`): it draws no ring of its
 * own, the cover does. */
export const TILE_OPEN =
  'absolute inset-0 m-0 cursor-pointer appearance-none rounded-sm border-0 bg-transparent p-0'

// The cover: the ring around it while the tile's button has the focus (6 further out on a game
// with versions); in TV it grows from its foot, raised.
const COVER_RING =
  'tile-focus:outline-solid tile-focus:outline-(length:--d-ring) tile-focus:outline-focus-ring tv:origin-bottom motion-ok:tv:transition-lift tv:tile-focus:scale-(--scale-focus-tv) tv:tile-focus:shadow-md'
export const TILE_COVER = {
  plain: `${COVER_RING} tile-focus:outline-offset-(--d-tile-ring-off)`,
  stack: `${COVER_RING} tile-focus:outline-offset-(--d-tile-ring-off-stack)`,
} as const

/** «Gioca» / «Riprendi» and «…» over the cover, at its foot (`ed-tile__actions`): on the desktop
 * under the pointer or with the focus inside the tile, on the glass; never on the phone or in TV.
 * Hidden, they take no press. */
export const TILE_ACTIONS =
  'pointer-events-none absolute inset-x-0 top-0 box-border flex aspect-4/5 items-end justify-between gap-1 rounded-sm p-2 opacity-0 group-hover/tile:opacity-100 group-focus-within/tile:opacity-100 motion-ok:transition-opacity motion-ok:duration-fast motion-ok:ease-out touch:hidden tv:hidden group-hover/tile:*:pointer-events-auto group-focus-within/tile:*:pointer-events-auto'

export const TILE_TEXT = 'flex min-w-0 flex-col gap-0.5'
export const TILE_TITLE = {
  plain:
    'm-0 line-clamp-2 text-(length:--d-label-fs) leading-(--d-label-lh) font-normal tv:font-book',
  missing:
    'm-0 line-clamp-2 text-(length:--d-label-fs) leading-(--d-label-lh) font-normal tv:font-book text-ink-muted',
} as const
/** The meta (console · time · date), on one line with the ellipsis on the phone. */
export const TILE_META =
  'm-0 flex items-center gap-1 text-(length:--d-caption-fs) leading-(--d-caption-lh) font-normal text-ink-muted tv:font-medium touch:whitespace-nowrap'
export const TILE_META_TEXT = 'touch:truncate'
/** The cloud in the «Su Google Drive» badge on the cover. */
export const TILE_BADGE_ICON = 'icon size-icon-sm'
