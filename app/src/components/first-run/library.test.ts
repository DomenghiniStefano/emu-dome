// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { readyCovers, stepTiles } from './library'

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
  it('takes up to five visible games by title', () => {
    const games = ['Golf', 'Delta', 'Alpha', 'Charlie', 'Bravo', 'Echo', 'Foxtrot'].map(title => ({
      title,
      hidden: title === 'Alpha',
    }))
    expect(readyCovers(games).map(g => g.title)).toEqual([
      'Bravo',
      'Charlie',
      'Delta',
      'Echo',
      'Foxtrot',
    ])
    expect(readyCovers(games, 2).map(g => g.title)).toEqual(['Bravo', 'Charlie'])
  })
})
