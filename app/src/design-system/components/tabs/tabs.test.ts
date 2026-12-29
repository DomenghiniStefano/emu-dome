import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import Tabs from './Tabs.vue'
import TabsList from './TabsList.vue'
import TabsTrigger from './TabsTrigger.vue'
import { TabsOverflow } from './variants'

useNavHarness()

async function mountTabs(disabled?: string, chosen = 'saves') {
  const current = ref(chosen)
  const root = await scope(() => [
    h('button', { 'data-above': '' }, 'above'),
    h(
      Tabs,
      {
        modelValue: current.value,
        'onUpdate:modelValue': (v: string | number) => (current.value = String(v)),
      },
      () =>
        h(TabsList, () =>
          ['saves', 'settings', 'files'].map(v =>
            h(TabsTrigger, { key: v, value: v, disabled: v === disabled }, () => v),
          ),
        ),
    ),
    h('button', { 'data-below': '' }, 'below'),
  ])
  const tabs = [...root.querySelectorAll<HTMLElement>('[role="tab"]')]
  tabs.forEach((t, i) => place(t, i * 100, 100))
  // Both buttons over the first tab, so the nearest tab is never the selected one.
  const above = root.querySelector<HTMLElement>('[data-above]')!
  const below = root.querySelector<HTMLElement>('[data-below]')!
  place(above, 0, 0)
  place(below, 0, 200)
  return { current, tabs, above, below }
}

describe('Tabs', () => {
  it('moving the focus does not open a tab; A opens the focused one', async () => {
    const { current, tabs } = await mountTabs()
    tabs[0]?.focus()
    dispatchNav('right')
    await nextTick()
    expect(document.activeElement).toBe(tabs[1])
    expect(current.value).toBe('saves')
    dispatchNav('confirm')
    await nextTick()
    expect(current.value).toBe('settings')
    expect(tabs[1]?.getAttribute('data-state')).toBe('active')
  })

  it('entering the row from above or below lands on the selected tab, not the nearest', async () => {
    const { current, tabs, above, below } = await mountTabs(undefined, 'files')
    above.focus()
    dispatchNav('down')
    expect(document.activeElement).toBe(tabs[2])
    below.focus()
    dispatchNav('up')
    expect(document.activeElement).toBe(tabs[2])
    expect(current.value).toBe('files')
  })

  it('a step inside the row still moves to the next tab, and an unavailable selected tab is not landed on', async () => {
    const { tabs, above } = await mountTabs('files', 'files')
    above.focus()
    dispatchNav('down')
    expect(document.activeElement).toBe(tabs[0])
    dispatchNav('right')
    await nextTick()
    expect(document.activeElement).toBe(tabs[1])
  })

  it('unavailable: aria-disabled, never opened by a press or by A', async () => {
    const { current, tabs } = await mountTabs('files')
    const files = tabs[2] as HTMLElement
    expect(files.getAttribute('aria-disabled')).toBe('true')
    files.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))
    files.click()
    files.focus()
    dispatchNav('confirm')
    await nextTick()
    expect(current.value).toBe('saves')
  })
})

describe('Tabs rows (Ridisegno 2 · 03)', () => {
  async function row(overflow: TabsOverflow) {
    const current = ref('b')
    const root = await scope(() => [
      h(
        Tabs,
        {
          modelValue: current.value,
          'onUpdate:modelValue': (v: string | number) => (current.value = String(v)),
        },
        () =>
          h(TabsList, { overflow, 'aria-label': 'Schede' }, () =>
            ['a', 'b', 'c', 'd', 'e'].map(v => h(TabsTrigger, { key: v, value: v }, () => v)),
          ),
      ),
    ])
    return { current, root }
  }

  it('the rail holds the tablist, which keeps the row’s name and one Tab stop', async () => {
    const { root } = await row(TabsOverflow.Scroll)
    const rail = root.querySelector('[data-slot="ed-tabrail"]')!
    const list = rail.querySelector('[role="tablist"]')!
    expect(rail.hasAttribute('aria-label')).toBe(false)
    expect(list.getAttribute('aria-label')).toBe('Schede')
    const stops = [...list.querySelectorAll('[role="tab"]')].filter(
      t => t.getAttribute('tabindex') === '0',
    )
    expect(stops).toHaveLength(1)
  })

  it('a row that fits is the tablist itself, no rail', async () => {
    const { root } = await row(TabsOverflow.Fit)
    expect(root.querySelector('[data-slot="ed-tabrail"]')).toBeNull()
    expect(root.querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe('Schede')
  })

  it('opening a tab scrolls the rail to show it whole', async () => {
    const { current, root } = await row(TabsOverflow.Scroll)
    const list = root.querySelector<HTMLElement>('[role="tablist"]')!
    list.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 0, width: 200, height: 40 })
    const tabs = [...list.querySelectorAll<HTMLElement>('[role="tab"]')]
    tabs.forEach((t, i) => {
      t.getBoundingClientRect = () =>
        DOMRect.fromRect({ x: i * 100 - list.scrollLeft, y: 0, width: 90, height: 40 })
    })
    current.value = 'e'
    await nextTick()
    await nextTick()
    expect(list.scrollLeft).toBe(4 * 100 + 90 - 200)
  })
})
