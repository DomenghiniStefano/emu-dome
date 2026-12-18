import { describe, expect, it } from 'vitest'
import { cycle } from '@/lib/cycle'
import { DETAILS_TABS, isDetailsTab, keptScroll, type DetailsTab } from './tabs'

describe('DETAILS_TABS', () => {
  it('lists the tabs in their order on screen, «Impostazioni» always there (r03 L06)', () => {
    expect(DETAILS_TABS).toEqual(['saves', 'settings', 'cheats', 'files'])
  })
})

describe('the tabs with L1 / R1', () => {
  it('visits every tab once in a full turn', () => {
    const turn = DETAILS_TABS.reduce<{ tab: DetailsTab; seen: DetailsTab[] }>(
      acc => ({ tab: cycle(DETAILS_TABS, acc.tab, 1), seen: [...acc.seen, acc.tab] }),
      { tab: 'saves', seen: [] },
    )
    expect(turn.seen).toEqual(['saves', 'settings', 'cheats', 'files'])
    expect(turn.tab).toBe('saves')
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
    expect(isDetailsTab('files')).toBe(true)
    expect(isDetailsTab('info')).toBe(false)
    expect(isDetailsTab('controls')).toBe(false)
    expect(isDetailsTab(2)).toBe(false)
  })
})
