import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { focusInitial } from '@/nav'
import { focusTabAfterStep } from './shellLayout'
import { tvAskHints, tvHints } from './tvHints'
import { hazeStyle } from './useCoverHaze'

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
    // No game yet (r02 L02 `-t`): «A Scegli · B Libreria · Y Cerca» (a11-003).
    expect(at('empty')).toEqual([
      ['confirm', 'tv.hint.choose'],
      ['search', 'tv.hint.search'],
    ])
    // A game's details: no search (package DS.md §4, «in TV niente Y Cerca»).
    expect(tvHints('library', true, 'resume').map(h => h.label)).toEqual([
      'tv.hint.choose',
      'tv.hint.back',
    ])
  })

  it('says «Apri» and «Cerca» on All saves (a08-021)', () => {
    const keys = { inNav: false, change: false, reset: false, levels: false, allSaves: true }
    expect(tvHints('settings', false, 'cover', keys).map(h => h.label)).toEqual([
      'tv.hint.open',
      'tv.hint.search',
      'tv.hint.back',
    ])
  })

  it('names only the Settings keys that work on the page shown', () => {
    const on = (change: boolean, reset: boolean, levels: boolean) =>
      tvHints('settings', false, 'cover', { inNav: false, change, reset, levels }).map(h => h.label)
    // The categories' column (r11 «Impostazioni» -t): «A Scegli · B Libreria · Y Cerca» (a11-003).
    expect(
      tvHints('settings', false, 'cover', {
        inNav: true,
        change: true,
        reset: true,
        levels: true,
      }).map(h => h.label),
    ).toEqual(['tv.hint.choose', 'tv.hint.library', 'tv.hint.goPage', 'tv.hint.search'])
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

  it('names Start on a row that opens its page', () => {
    const hints = tvHints('settings', false, 'cover', {
      inNav: false,
      change: true,
      reset: false,
      levels: false,
      go: true,
    })
    expect(hints.map(h => [h.actions.join(' '), h.label])).toEqual([
      ['confirm', 'tv.hint.choose'],
      ['start', 'tv.hint.goPage'],
      ['back', 'tv.hint.back'],
      ['left right', 'tv.hint.change'],
    ])
  })

  it('names choose and back elsewhere', () => {
    const elsewhere = ['tv.hint.choose', 'tv.hint.back']
    expect(tvHints('notifications').map(h => h.label)).toEqual(elsewhere)
  })

  it('a game’s details: A and B, no Y search (package DS.md §4)', () => {
    expect(tvHints('library', true).map(h => [h.actions.join(' '), h.label])).toEqual([
      ['confirm', 'tv.hint.choose'],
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

  it("on a game's details adds that game's colour, the phone's bar's ground", () => {
    expect(hazeStyle(['#111111', '#222222', '#333333'], '#7a3b8c')).toMatchObject({
      '--cover-1': '#111111',
      '--game': '#7a3b8c',
    })
    expect(hazeStyle(null, '')).toEqual({})
  })
})

describe('tvHints on a button row of C02 (a09-016)', () => {
  it('A changes the button, X resets a changed one, B goes back, L2 R2 the level', () => {
    const at = (changed: boolean) =>
      tvHints('settings', false, 'cover', {
        inNav: false,
        change: false,
        reset: true,
        levels: true,
        atBind: { changed },
      }).map(h => h.label)
    expect(at(true)).toEqual(['tv.hint.bind', 'settingsUi.reset', 'tv.hint.back', 'tv.hint.levels'])
    expect(at(false)).toEqual(['tv.hint.bind', 'tv.hint.back', 'tv.hint.levels'])
  })
})

describe('tvHints on a slot row (a03-027)', () => {
  it('A opens it, Start its other actions, B goes back', () => {
    const hints = tvHints('library', true, 'cover', undefined, true)
    expect(hints.map(h => [h.actions.join(' '), h.label])).toEqual([
      ['confirm', 'tv.hint.open'],
      ['start', 'tv.hint.more'],
      ['back', 'tv.hint.back'],
    ])
    // A cheat's switch (a03-107): the same key.
    expect(tvHints('library', true, 'cover', undefined, false, true)[1]!.actions).toEqual(['start'])
  })
})
