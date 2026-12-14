import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { Cloud, Library, Save, Settings } from '@lucide/vue'
import { dispatchNav, useNavScope } from '@/nav'
import { key, place, scope, track, useNavHarness } from '@/design-system/components/navHarness'
import Navigation from './Navigation.vue'
import { sectionStep, type NavigationItem } from './variants'

useNavHarness()

const items: NavigationItem[] = [
  { id: 'library', label: 'Library', icon: Library },
  { id: 'saves', label: 'Saves', icon: Save },
  { id: 'cloud', label: 'Cloud', icon: Cloud },
  { id: 'settings', label: 'Settings', icon: Settings },
]

/** A screen of the app with the bar: its scope passes L / R to the bar; `dialog` opens a scope
 * of its own above it, as a Dialog, a Menu or a Popover does. */
function screen(current: string, dialog = false) {
  const picked: string[] = []
  const Dialog = defineComponent({
    setup() {
      const root = ref<HTMLElement | null>(null)
      useNavScope(root, { autofocus: true })
      return () => h('div', { ref: root }, [h('button', 'OK')])
    },
  })
  const Screen = defineComponent({
    setup() {
      const root = ref<HTMLElement | null>(null)
      const bar = ref<InstanceType<typeof Navigation> | null>(null)
      useNavScope(root, { autofocus: true, tab: dir => bar.value?.step(dir) })
      return () =>
        h('div', { ref: root }, [
          h(Navigation, {
            ref: bar,
            items,
            current,
            label: 'Sections',
            onPick: (id: string) => picked.push(id),
          }),
          dialog ? h(Dialog) : null,
        ])
    },
  })
  track(mount(Screen, { attachTo: document.body }))
  return picked
}

describe('Navigation with the controller and the keyboard', () => {
  it('moves among the sections without picking, and picks the focused one on A / Enter', async () => {
    const picked: string[] = []
    const root = await scope(() => [
      h(Navigation, {
        items,
        current: 'library',
        label: 'Sections',
        onPick: (id: string) => picked.push(id),
      }),
    ])
    const tabs = [...root.querySelectorAll<HTMLElement>('[data-slot="nav__item"]')]
    tabs.forEach((t, i) => place(t, 0, i * 70))
    tabs[0]!.focus()
    dispatchNav('down')
    expect(document.activeElement).toBe(tabs[1])
    key('ArrowDown')
    expect(document.activeElement).toBe(tabs[2])
    expect(picked).toEqual([])
    dispatchNav('confirm')
    expect(picked).toEqual(['cloud'])
    key('ArrowUp')
    key('Enter')
    expect(picked).toEqual(['cloud', 'saves'])
  })

  it('L / R change section from the screen, and stop at the ends', async () => {
    const picked = screen('saves')
    await nextTick()
    dispatchNav('next')
    dispatchNav('prev')
    expect(picked).toEqual(['cloud', 'library'])
  })

  it('R on the last section does nothing', async () => {
    const picked = screen('settings')
    await nextTick()
    dispatchNav('next')
    expect(picked).toEqual([])
  })

  it('L / R do nothing while a Dialog, Menu or Popover is open', async () => {
    const picked = screen('saves', true)
    await nextTick()
    dispatchNav('next')
    dispatchNav('prev')
    expect(picked).toEqual([])
  })
})

describe('Navigation', () => {
  it('a named nav; only the current section carries aria-current', async () => {
    const root = await scope(() => [h(Navigation, { items, current: 'cloud', label: 'Sections' })])
    expect(root.querySelector('nav')?.getAttribute('aria-label')).toBe('Sections')
    const current = [...root.querySelectorAll('[aria-current]')]
    expect(current.map(e => [e.textContent, e.getAttribute('aria-current')])).toEqual([
      ['Cloud', 'page'],
    ])
  })

  it('the shoulder keys only when named, hidden from a screen reader', async () => {
    const root = await scope(() => [
      h(Navigation, { items, current: null, label: 'Sections', keys: { prev: 'L1', next: 'R1' } }),
    ])
    const keys = [...root.querySelectorAll('kbd')]
    expect(keys.map(k => [k.textContent, k.getAttribute('aria-hidden')])).toEqual([
      ['L1', 'true'],
      ['R1', 'true'],
    ])
  })

  it('sectionStep: one step either way, never around, nothing without a current section', () => {
    const ids = items.map(i => i.id)
    expect(sectionStep(ids, 'library', 1)).toBe('saves')
    expect(sectionStep(ids, 'library', -1)).toBeNull()
    expect(sectionStep(ids, 'settings', 1)).toBeNull()
    expect(sectionStep(ids, null, 1)).toBeNull()
  })
})
