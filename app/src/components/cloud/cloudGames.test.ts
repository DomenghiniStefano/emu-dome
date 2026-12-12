// The Cloud section's games (#190): the two places' views, what needs an action on top, the
// console chips and the search, the library's games joined in, and how fresh the list is.
import { describe, expect, it, vi } from 'vitest'
import type { CloudGame, GameId, LibraryGame } from '@/emu'
import {
  CloudPlace,
  GAMES_MAX_AGE_MS,
  gamesStale,
  needsAction,
  placeChips,
  placeCounts,
  placeNote,
  placeRows,
  rowAction,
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

const ALL_CONSOLES = { console: 'all', query: '' } as const

describe('placeRows', () => {
  it('shows on this device every game here, the ones not on Drive first', () => {
    const rows = placeRows(ALL, CloudPlace.Device, ALL_CONSOLES)
    expect(rows.map(g => g.title)).toEqual(['Metroid Fusion', 'Advance Wars', 'Zelda'])
  })

  it('shows on the cloud every game on Drive, the ones missing here first', () => {
    const rows = placeRows(ALL, CloudPlace.Drive, ALL_CONSOLES)
    expect(rows.map(g => g.title)).toEqual(['Golden Sun', 'Advance Wars', 'Zelda'])
  })

  it('shows a game in both places in both views, a conflict by where its file is', () => {
    const device = placeRows(ALL, CloudPlace.Device, ALL_CONSOLES)
    const drive = placeRows(ALL, CloudPlace.Drive, ALL_CONSOLES)
    expect(device).toContain(both)
    expect(drive).toContain(both)
    expect(drive).toContain(conflict)
  })

  it('sorts by title within each part, ignoring case and accents', () => {
    const games = [
      game({ id: id('b1'), title: 'zelda', state: 'localOnly', onDrive: false }),
      game({ id: id('b2'), title: 'Écho', state: 'localOnly', onDrive: false }),
      game({ id: id('b3'), title: 'beta' }),
      game({ id: id('b4'), title: 'Alpha' }),
    ]
    expect(placeRows(games, CloudPlace.Device, ALL_CONSOLES).map(g => g.title)).toEqual([
      'Écho',
      'zelda',
      'Alpha',
      'beta',
    ])
  })

  it('keeps one console, and the titles that hold every word typed', () => {
    expect(placeRows(ALL, CloudPlace.Drive, { console: 'nds', query: '' })).toEqual([conflict])
    expect(placeRows(ALL, CloudPlace.Device, { console: 'all', query: ' fusion  METR ' })).toEqual([
      onlyHere,
    ])
    expect(placeRows(ALL, CloudPlace.Device, { console: 'all', query: 'zeldà' })).toEqual([
      conflict,
    ])
    expect(placeRows(ALL, CloudPlace.Device, { console: 'gba', query: 'golden' })).toEqual([])
  })
})

describe('needsAction and rowAction', () => {
  it('asks for the file to go where the view is', () => {
    expect(needsAction(onlyHere, CloudPlace.Device)).toBe(true)
    expect(needsAction(onlyDrive, CloudPlace.Drive)).toBe(true)
    expect(needsAction(both, CloudPlace.Device)).toBe(false)
    expect(needsAction(both, CloudPlace.Drive)).toBe(false)
  })

  it('uploads, downloads, or offers to take the file off Drive', () => {
    expect(rowAction(onlyHere)).toBe('upload')
    expect(rowAction(onlyDrive)).toBe('download')
    expect(rowAction(both)).toBe('remove')
    expect(rowAction(conflict)).toBe('remove')
  })
})

describe('placeNote', () => {
  it('says where else the game is', () => {
    expect(placeNote(onlyHere, CloudPlace.Device)).toBe('onlyHere')
    expect(placeNote(both, CloudPlace.Device)).toBe('alsoDrive')
    expect(placeNote(onlyDrive, CloudPlace.Drive)).toBe('onlyDrive')
    expect(placeNote(game({ here: false, devices: ['PC'] }), CloudPlace.Drive)).toBe('devices')
    expect(placeNote(both, CloudPlace.Drive)).toBe('alsoHere')
  })
})

describe('placeChips', () => {
  it('counts each console present in the view, in the library order', () => {
    expect(placeChips(ALL, CloudPlace.Drive)).toEqual([
      { id: 'all', count: 3 },
      { id: 'gba', count: 2 },
      { id: 'nds', count: 1 },
    ])
    expect(placeChips([], CloudPlace.Device)).toEqual([{ id: 'all', count: 0 }])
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

describe('placeCounts', () => {
  it('counts the games only on Drive, only here and on both', () => {
    // `conflict` has its file in both places (its saves have two versions).
    expect(placeCounts(ALL)).toEqual({ toDownload: 1, toUpload: 1, everywhere: 2 })
  })

  it('is zero everywhere with no games, and ignores a game in neither place', () => {
    const none = { toDownload: 0, toUpload: 0, everywhere: 0 }
    expect(placeCounts([])).toEqual(none)
    expect(placeCounts([game({ here: false, onDrive: false })])).toEqual(none)
  })

  it('agrees with the rows each view shows, whatever the games', () => {
    const counts = placeCounts(ALL)
    const device = placeRows(ALL, CloudPlace.Device, ALL_CONSOLES)
    const drive = placeRows(ALL, CloudPlace.Drive, ALL_CONSOLES)
    expect(device.length).toBe(counts.toUpload + counts.everywhere)
    expect(drive.length).toBe(counts.toDownload + counts.everywhere)
  })

  it('follows the library as it is now (a game added is to upload)', () => {
    const added = {
      id: id('c1'),
      console: 'gba',
      title: 'Added',
      size: 1,
      available: true,
    } as LibraryGame
    expect(placeCounts(withLibrary([onlyDrive], [added]))).toEqual({
      toDownload: 1,
      toUpload: 1,
      everywhere: 0,
    })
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
