// What the first run shows of the library: S02's search, its games per folder and per console
// (counted by lib/consoleCounts.ts), S06's covers.
import type { LibraryGame } from '@/emu'
import type { MessageKey } from '@/i18n/typed'
import { consoleCounts, countByConsole } from '@/lib/consoleCounts'

/** S02: how many games of the library come from the folder `path`. */
export const gamesIn = (games: readonly Pick<LibraryGame, 'folder'>[], path: string): number =>
  games.filter(g => g.folder === path).length

/** S02's tiles in the frame's order and with its short names: GB e GBC, GBA, DS, 3DS. */
const TILES: { id: string; label: MessageKey }[] = [
  { id: 'gb', label: 'firstRun.games.gbAndColor' },
  { id: 'gba', label: 'consoleShort.gba' },
  { id: 'nds', label: 'consoleShort.nds' },
  { id: '3ds', label: 'consoleShort.3ds' },
]

export function stepTiles(
  games: Pick<LibraryGame, 'console'>[],
): { id: string; label: MessageKey; count: number }[] {
  const counts = consoleCounts(countByConsole(games))
  return TILES.map(tile => ({ ...tile, count: counts.find(c => c.id === tile.id)?.count ?? 0 }))
}

/**
 * S02: the search (its bar, the games found, the count per console) shows from the moment a
 * folder or files were picked and the scan runs, before the folder is even listed, and stays
 * once there are folders or games: never a step that stays still after the picker closed.
 */
export function showsSearch(library: {
  scanning: boolean
  folders: readonly unknown[]
  games: readonly unknown[]
}): boolean {
  return library.scanning || library.folders.length > 0 || library.games.length > 0
}

/**
 * S02, a folder removed from row `removed`: the row whose X takes the focus among the `left` rows
 * drawn after it (the next one, now at the same place, else the previous one), or -1 when none
 * is left (the add button takes it).
 */
export function focusAfterRemoval(removed: number, left: number): number {
  return left === 0 ? -1 : Math.min(Math.max(removed, 0), left - 1)
}

/** S06: up to `max` covers of games not hidden, by title. */
export function readyCovers<G extends Pick<LibraryGame, 'title' | 'hidden'>>(
  games: G[],
  max = 3,
): G[] {
  return [...games]
    .filter(g => !g.hidden)
    .sort((a, b) => a.title.localeCompare(b.title))
    .slice(0, max)
}
