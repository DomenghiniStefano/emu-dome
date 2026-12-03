// What the first run shows of the library: S02's search, S06's covers (S02's count per console
// is lib/consoleCounts.ts).
import type { LibraryGame } from '@/emu'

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
