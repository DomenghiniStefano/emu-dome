import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { dispatchNav } from '@/nav'
import { key, place, scope, track, useNavHarness } from '@/design-system/components/navHarness'
import SideNav from './SideNav.vue'
import { nearestScrollTop } from './sideNav'
import type { SideNavGroup } from './variants'

useNavHarness()

const groups: SideNavGroup[] = [
  { id: 'top', items: [{ id: 'featured', label: 'Featured' }] },
  {
    id: 'game',
    label: 'Game',
    items: [
      { id: 'video', label: 'Video', count: 1 },
      { id: 'audio', label: 'Audio' },
    ],
  },
  { id: 'app', label: 'App', items: [{ id: 'cloud', label: 'Cloud', sub: 'Coming soon' }] },
]

describe('SideNav with the controller and the keyboard', () => {
  it('moves down the column across the groups and picks the focused item on A / Enter', async () => {
    const picked: string[] = []
    const root = await scope(() => [
      h(SideNav, {
        groups,
        current: 'video',
        label: 'Categories',
        onPick: (id: string) => picked.push(id),
      }),
    ])
    const items = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-sidenav__item"]')]
    items.forEach((el, i) => place(el, 0, i * 50))
    items[0]!.focus()
    dispatchNav('down')
    dispatchNav('down')
    expect(document.activeElement).toBe(items[2])
    key('ArrowDown')
    expect(document.activeElement).toBe(items[3])
    expect(picked).toEqual([])
    dispatchNav('confirm')
    key('ArrowUp')
    key('Enter')
    expect(picked).toEqual(['cloud', 'audio'])
  })
})

describe('SideNav', () => {
  it('groups under their titles, the untitled items first, the current one marked', async () => {
    const root = await scope(() => [h(SideNav, { groups, current: 'video', label: 'Categories' })])
    expect(root.querySelector('nav')?.getAttribute('aria-label')).toBe('Categories')
    expect([...root.querySelectorAll('h2')].map(e => e.textContent?.trim())).toEqual([
      'Game',
      'App',
    ])
    const current = [...root.querySelectorAll('[aria-current]')]
    expect(current.map(e => e.getAttribute('aria-current'))).toEqual(['true'])
    // The changed settings under the name: the short words on screen, the whole ones for a screen
    // reader («1 impostazione modificata»).
    const count = current[0]?.querySelector('[data-slot="ed-modcount"]')
    expect(count?.querySelector('[aria-hidden="true"]')?.textContent).toBe('1 changed')
    expect(count?.querySelector('.sr-only')?.textContent).toBe('1 setting changed')
    // No count, no line.
    expect(root.querySelectorAll('[data-slot="ed-modcount"]')).toHaveLength(1)
  })

  it('scrolls only its own list to the current item, never the page', async () => {
    const intoView = vi.spyOn(HTMLElement.prototype, 'scrollIntoView')
    const outer = document.createElement('div')
    document.body.append(outer)
    const w = track(
      mount(SideNav, {
        props: { groups, current: 'featured', label: 'Categories' },
        attachTo: outer,
      }),
    )
    await nextTick()
    const list = (w.element as HTMLElement).querySelector<HTMLElement>(
      '[data-slot="ed-sidenav__scroll"]',
    )!
    Object.defineProperty(list, 'clientHeight', { value: 100 })
    list.getBoundingClientRect = () => ({ top: 0 }) as DOMRect
    const cloud = [
      ...(w.element as HTMLElement).querySelectorAll<HTMLElement>('[data-slot="ed-sidenav__item"]'),
    ].at(-1)!
    cloud.getBoundingClientRect = () => ({ top: 300 - list.scrollTop }) as DOMRect
    Object.defineProperty(cloud, 'offsetHeight', { value: 30 })
    await w.setProps({ current: 'cloud' })
    await nextTick()
    // Down to the item and 32 more, clear of the fade at the bottom (300 + 30 + 32 - 100).
    expect(list.scrollTop).toBe(262)
    expect(outer.scrollTop).toBe(0)
    expect(intoView).not.toHaveBeenCalled()
    intoView.mockRestore()
  })
})

describe('nearestScrollTop', () => {
  it('leaves the scroll alone when the item is fully visible', () => {
    expect(nearestScrollTop(70, 30, 0, 100)).toBe(0)
  })
  it('scrolls up to the item when it is above', () => {
    expect(nearestScrollTop(40, 30, 100, 100)).toBe(40)
  })
  it('scrolls down just enough when it is below or cut at the bottom', () => {
    expect(nearestScrollTop(300, 30, 0, 100)).toBe(230)
    expect(nearestScrollTop(90, 30, 0, 100)).toBe(20)
  })
})
