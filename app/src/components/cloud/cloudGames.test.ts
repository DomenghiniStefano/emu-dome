// The Cloud section's games (#190): the one list by title, each game's place and actions, the
// other devices, the library's games joined in, and how fresh the list is.
import { describe, expect, it, vi } from 'vitest'
import type { CloudGame, GameId, LibraryGame } from '@/emu'
import {
  GAMES_MAX_AGE_MS,
  cloudRows,
  filterGames,
  gamePlace,
  gamesStale,
  deviceUpdated,
  otherDevices,
  rowAction,
  rowMenu,
  withLibrary,
} from './cloudGames'
vi.mock('@/emu', () => ({ emu: {} }))

const id = (hex: string) => `gba:${hex}` as GameId
const game = (over: Partial<CloudGame>): CloudGame => ({
  id: id('01'),
  title: 'Game',
  console: 'gba',
  size: 1024,
  state: 'both',
  here: true,
  onDrive: true,
  savesOnDrive: false,
  devices: [],
  ...over,
})

const onlyHere = game({ id: id('a1'), title: 'Metroid Fusion', state: 'localOnly', onDrive: false })
const onlyDrive = game({ id: id('a2'), title: 'Golden Sun', state: 'driveOnly', here: false })
const both = game({ id: id('a3'), title: 'Advance Wars', devices: ['Deck'] })
const conflict = game({ id: id('a4'), title: 'Zelda', console: 'nds', state: 'conflict' })
const ALL = [both, onlyDrive, conflict, onlyHere]

describe('filterGames', () => {
  it('keeps every game with no console on and nothing typed', () => {
    expect(filterGames(ALL, [], '')).toEqual(ALL)
  })
  it('keeps the consoles on, and the titles holding every word typed, any case or accent', () => {
    expect(filterGames(ALL, ['nds'], '').map(g => g.title)).toEqual(['Zelda'])
    expect(filterGames(ALL, [], 'GOLDEN sun').map(g => g.title)).toEqual(['Golden Sun'])
    expect(filterGames(ALL, [], 'sun wars')).toEqual([])
    expect(filterGames(ALL, ['gba'], 'zelda')).toEqual([])
  })
})

describe('cloudRows', () => {
  it('lists every game: in both places (two versions too), only here, only on Drive, by title', () => {
    expect(cloudRows(ALL).map(g => g.title)).toEqual([
      'Advance Wars',
      'Zelda',
      'Metroid Fusion',
      'Golden Sun',
    ])
  })

  it('sorts ignoring case and accents, then by id', () => {
    const a = game({ id: id('b2'), title: 'éclair' })
    const b = game({ id: id('b1'), title: 'Eclair' })
    const c = game({ id: id('b3'), title: 'dune' })
    expect(cloudRows([a, b, c]).map(g => g.id)).toEqual([id('b3'), id('b1'), id('b2')])
  })

  it('leaves the list it was given as it was', () => {
    const list = [onlyDrive, both]
    cloudRows(list)
    expect(list).toEqual([onlyDrive, both])
  })
})

describe('gamePlace', () => {
  it('says where the file is, two versions first', () => {
    expect(gamePlace(both)).toBe('both')
    expect(gamePlace(onlyHere)).toBe('here')
    expect(gamePlace(onlyDrive)).toBe('drive')
    expect(gamePlace(conflict)).toBe('conflict')
  })
})

describe('rowAction and rowMenu', () => {
  it('uploads, downloads, or offers to take the file off Drive', () => {
    expect(rowAction(onlyHere)).toBe('upload')
    expect(rowAction(onlyDrive)).toBe('download')
    expect(rowAction(both)).toBe('remove')
    expect(rowAction(conflict)).toBe('remove')
  })

  it('keeps a game in both places behind «Altre azioni», its versions first', () => {
    expect(rowMenu(both)).toEqual(['remove'])
    expect(rowMenu(conflict)).toEqual(['choose', 'remove'])
    expect(rowMenu(onlyHere)).toEqual([])
    expect(rowMenu(onlyDrive)).toEqual([])
    expect(rowMenu({ ...conflict, here: false })).toEqual(['choose'])
  })
})

describe('otherDevices', () => {
  it('counts each device’s games, by name', () => {
    const games = [
      game({ id: id('d1'), devices: ['Telefono', 'Deck'] }),
      game({ id: id('d2'), devices: ['deck 2'] }),
      game({ id: id('d3'), devices: ['Telefono'] }),
    ]
    expect(otherDevices(games)).toEqual([
      { name: 'Deck', games: 1 },
      { name: 'deck 2', games: 1 },
      { name: 'Telefono', games: 2 },
    ])
  })

  it('is empty when no other device has a list', () => {
    expect(otherDevices([onlyHere, onlyDrive])).toEqual([])
  })
})

describe('withLibrary', () => {
  const lib = (over: Partial<LibraryGame>) =>
    ({
      id: id('c1'),
      console: 'gba',
      title: 'Added',
      size: 2048,
      available: true,
      hidden: false,
      ...over,
    }) as LibraryGame

  it('adds a library game the list does not know yet, only here', () => {
    const added = lib({})
    const kept = lib({ id: both.id, title: both.title })
    expect(withLibrary([both], [kept, added])).toEqual([
      both,
      game({
        id: id('c1'),
        title: 'Added',
        size: 2048,
        state: 'localOnly',
        onDrive: false,
        devices: [],
      }),
    ])
  })

  it('takes the library title of a game it has (the user renamed it)', () => {
    const rows = withLibrary([both], [lib({ id: both.id, title: 'Renamed' })])
    expect(rows[0]?.title).toBe('Renamed')
  })

  it('reads a game whose file left this device as only on Drive', () => {
    const rows = withLibrary([both], [lib({ id: both.id, title: both.title, available: false })])
    expect(rows).toEqual([{ ...both, here: false, state: 'driveOnly' }])
  })

  it('drops a game gone from the library that Drive does not have either', () => {
    expect(withLibrary([onlyHere, both], [lib({ id: both.id, title: both.title })])).toEqual([both])
  })

  it('keeps a game gone from the library that Drive has, now only there', () => {
    expect(withLibrary([both], [])).toEqual([{ ...both, here: false, state: 'driveOnly' }])
    expect(withLibrary([conflict], [])).toEqual([{ ...conflict, here: false }])
  })
})

describe('gamesStale', () => {
  it('reads again a list never read, or older than its age', () => {
    expect(gamesStale(null, 1000)).toBe(true)
    expect(gamesStale(1000, 1000 + GAMES_MAX_AGE_MS - 1)).toBe(false)
    expect(gamesStale(1000, 1000 + GAMES_MAX_AGE_MS)).toBe(true)
    // A clock set back: read again rather than trust a time in the future.
    expect(gamesStale(5000, 1000)).toBe(true)
  })
})

describe('deviceUpdated', () => {
  const devices = [
    { name: 'PC', updated: 5, thisDevice: true },
    { name: 'Phone', updated: 7, thisDevice: false },
    { name: 'Phone', updated: 9, thisDevice: false },
    { name: 'Deck', updated: null, thisDevice: false },
  ]

  it('gives this device its own date and a name the newest of its lists', () => {
    expect(deviceUpdated(devices, { thisDevice: true })).toBe(5)
    expect(deviceUpdated(devices, { name: 'Phone' })).toBe(9)
    expect(deviceUpdated(devices, { name: 'Deck' })).toBeNull()
  })
})
