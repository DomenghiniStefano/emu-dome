import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { focusInitial } from '@/nav'
import { focusTabAfterStep, isFlush, isTvLaidOut } from './shellLayout'
import { tvAskHints, tvHints } from './tvHints'
import { hazeStyle } from './useCoverHaze'

describe('isFlush', () => {
  it('is flush for the Library, Settings, Controls, Saves and Cloud: each page scrolls itself', () => {
    expect(isFlush('library', false)).toBe(true)
    expect(isFlush('settings', false)).toBe(true)
    expect(isFlush('controls', false)).toBe(true)
    expect(isFlush('saves', false)).toBe(true)
    expect(isFlush('cloud', false)).toBe(true)
  })

  it('is flush while a game’s details are shown', () => {
    expect(isFlush('library', true)).toBe(true)
  })
})

describe('focusTabAfterStep', () => {
  it('at an end (no section change) the focus stays where it was, on the page or the tabs', () => {
    expect(focusTabAfterStep({ changed: false, fromTabs: false, focusInPage: true })).toBe(false)
    expect(focusTabAfterStep({ changed: false, fromTabs: true, focusInPage: false })).toBe(false)
  })
  it('from the tabs it follows to the new tab', () => {
    expect(focusTabAfterStep({ changed: true, fromTabs: true, focusInPage: true })).toBe(true)
  })
  it('from the page: the tab, unless the new section already took the focus', () => {
    expect(focusTabAfterStep({ changed: true, fromTabs: false, focusInPage: false })).toBe(true)
    expect(focusTabAfterStep({ changed: true, fromTabs: false, focusInPage: true })).toBe(false)
  })
  it('the tab it focuses does not keep a section whose content mounts a tick later from its first element', async () => {
    document.body.innerHTML =
      '<nav><button aria-current="page">Cloud</button></nav><main id="page"></main>'
    document.querySelector<HTMLElement>('nav button')?.focus()
    await nextTick()
    // The section's content arrives and asks for its own first element, unless the user moved.
    const page = document.getElementById('page') as HTMLElement
    page.innerHTML =
      '<button>Come funziona</button><button data-nav-initial>Accedi con Google</button>'
    focusInitial(page, { unlessMoved: true })
    expect(document.activeElement?.textContent).toBe('Accedi con Google')
    document.body.innerHTML = ''
  })
})

describe('isTvLaidOut', () => {
  it('has a TV layout for every section, the controls and a game’s details', () => {
    expect(isTvLaidOut('library', false)).toBe(true)
    // Ridisegno 16: the details from any section.
    expect(isTvLaidOut('library', true)).toBe(true)
    expect(isTvLaidOut('cloud', true)).toBe(true)
    expect(isTvLaidOut('settings', false)).toBe(true)
    expect(isTvLaidOut('saves', false)).toBe(true)
    expect(isTvLaidOut('controls', false)).toBe(true)
    // UX decision 58: Cloud at the TV frame's sizes (r10-y02 -t), no longer the desk's scaled up.
    expect(isTvLaidOut('cloud', false)).toBe(true)
  })
})

describe('tvHints', () => {
  it('names play, details and search in the library, its root: no B, L / R on the tabs', () => {
    expect(tvHints('library').map(h => h.actions.join(' '))).toEqual(['confirm', 'more', 'search'])
  })

  it('follows the library’s focus: «A Resume · Y Search» on the head (r02 L01 `-t`)', () => {
    const at = (where: Parameters<typeof tvHints>[2]) =>
      tvHints('library', false, where).map(h => [h.actions.join(' '), h.label])
    expect(at('resume')).toEqual([
      ['confirm', 'library.hero.resume'],
      ['search', 'tv.hint.search'],
    ])
    expect(at('play')[0]).toEqual(['confirm', 'library.hero.play'])
    expect(at('details')[0]).toEqual(['confirm', 'tv.hint.details'])
    expect(tvHints('library', true, 'resume').map(h => h.label)).toEqual([
      'tv.hint.choose',
      'tv.hint.search',
      'tv.hint.back',
    ])
  })

  it('names only the Settings keys that work on the page shown', () => {
    const on = (change: boolean, reset: boolean, levels: boolean) =>
      tvHints('settings', false, 'cover', { inNav: false, change, reset, levels }).map(h => h.label)
    // The categories' column (r11 «Impostazioni» -t): «A Scegli · Y Cerca».
    expect(
      tvHints('settings', false, 'cover', {
        inNav: true,
        change: true,
        reset: true,
        levels: true,
      }).map(h => h.label),
    ).toEqual(['tv.hint.choose', 'tv.hint.search'])
    // A page with levels: every key, in the frames' order (B, ◀ ▶, L2 R2 after A and X).
    expect(on(true, true, true)).toEqual([
      'tv.hint.choose',
      'settingsUi.reset',
      'tv.hint.back',
      'tv.hint.change',
      'tv.hint.levels',
    ])
    // «In primo piano»: its rows change in place, nothing to reset, no level.
    expect(on(true, false, false)).toEqual(['tv.hint.choose', 'tv.hint.back', 'tv.hint.change'])
    // On the scope bar's console (r11 livelli -t): «A Cambia console · B Indietro · L2 R2 Livello».
    expect(
      tvHints('settings', false, 'cover', {
        inNav: false,
        atConsole: true,
        change: true,
        reset: true,
        levels: true,
      }).map(h => h.label),
    ).toEqual(['tv.hint.console', 'tv.hint.back', 'tv.hint.levels'])
    // «Spazio»: none of the rows' keys.
    expect(on(false, false, false)).toEqual(['tv.hint.choose', 'tv.hint.back'])
  })

  it('names choose and back elsewhere', () => {
    const elsewhere = ['tv.hint.choose', 'tv.hint.back']
    expect(tvHints('saves').map(h => h.label)).toEqual(elsewhere)
    expect(tvHints('controls').map(h => h.label)).toEqual(elsewhere)
  })

  it('adds Y search in a game’s details, before B (r03 L04 `-t`)', () => {
    expect(tvHints('library', true).map(h => [h.actions.join(' '), h.label])).toEqual([
      ['confirm', 'tv.hint.choose'],
      ['search', 'tv.hint.search'],
      ['back', 'tv.hint.back'],
    ])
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
      ['more', 'settingsUi.reset'],
      ['back', 'tv.hint.back'],
      ['left right', 'tv.hint.change'],
      ['prevLevel nextLevel', 'tv.hint.levels'],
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
