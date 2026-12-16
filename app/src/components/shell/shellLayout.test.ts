import { describe, expect, it } from 'vitest'
import { isFlush, isTvLaidOut } from './shellLayout'
import { tvAskHints, tvHints } from './tvHints'
import { hazeStyle } from './useCoverHaze'

describe('isFlush', () => {
  it('is flush for Settings, Controls, Saves and Cloud, padded for Library', () => {
    expect(isFlush('settings', false)).toBe(true)
    expect(isFlush('controls', false)).toBe(true)
    expect(isFlush('saves', false)).toBe(true)
    expect(isFlush('cloud', false)).toBe(true)
    expect(isFlush('library', false)).toBe(false)
  })

  it('is flush while a game’s details are shown', () => {
    expect(isFlush('library', true)).toBe(true)
  })

  it('is flush for the TV library, whose shelves reach the edge', () => {
    expect(isFlush('library', false, true)).toBe(true)
  })
})

describe('isTvLaidOut', () => {
  it('has a TV layout for the library and the settings, not for a game’s details or the others', () => {
    expect(isTvLaidOut('library', false)).toBe(true)
    expect(isTvLaidOut('library', true)).toBe(false)
    expect(isTvLaidOut('settings', false)).toBe(true)
    expect(isTvLaidOut('saves', false)).toBe(false)
    expect(isTvLaidOut('controls', false)).toBe(false)
  })
})

describe('tvHints', () => {
  it('names play, details and search in the library, its root: no B, L / R on the tabs', () => {
    expect(tvHints('library').map(h => h.actions.join(' '))).toEqual(['confirm', 'more', 'search'])
  })

  it('names choose and back elsewhere and in a game’s details', () => {
    const elsewhere = ['tv.hint.choose', 'tv.hint.back']
    expect(tvHints('saves').map(h => h.label)).toEqual(elsewhere)
    expect(tvHints('controls').map(h => h.label)).toEqual(elsewhere)
    expect(tvHints('library', true).map(h => h.label)).toEqual(elsewhere)
  })

  it('names A to choose and B as the TV question’s way to keep things as they are', () => {
    expect(tvAskHints('disconnect').map(h => [h.actions.join(' '), h.label])).toEqual([
      ['confirm', 'tv.hint.choose'],
      ['back', 'tv.ask.disconnect.other'],
    ])
  })

  it('names choose, ◀ ▶ change, reset, back and the levels in the settings', () => {
    expect(tvHints('settings').map(h => [h.actions.join(' '), h.label])).toEqual([
      ['confirm', 'tv.hint.choose'],
      ['left right', 'tv.hint.change'],
      ['more', 'settingsUi.reset'],
      ['back', 'tv.hint.back'],
      ['prev next', 'tv.hint.levels'],
    ])
  })
})

describe('hazeStyle', () => {
  it('sets the three cover colours', () => {
    expect(hazeStyle(['#111111', '#222222', '#333333'])).toEqual({
      '--cover-1': '#111111',
      '--cover-2': '#222222',
      '--cover-3': '#333333',
    })
  })

  it('sets nothing without colours: the fallback spots show', () => {
    expect(hazeStyle(null)).toEqual({})
  })
})
