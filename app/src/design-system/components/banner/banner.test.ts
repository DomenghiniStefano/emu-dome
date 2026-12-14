import { describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import { Button } from '@/design-system/components/button'
import Banner from './Banner.vue'
import BannerStack from './BannerStack.vue'
import { BannerTone, stackBanners } from './variants'

useNavHarness()

const N = BannerTone.Neutral
const W = BannerTone.Warning
const D = BannerTone.Danger

describe('stackBanners', () => {
  it('two at most, the most serious on top, then the newest', () => {
    const items = [
      { key: 'a', tone: N, at: 9 },
      { key: 'b', tone: W, at: 1 },
      { key: 'c', tone: W, at: 5 },
      { key: 'd', tone: D, at: 0 },
    ]
    const { shown, hidden } = stackBanners(items, false)
    expect(shown.map(i => i.key)).toEqual(['d', 'c'])
    expect(hidden).toBe(2)
    expect(stackBanners(items, true).shown.map(i => i.key)).toEqual(['d', 'c', 'b', 'a'])
    expect(stackBanners(items.slice(0, 2), false).hidden).toBe(0)
  })
})

describe('Banner', () => {
  it('its actions and its close are reached and pressed with the controller', async () => {
    const retry = vi.fn()
    const close = vi.fn()
    const root = await scope(() => [
      h(
        Banner,
        { title: 'Cartella non raggiungibile', tone: W, closeLabel: 'Chiudi', onClose: close },
        {
          default: () => 'Ricollega il disco.',
          actions: () => h(Button, { onClick: retry }, () => 'Riprova'),
        },
      ),
    ])
    const [action, x] = [...root.querySelectorAll<HTMLElement>('button')]
    place(action!, 0, 0)
    place(x!, 200, 0)
    expect(document.activeElement).toBe(action)
    dispatchNav('confirm')
    expect(retry).toHaveBeenCalledTimes(1)
    dispatchNav('right')
    expect(document.activeElement).toBe(x)
    dispatchNav('confirm')
    expect(close).toHaveBeenCalledTimes(1)
    expect(x?.getAttribute('aria-label')).toBe('Chiudi')
  })

  it('gives its Medium buttons the overlay veil', async () => {
    const root = await scope(() => [h(Banner, { title: 't' })])
    expect(root.querySelector('[data-slot="banner"]')?.getAttribute('data-surface')).toBe('overlay')
  })
})

describe('BannerStack', () => {
  it('shows two and «N altri avvisi», which shows them all', async () => {
    const items = [
      { key: 1, tone: W, at: 1 },
      { key: 2, tone: W, at: 2 },
      { key: 3, tone: N, at: 3 },
    ]
    const root = await scope(() => [
      h(
        BannerStack,
        { items, more: (n: number) => `${n} altri avvisi` },
        {
          default: ({ item }: { item: (typeof items)[number] }) =>
            h(Banner, { title: `b${item.key}` }),
        },
      ),
    ])
    const titles = () =>
      [...root.querySelectorAll('[data-slot="banner__title"]')].map(t => t.textContent)
    expect(titles()).toEqual(['b2', 'b1'])
    expect(document.activeElement?.textContent).toBe('1 altri avvisi')
    dispatchNav('confirm')
    await nextTick()
    expect(titles()).toEqual(['b2', 'b1', 'b3'])
    expect(root.querySelector('button')).toBeNull()
  })
})
