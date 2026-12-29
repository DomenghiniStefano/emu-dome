// The TV keys' bar: what each place says its buttons do.
import { describe, expect, it } from 'vitest'
import { tvHints } from './tvHints'

const said = (...args: Parameters<typeof tvHints>) =>
  tvHints(...args).map(h => `${h.actions.join('+')} ${h.label}`)
const keys = { inNav: false, change: true, reset: true, levels: true }

describe('tvHints', () => {
  it('on a cheat’s switch in a game’s details: toggle, its actions, back (a03-107)', () => {
    expect(said('library', true, 'cover', keys, false, true)).toEqual([
      'confirm tv.hint.toggle',
      'more tv.hint.more',
      'back tv.hint.back',
    ])
  })

  it('in the settings’ categories: choose, back to the Library, search (a11-003)', () => {
    expect(said('settings', false, 'cover', { ...keys, inNav: true })).toEqual([
      'confirm tv.hint.choose',
      'back tv.hint.library',
      'search tv.hint.search',
    ])
  })
})
