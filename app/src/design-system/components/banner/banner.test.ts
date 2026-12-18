import { describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import { Button } from '@/design-system/components/button'
import Banner from './Banner.vue'
import BannerStack from './BannerStack.vue'
import { stackBanners } from './banner'
import { BannerTone } from './variants'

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
        { title: 'Cartella non raggiungibile', tone: W, closable: true, onClose: close },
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
    expect(x?.getAttribute('aria-label')).toBe('Close')
  })

  it('gives its Medium buttons the overlay veil', async () => {
    const root = await scope(() => [h(Banner, { title: 't' })])
    expect(root.querySelector('[data-slot="ed-banner"]')?.getAttribute('data-surface')).toBe(
      'overlay',
    )
  })

  it('without a title, only its text: no empty heading', async () => {
    const root = await scope(() => [h(Banner, { tone: W }, () => 'L is already used by L.')])
    const body = root.querySelector('[data-slot="ed-banner__body"]')!
    expect([...body.children].map(c => c.getAttribute('data-slot'))).toEqual(['ed-banner__text'])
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
        { items },
        {
          default: ({ item }: { item: (typeof items)[number] }) =>
            h(Banner, { title: `b${item.key}` }),
        },
      ),
    ])
    const titles = () =>
      [...root.querySelectorAll('[data-slot="ed-banner__title"]')].map(t => t.textContent)
    expect(titles()).toEqual(['b2', 'b1'])
    expect(document.activeElement?.textContent).toBe('1 more notices')
    dispatchNav('confirm')
    await nextTick()
    expect(titles()).toEqual(['b2', 'b1', 'b3'])
    expect(root.querySelector('button')).toBeNull()
  })

  // Three warnings and a notice; `withAction` lists the banners that carry a button. Around the
  // stack (placed at y 100) a button above at y 0 and one below at y 300.
  async function stackOf(withAction: number[]) {
    const items = [
      { key: 1, tone: W, at: 1 },
      { key: 2, tone: W, at: 2 },
      { key: 3, tone: W, at: 0 },
      { key: 4, tone: N, at: 3 },
    ]
    const root = await scope(() => [
      h('button', { id: 'above' }, 'above'),
      h(
        BannerStack,
        { items },
        {
          default: ({ item }: { item: (typeof items)[number] }) =>
            h(
              Banner,
              { title: `b${item.key}` },
              withAction.includes(item.key)
                ? { actions: () => h(Button, { 'data-of': item.key }, () => `a${item.key}`) }
                : {},
            ),
        },
      ),
      h('button', { id: 'below' }, 'below'),
    ])
    place(root.querySelector('#above')!, 0, 0)
    place(root.querySelector('[data-slot="ed-banners"]')!, 0, 100)
    place(root.querySelector('#below')!, 0, 300)
    const more = [...root.querySelectorAll<HTMLElement>('button')].find(b =>
      b.textContent?.includes('more notices'),
    )
    more?.focus()
    dispatchNav('confirm')
    await nextTick()
    await nextTick()
    return root
  }

  it('after «N altri avvisi» the focus goes to the first banner it showed', async () => {
    await stackOf([1, 2, 3, 4])
    expect(document.activeElement?.getAttribute('data-of')).toBe('3')
  })

  it('with nothing to focus in the banners it showed, to the stack’s first control', async () => {
    await stackOf([1, 2])
    expect(document.activeElement?.getAttribute('data-of')).toBe('2')
  })

  it('with no control in the stack, to the control a step down from it', async () => {
    await stackOf([])
    expect(document.activeElement?.id).toBe('below')
  })
})
