// Controller / keyboard steps inside the cover grid (Trello #91), by row and column instead of
// measuring every tile. Each tile has three focusables: its cover (the click area, on top) and,
// below it, «Gioca» and «…» (CoverTile.vue). The moves are those nav.ts's spatial rule made on
// the full grid:
// - cover: down to its own strip, up to the strip of the tile above, left / right to the next
//   cover in the row;
// - strip («Gioca», «…»): left / right along the row's strips, up to its own cover, down to the
//   cover below (the last game when the row below is shorter);
// - the wide first game (`GridShape.wide`, the computer's last played game) holds two columns of
//   row 0: its cover, then its panel's two buttons (`wideStep`);
// - a strip lands on «Gioca», or on «…» when the game cannot be played («Gioca» aria-disabled).
// `null`: the step leaves the grid (top row up, first column left, last column right, last row
// down), and nav.ts moves spatially from there (toolbar, «Continua a giocare», the rail).
// The phone's list and compact grid (#29) have their own steps below (`listStep`: the compact grid moves as the list).
import type { Direction } from '@/nav'

/** The focusable parts of a tile, top to bottom, left to right. */
export type CoverPart = 'cover' | 'play' | 'more'
/** One focusable part of one game of the grid. */
export interface CoverCell {
  index: number
  part: CoverPart
}

export const COVER_PARTS: readonly CoverPart[] = ['cover', 'play', 'more']

export interface GridShape {
  cols: number
  count: number
  /** Whether game `i`'s «Gioca» can take the focus. */
  playable: (i: number) => boolean
  /**
   * The first game is drawn two columns wide (LastPlayedTile, the computer's grid): its cover on
   * the left column, its panel («Riprendi», «Salvataggi») on the right one. Only from `WIDE_MIN_COLS` columns (`leadOf`).
   */
  wide?: boolean
}

/** The fewest columns a wide first game is drawn in: with two, it stays one column wide. */
export const WIDE_MIN_COLS = 3

/** What the wide first game adds to the slots before the others: its second column. */
export const leadOf = (g: Pick<GridShape, 'cols' | 'wide'>): number =>
  g.wide && g.cols >= WIDE_MIN_COLS ? 1 : 0

/** The grid slot (a column of a row, counted from the top left) game `i` starts at. */
const slotOf = (i: number, lead: number) => (i === 0 ? 0 : i + lead)

/** The game that holds `slot`: the wide first game holds slots 0 and 1. */
const indexAt = (slot: number, lead: number) => (slot <= lead ? 0 : slot - lead)

/** The first and last game of the row of `index`, and that game's column. */
function rowOfGame(index: number, cols: number, count: number, lead: number) {
  const slot = slotOf(index, lead)
  const row = Math.floor(slot / cols)
  const first = row === 0 ? 0 : row * cols - lead
  const last = Math.min((row + 1) * cols - lead, count) - 1
  return { row, first, last, col: slot % cols }
}

/** The strip part a step onto game `i`'s strip lands on. */
const stripOf = (i: number, g: GridShape): CoverCell => ({
  index: i,
  part: g.playable(i) ? 'play' : 'more',
})

/** The strip parts of the row from `first` to `last`, left to right. */
function rowStrip(first: number, last: number, g: GridShape): CoverCell[] {
  const cells: CoverCell[] = []
  for (let i = first; i <= last; i++) {
    if (g.playable(i)) cells.push({ index: i, part: 'play' })
    cells.push({ index: i, part: 'more' })
  }
  return cells
}

/**
 * The wide first game's parts: its cover on the left, on the right its panel with «Riprendi»
 * (`play`, when it can start) over «Salvataggi» (`more`). Right from the cover goes to the panel
 * and from the panel to the next game; down from the cover goes below it, from the panel (its
 * last button) below the right column.
 */
function wideStep(from: CoverCell, dir: Direction, g: GridShape, cols: number): CoverCell | null {
  const panel = (): CoverCell => stripOf(0, g)
  const below = (col: number): CoverCell | null =>
    cols < g.count + 1
      ? { index: Math.min(indexAt(cols + col, 1), g.count - 1), part: 'cover' }
      : null
  if (from.part === 'cover') {
    switch (dir) {
      case 'up':
      case 'left':
        return null
      case 'down':
        return below(0)
      case 'right':
        return panel()
    }
  }
  switch (dir) {
    case 'up':
      return from.part === 'more' && g.playable(0) ? { index: 0, part: 'play' } : null
    case 'down':
      return from.part === 'play' ? { index: 0, part: 'more' } : below(1)
    case 'left':
      return { index: 0, part: 'cover' }
    case 'right':
      return g.count > 1 ? { index: 1, part: 'cover' } : null
  }
}

