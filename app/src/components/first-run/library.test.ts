import { describe, expect, it } from 'vitest'
import { focusAfterRemoval, gamesIn, readyCovers, showsSearch, stepTiles } from './library'

describe('focusAfterRemoval', () => {
  it('gives the next row, else the previous one, else none', () => {
    // Three rows, the middle one removed: the third, now second, takes the focus.
    expect(focusAfterRemoval(1, 2)).toBe(1)
    // The last of three removed: the one before it.
    expect(focusAfterRemoval(2, 2)).toBe(1)
    // The only one removed: the add button.
    expect(focusAfterRemoval(0, 0)).toBe(-1)
  })
})

describe('gamesIn', () => {
  it('counts the games of one folder only', () => {
    const games = [{ folder: 'C:/A' }, { folder: 'C:/B' }, { folder: 'C:/A' }, { folder: null }]
    expect(gamesIn(games, 'C:/A')).toBe(2)
    expect(gamesIn(games, 'C:/C')).toBe(0)
  })
})

describe('stepTiles', () => {
  it('has Game Boy and Color first, together, then GBA, DS and 3DS, zeros included', () => {
    const games = [{ console: 'gba' }, { console: 'gb' }, { console: 'gbc' }, { console: 'nds' }]
    expect(stepTiles(games as never).map(t => [t.label, t.count])).toEqual([
      ['firstRun.games.gbAndColor', 2],
      ['consoleShort.gba', 1],
      ['consoleShort.nds', 1],
      ['consoleShort.3ds', 0],
    ])
  })
})

describe('readyCovers', () => {
  it('takes three visible games by title', () => {
    const games = [
      { title: 'Delta', hidden: false },
      { title: 'Alpha', hidden: true },
      { title: 'Charlie', hidden: false },
      { title: 'Bravo', hidden: false },
      { title: 'Echo', hidden: false },
    ]
    expect(readyCovers(games).map(g => g.title)).toEqual(['Bravo', 'Charlie', 'Delta'])
  })
})

describe('showsSearch', () => {
  const none = { scanning: false, folders: [], games: [] }

  it('shows the search as soon as it runs, before the first folder is listed', () => {
    expect(showsSearch({ ...none, scanning: true })).toBe(true)
  })

  it('stays once there are folders or games, and hides before anything was added', () => {
    expect(showsSearch({ ...none, folders: [{}] })).toBe(true)
    expect(showsSearch({ ...none, games: [{}] })).toBe(true)
    expect(showsSearch(none)).toBe(false)
  })
})
