import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { dispatchNav, useNavSection } from '@/nav'
import {
  nextMillisecond,
  place,
  scope,
  track,
  useNavHarness,
} from '@/design-system/components/navHarness'
import { Button } from '@/design-system/components/button'
import Banner from './Banner.vue'
import BannerStack from './BannerStack.vue'
import { bannerRegion, stackBanners } from './banner'
import { BannerLayout, BannerTone } from './variants'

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
    expect(x?.getAttribute('aria-label')).toBe('Close the notice')
    expect(x?.dataset.slot).toBe('ed-banner__close')
  })

  it('Ridisegno 2 · 02: a status card has no ×, even asked for', async () => {
    const root = await scope(() => [
      h(Banner, { title: 'Tutto è sincronizzato', layout: BannerLayout.Status, closable: true }),
    ])
    expect(root.querySelector('[data-slot="ed-banner__close"]')).toBeNull()
  })

  it('Ridisegno 2 · 02: inline, the actions follow the title and the text goes under them', async () => {
    const root = await scope(() => [
      h(
        Banner,
        { title: 'Copia in pausa', layout: BannerLayout.Inline, closable: true },
        {
          default: () => 'Si riprende alla connessione.',
          actions: () => h(Button, { onClick: () => {} }, () => 'Riprendi'),
        },
      ),
    ])
    const part = (slot: string) => root.querySelector(`[data-slot="${slot}"]`)!.className
    expect(part('ed-banner__actions')).toContain('order-2')
    expect(part('ed-banner__text')).toContain('order-3')
    expect(part('ed-banner__title')).toContain('flex-auto')
  })

  it('Ridisegno 2 · 02: its foot is its own line (`ed-banner__foot`)', async () => {
    const root = await scope(() => [
      h(Banner, { title: 'Google Drive' }, { foot: () => 'Account Google collegato' }),
    ])
    expect(root.querySelector('[data-slot="ed-banner__foot"]')?.textContent).toBe(
      'Account Google collegato',
    )
  })

  it('gives its Medium buttons the overlay veil; a status card keeps them tonal (a10-003)', async () => {
    const root = await scope(() => [
      h(Banner, { title: 't' }),
      h(Banner, { title: 's', layout: BannerLayout.Status }),
    ])
    const [notice, status] = root.querySelectorAll('[data-slot="ed-banner"]')
    expect(notice?.getAttribute('data-surface')).toBe('overlay')
    expect(status?.hasAttribute('data-surface')).toBe(false)
  })

  it('without a title, only its text: no empty heading', async () => {
    const root = await scope(() => [h(Banner, { tone: W }, () => 'L is already used by L.')])
    const body = root.querySelector('[data-slot="ed-banner__body"]')!
    expect([...body.children].map(c => c.getAttribute('data-slot'))).toEqual(['ed-banner__text'])
  })
})

describe('Banner, read by a screen reader', () => {
  const live = () => document.querySelector('[data-slot="ed-banners__live"]')
  it('shown with v-if, it is said in the live region that was already there; its change too; gone, its line goes', async () => {
    // Made when the design system loads (the harness empties the page after each test).
    bannerRegion()
    const shown = ref(false)
    const title = ref('Cartella non raggiungibile')
    await scope(() => [
      shown.value
        ? h(Banner, { title: title.value, tone: W }, () => 'Collega il disco.')
        : h('span'),
    ])
    const region = live()
    expect(region?.getAttribute('role')).toBe('status')
    expect(region?.textContent).toBe('')
    shown.value = true
    await nextTick()
    expect(live()).toBe(region)
    expect(region?.textContent).toBe('Cartella non raggiungibile Collega il disco.')
    expect(document.querySelector('[data-slot="ed-banner"]')?.getAttribute('role')).toBeNull()
    title.value = 'Disco scollegato'
    await nextTick()
    await nextTick()
    expect(region?.textContent).toBe('Disco scollegato Collega il disco.')
    shown.value = false
    await nextTick()
    expect(region?.textContent).toBe('')
  })

  it('a status card and a Banner hidden from screen readers are not said', async () => {
    bannerRegion()
    await scope(() => [
      h(Banner, { title: 'Tutto è sincronizzato', layout: BannerLayout.Status }),
      h(Banner, { title: 'Sostituisce', 'aria-hidden': 'true' }),
      h(Banner, { title: 'Detto', tone: W }),
    ])
    expect(live()?.textContent).toBe('Detto')
  })

  it('a Banner given no role (BindingRow’s, read by its focused button) is not said', async () => {
    bannerRegion()
    await scope(() => [
      h(Banner, { tone: W, role: 'none' }, () => 'Il tasto è già usato da Salva.'),
      h(Banner, { tone: W, role: 'presentation' }, () => 'Anche questo.'),
      h(Banner, { title: 'Detto', tone: W }),
    ])
    expect(live()?.textContent).toBe('Detto')
  })

  it('the region reads each new line alone, never all the banners again', () => {
    const region = bannerRegion()
    expect(region.getAttribute('aria-atomic')).toBe('false')
    expect(region.getAttribute('aria-relevant')).toBe('additions')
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
  // stack (placed at y 100) a button above at y 0 and one below at y 300 (unless `below` is false).
  async function stackOf(withAction: number[], { below = true } = {}) {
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
      ...(below ? [h('button', { id: 'below' }, 'below')] : []),
    ])
    place(root.querySelector('#above')!, 0, 0)
    place(root.querySelector('[data-slot="ed-banners"]')!, 0, 100)
    if (below) place(root.querySelector('#below')!, 0, 300)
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

  it('with no control in the stack nor below it, to the control a step up', async () => {
    await stackOf([], { below: false })
    expect(document.activeElement?.id).toBe('above')
  })

  // Two sibling sections with no screen scope around them; the stack in the older one. Once
  // «N altri avvisi» is gone no section holds the focus and the newest would answer.
  it('with no control in the stack, the step down stays in the stack’s own section', async () => {
    const items = [
      { key: 1, tone: W, at: 1 },
      { key: 2, tone: W, at: 2 },
      { key: 3, tone: N, at: 3 },
    ]
    const section = (render: () => ReturnType<typeof h>[]) =>
      track(
        mount(
          defineComponent({
            setup() {
              const root = ref<HTMLElement | null>(null)
              useNavSection(root, {})
              return () => h('div', { ref: root }, render())
            },
          }),
          { attachTo: document.body },
        ),
      ).element as HTMLElement
    const first = section(() => [
      h(
        BannerStack,
        { items },
        {
          default: ({ item }: { item: (typeof items)[number] }) =>
            h(Banner, { title: `b${item.key}` }),
        },
      ),
      h('button', { id: 'below' }, 'below'),
    ])
    const other = section(() => [h('button', { id: 'other' }, 'other')])
    await nextTick()
    nextMillisecond()
    place(first.querySelector('[data-slot="ed-banners"]')!, 0, 100)
    place(first.querySelector('#below')!, 0, 300)
    place(other.querySelector('#other')!, 0, 200)
    first.querySelector<HTMLElement>('[data-slot="ed-banners"] button')?.focus()
    dispatchNav('confirm')
    await nextTick()
    await nextTick()
    expect(document.activeElement?.id).toBe('below')
  })
})
