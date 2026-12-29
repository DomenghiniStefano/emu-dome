// The regional versions of one game (#102), as Rust grouped them (`emudome_core::library::group`):
// which family a game is in, and which games the library tucks behind their family's tile. Rust
// decides the shown version (pinned, else launched last, else added first); this only indexes it,
// once per change of the families, never per render. Pure.
import type { GameFamily, GameId, LibraryGame } from '@/emu'

export interface FamilyIndex {
  /** Every version's family. */
  byGame: Map<GameId, GameFamily>
  /** The versions behind a tile: in a family and not its shown one. */
  tucked: Set<GameId>
}

export function familyIndex(families: GameFamily[]): FamilyIndex {
  const byGame = new Map<GameId, GameFamily>()
  const tucked = new Set<GameId>()
  for (const f of families)
    for (const id of f.versions) {
      byGame.set(id, f)
      if (id !== f.shown) tucked.add(id)
    }
  return { byGame, tucked }
}

/**
 * The games as tiles: one per family, every other game as it is. A family's tile is its shown
 * version; with that one not among `games` (only on Google Drive, the others on this device), the
 * one launched last among those that are, else the first in the family's rows: a family with a
 * version here never loses its tile.
 */
export function oneTilePerFamily(games: LibraryGame[], index: FamilyIndex): LibraryGame[] {
  if (index.tucked.size === 0) return games
  const tiles = new Map<GameFamily, LibraryGame>()
  for (const g of games) {
    const f = index.byGame.get(g.id)
    if (!f) continue
    const held = tiles.get(f)
    if (!held || standsBefore(g, held, f)) tiles.set(f, g)
  }
  return games.filter(g => {
    const f = index.byGame.get(g.id)
    return !f || tiles.get(f) === g
  })
}

function standsBefore(a: LibraryGame, b: LibraryGame, f: GameFamily): boolean {
  if (a.id === f.shown || b.id === f.shown) return a.id === f.shown
  const played = (b.lastPlayed ?? 0) - (a.lastPlayed ?? 0)
  return (played || f.versions.indexOf(a.id) - f.versions.indexOf(b.id)) < 0
}

/** How many versions the game's family holds; 0 for a game in none. */
export function versionCount(index: FamilyIndex, id: GameId): number {
  return index.byGame.get(id)?.versions.length ?? 0
}
