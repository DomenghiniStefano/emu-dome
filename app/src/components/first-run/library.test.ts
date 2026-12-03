import { describe, expect, it } from 'vitest'
import { readyCovers, showsSearch } from './library'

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
