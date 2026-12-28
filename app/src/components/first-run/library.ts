// What the first run shows of the library: step 1's games per console (counted by
// lib/consoleCounts.ts), the covers on the scenes' cartridges.
import type { LibraryGame } from '@/emu'
import type { MessageKey } from '@/i18n/typed'
import { consoleCounts, countByConsole } from '@/lib/consoleCounts'

/** Step 1's tiles in the frame's order and with its short names: GB e GBC, GBA, DS, 3DS. */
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

/** The scenes' cartridges (5 at most, a01-124, a01-150): games not hidden, by title. */
export function readyCovers<G extends Pick<LibraryGame, 'title' | 'hidden'>>(
  games: G[],
  max = 5,
): G[] {
  return [...games]
    .filter(g => !g.hidden)
    .sort((a, b) => a.title.localeCompare(b.title))
    .slice(0, max)
}
