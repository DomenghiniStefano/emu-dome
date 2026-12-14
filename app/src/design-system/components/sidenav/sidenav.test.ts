import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { dispatchNav } from '@/nav'
import { key, place, scope, track, useNavHarness } from '@/design-system/components/navHarness'
import SideNav from './SideNav.vue'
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
    const items = [...root.querySelectorAll<HTMLElement>('[data-slot="sidenav__item"]')]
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
    expect(current[0]?.textContent).toBe('Video1')
    expect(root.querySelector('[data-slot="badge"]')?.textContent).toBe('1')
  })

  it('scrolls the current item into view when it changes', async () => {
    const seen: string[] = []
    const spy = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function (
      this: HTMLElement,
    ) {
      seen.push(this.textContent ?? '')
    })
    const w = track(
      mount(SideNav, {
        props: { groups, current: 'video', label: 'Categories' },
        attachTo: document.body,
      }),
    )
    await nextTick()
    await w.setProps({ current: 'cloud' })
    await nextTick()
    expect(seen).toEqual(['Video1', 'CloudComing soon'])
    spy.mockRestore()
  })
})
