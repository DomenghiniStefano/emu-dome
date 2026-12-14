import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import Tabs from './Tabs.vue'
import TabsList from './TabsList.vue'
import TabsTrigger from './TabsTrigger.vue'
import { scrollEdges } from './variants'

useNavHarness()

async function mountTabs(disabled?: string) {
  const current = ref('saves')
  const root = await scope(() => [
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
  ])
  const tabs = [...root.querySelectorAll<HTMLElement>('[role="tab"]')]
  tabs.forEach((t, i) => place(t, i * 100, 0))
  return { current, tabs }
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
