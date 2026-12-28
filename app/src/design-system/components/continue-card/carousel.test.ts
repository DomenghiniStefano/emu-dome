import { describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { scope, useNavHarness } from '@/design-system/components/navHarness'
import { carouselEnds } from './carousel'
import ContinueCard from './ContinueCard.vue'
import ContinueCards from './ContinueCards.vue'
import ContinueNav from './ContinueNav.vue'

useNavHarness()

const game = { title: 'Pocket Quest', color: '#3d4a6d', meta: 'GBA · 14 h · today' }

// A row 900 wide holding 2000 of cards, at `left`; each card 440 with 16 between.
function size(row: HTMLElement, left: number) {
  Object.defineProperties(row, {
    clientWidth: { configurable: true, value: 900 },
    scrollWidth: { configurable: true, value: 2000 },
    scrollLeft: { configurable: true, writable: true, value: left },
  })
  row.style.columnGap = '16px'
  for (const card of row.children)
    vi.spyOn(card, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 440, 200))
}

async function carousel() {
  const root = await scope(() => [
    h(ContinueNav, { controls: 'kit-row' }),
    h(ContinueCards, { id: 'kit-row' }, () =>
      [0, 1, 2, 3].map(i => h(ContinueCard, { ...game, title: `Game ${i}`, lead: i === 0 })),
    ),
  ])
  const row = root.querySelector<HTMLElement>('#kit-row')!
  const [back, forward] = [
    ...root.querySelectorAll<HTMLButtonElement>('[data-slot=ed-carousel-nav] button'),
  ]
  return { row, back: back!, forward: forward! }
}

describe('ContinueNav', () => {
  it('ends: the start at 0, the end when the last px is in view', () => {
    expect(carouselEnds(0, 900, 2000)).toEqual({ start: true, end: false })
    expect(carouselEnds(1100, 900, 2000)).toEqual({ start: false, end: true })
    expect(carouselEnds(400, 900, 2000)).toEqual({ start: false, end: false })
    expect(carouselEnds(0, 900, 900)).toEqual({ start: true, end: true })
  })

  it('the arrows name the row they move', async () => {
    const { row, back, forward } = await carousel()
    expect(back.getAttribute('aria-label')).toBe('Scroll back')
    expect(forward.getAttribute('aria-label')).toBe('Scroll forward')
    expect(back.getAttribute('aria-controls')).toBe('kit-row')
    expect(forward.getAttribute('aria-controls')).toBe('kit-row')
    expect(row.getAttribute('data-slot')).toBe('ed-continues')
  })

  it('at the start ‹ is unavailable; › scrolls one card and its gap; at the end › is unavailable', async () => {
    const { row, back, forward } = await carousel()
    size(row, 0)
    row.dispatchEvent(new Event('scroll'))
    await nextTick()
    expect(back.getAttribute('aria-disabled')).toBe('true')
    expect(forward.getAttribute('aria-disabled')).toBeNull()
    const by = vi.fn()
    row.scrollBy = by as typeof row.scrollBy
    forward.click()
    expect(by).toHaveBeenCalledWith({ left: 456 })
    // An unavailable arrow does nothing.
    back.click()
    expect(by).toHaveBeenCalledTimes(1)
    row.scrollLeft = 1100
    row.dispatchEvent(new Event('scroll'))
    await nextTick()
    expect(back.getAttribute('aria-disabled')).toBeNull()
    expect(forward.getAttribute('aria-disabled')).toBe('true')
    back.click()
    expect(by).toHaveBeenLastCalledWith({ left: -456 })
  })
})
