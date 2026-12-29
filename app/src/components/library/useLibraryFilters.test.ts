// The Library's tiles with games only on Google Drive (E02) and regional families (#102): a family
// keeps its tile for the version on this device, and has one only; «Solo quelli su questo…» leaves
// the Drive-only ones out.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import type { GameFamily, GameId, LibraryGame } from '@/emu'
import { library } from '@/lib/library'
import { useLibraryFilters } from './useLibraryFilters'

vi.mock('@/emu', () => ({ emu: {} }))

const game = (id: string) =>
  ({
    id: id as GameId,
    console: 'gba',
    title: id,
    available: true,
    hidden: false,
    favourite: false,
    lastPlayed: null,
    playTimeSecs: 0,
    addedAt: 0,
  }) as unknown as LibraryGame

const family = (id: string, ...versions: string[]): GameFamily => ({
  id,
  shown: versions[0] as GameId,
  versions: versions as GameId[],
  pinned: false,
})

const ids = (games: LibraryGame[]) => games.map(g => g.id)

afterEach(() => {
  library.games = []
  library.families = []
})

describe('useLibraryFilters with Drive-only games', () => {
  // «a» is shown and only on Drive, «b» of the same family is here; «c» and «d» are only on Drive.
  const setUp = (mixed: boolean) => {
    const [a, b, c, d] = ['gba:a', 'gba:b', 'gba:c', 'gba:d'].map(game) as LibraryGame[]
    library.games = [a!, b!, c!, d!]
    library.families = [family('one', 'gba:a', 'gba:b'), family('two', 'gba:c', 'gba:d')]
    return useLibraryFilters(ref('name'), ref([a!, c!, d!]), ref(mixed))
  }

  it('keeps the local version’s tile and lists one Drive-only version per other family', () => {
    const f = setUp(false)
    expect(ids(f.games.value)).toEqual(['gba:b'])
    expect(ids(f.remote.value)).toEqual(['gba:c'])
    f.toggleShow('here')
    expect(ids(f.games.value)).toEqual(['gba:b'])
    expect(f.remote.value).toEqual([])
  })

  it('mixes them in the computer’s grid, one tile per family', () => {
    const f = setUp(true)
    expect(ids(f.games.value)).toEqual(['gba:b', 'gba:c'])
    expect(f.remote.value).toEqual([])
    f.toggleShow('here')
    expect(ids(f.games.value)).toEqual(['gba:b'])
  })
})