/** Where a step from `from` lands in the grid, or null when it leaves the grid. */
export function coverStep(from: CoverCell, dir: Direction, g: GridShape): CoverCell | null {
  const cols = Math.max(1, g.cols)
  const { index } = from
  if (index < 0 || index >= g.count) return null
  const lead = leadOf({ cols, wide: g.wide })
  if (lead && index === 0) return wideStep(from, dir, g, cols)
  const { row, first: rowFirst, last: rowLast, col } = rowOfGame(index, cols, g.count, lead)
  // The game below, or the last one when the row below is shorter; none on the last row.
  const below =
    (row + 1) * cols - lead < g.count
      ? Math.min(indexAt((row + 1) * cols + col, lead), g.count - 1)
      : null
  const above = row > 0 ? indexAt((row - 1) * cols + col, lead) : null

  if (from.part === 'cover') {
    switch (dir) {
      case 'up':
        return above === null ? null : stripOf(above, g)
      case 'down':
        return stripOf(index, g)
      case 'left':
        if (lead && index === 1) return stripOf(0, g)
        return index > rowFirst ? { index: index - 1, part: 'cover' } : null
      case 'right':
        return index < rowLast ? { index: index + 1, part: 'cover' } : null
    }
  }
  switch (dir) {
    case 'up':
      return { index, part: 'cover' }
    case 'down':
      return below === null ? null : { index: below, part: 'cover' }
    case 'left':
    case 'right': {
      const strip = rowStrip(rowFirst, rowLast, g)
      const at = strip.findIndex(c => c.index === index && c.part === from.part)
      if (at < 0) return null
      // The first strip of the row after the wide game goes back to its panel.
      if (lead && dir === 'left' && at === 0 && index === 1) return { index: 0, part: 'more' }
      return strip[at + (dir === 'left' ? -1 : 1)] ?? null
    }
  }
}

/** A step of the grid: where `from` lands, or null when the step leaves it. */
export type CellStep = (from: CoverCell, dir: Direction, g: GridShape) => CoverCell | null

/**
 * The phone's list (#29, GameRow.vue): one game per row, its row (`cover`, the click area) and,
 * at its right, «Gioca» / «Riprendi» (`play`, when `playable`; no «…»). The phone's compact grid
 * (CompactTile.vue) moves the same way: each tile its cover and the play button in its corner
 * (owner, 2026-12-02: every tile has one), so a column is one step a row. On its side the list has
 * two columns of rows (#105): `cols` games side by side. Up / down move by row and keep the side
 * (a row without its button takes the row; the last game when the row below is shorter); left /
 * right go between a row and its button, and on to the next column's row (its button going
 * left, the row going right). The first row up, the last down, left from the first column's row
 * and right from the last column's button leave the list.
 */
export function listStep(from: CoverCell, dir: Direction, g: GridShape): CoverCell | null {
  const cols = Math.max(1, g.cols)
  const { index } = from
  if (index < 0 || index >= g.count) return null
  const col = index % cols
  const rowFirst = index - col
  const rowLast = Math.min(rowFirst + cols, g.count) - 1
  const cover = (i: number): CoverCell => ({ index: i, part: 'cover' })
  const play = (i: number): CoverCell => ({ index: i, part: 'play' })
  const sameSide = (i: number): CoverCell =>
    from.part === 'play' && g.playable(i) ? play(i) : cover(i)
  switch (dir) {
    case 'up':
      return index >= cols ? sameSide(index - cols) : null
    case 'down':
      // The last game when the row below is shorter; none from the last row.
      return rowFirst + cols < g.count ? sameSide(Math.min(index + cols, g.count - 1)) : null
    case 'left':
      if (from.part === 'play') return cover(index)
      if (index === rowFirst) return null
      return g.playable(index - 1) ? play(index - 1) : cover(index - 1)
    case 'right':
      if (from.part === 'cover' && g.playable(index)) return play(index)
      return index < rowLast ? cover(index + 1) : null
  }
}
