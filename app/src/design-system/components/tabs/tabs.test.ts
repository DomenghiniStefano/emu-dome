import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import Tabs from './Tabs.vue'
import TabsList from './TabsList.vue'
import TabsTrigger from './TabsTrigger.vue'
import { scrollEdges } from './tabs'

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

describe('scrollEdges', () => {
  it('at the start, in the middle, at the end', () => {
    expect(scrollEdges(0, 300, 600)).toEqual({ scrolled: false, end: false })
    expect(scrollEdges(150, 300, 600)).toEqual({ scrolled: true, end: false })
    expect(scrollEdges(300, 300, 600)).toEqual({ scrolled: true, end: true })
    expect(scrollEdges(0, 300, 300)).toEqual({ scrolled: false, end: true })
  })
})
