import { describe, expect, it } from 'vitest'
import { cycle } from '@/lib/cycle'
import {
  DETAILS_TABS,
  isDetailsTab,
  keptScroll,
  shownTabs,
  tabShown,
  type DetailsTab,
} from './tabs'

describe('shownTabs', () => {
  it('has «Impostazioni» only when the game has settings of its own', () => {
    expect(shownTabs(0)).toEqual(['saves', 'cheats', 'info'])
    expect(shownTabs(3)).toEqual(['saves', 'settings', 'cheats', 'info'])
  })

  it('keeps the order of DETAILS_TABS', () => {
    expect(DETAILS_TABS).toEqual(['saves', 'settings', 'cheats', 'info'])
  })
})

describe('the tabs with L1 / R1', () => {
  it('visits every shown tab once in a full turn, never a hidden one', () => {
    const shown = shownTabs(0)
    const turn = shown.reduce<{ tab: DetailsTab; seen: DetailsTab[] }>(
      acc => ({ tab: cycle(shown, acc.tab, 1), seen: [...acc.seen, acc.tab] }),
      { tab: 'saves', seen: [] },
    )
    expect(turn.seen).toEqual(['saves', 'cheats', 'info'])
    expect(turn.tab).toBe('saves')
  })
})

describe('tabShown', () => {
  it('keeps the tab while it is shown', () => {
    expect(tabShown('info', shownTabs(0))).toBe('info')
    expect(tabShown('settings', shownTabs(2))).toBe('settings')
  })

  it('goes to «Salvataggi» when the tab is gone (the last setting of the game reset)', () => {
    expect(tabShown('settings', shownTabs(0))).toBe('saves')
  })
})

describe('keptScroll', () => {
  // The tab row sticks at the top once the page scrolled past `stickyTop`.
  it('leaves the page where it is while the tab row is not stuck yet', () => {
    expect(keptScroll(0, 320)).toBe(0)
    expect(keptScroll(200, 320)).toBe(200)
  })

  it('keeps the tab row where it stuck, the new tab seen from its top', () => {
    expect(keptScroll(320, 320)).toBe(320)
    expect(keptScroll(1500, 320)).toBe(320)
  })
})

describe('isDetailsTab', () => {
  it('accepts the tabs and nothing else', () => {
    expect(isDetailsTab('info')).toBe(true)
    expect(isDetailsTab('files')).toBe(false)
    expect(isDetailsTab('controls')).toBe(false)
    expect(isDetailsTab(2)).toBe(false)
  })
})
