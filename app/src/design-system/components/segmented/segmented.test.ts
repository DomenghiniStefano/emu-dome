import { describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { LayoutGrid, List } from '@lucide/vue'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import { TOOLTIP_DELAY_MS } from '@/design-system/components/tooltip/useTooltip'
import Segmented from './Segmented.vue'
import SegmentedItem from './SegmentedItem.vue'

useNavHarness()

async function speed(disabled?: string) {
  const value = ref('1')
  const root = await scope(() => [
    h(
      Segmented,
      {
        label: 'Speed',
        modelValue: value.value,
        'onUpdate:modelValue': (v: string) => (value.value = v),
      },
      () =>
        ['0.5', '1', '2', '4'].map(v =>
          h(SegmentedItem, { key: v, value: v, disabled: v === disabled }, () => `${v}x`),
        ),
    ),
    h('button', { id: 'below' }, 'Below'),
  ])
  const items = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-seg__opt"]')]
  items.forEach((el, i) => place(el, i * 20, 0))
  place(root.querySelector('#below')!, 0, 40)
  return { value, root, items }
}

describe('Segmented', () => {
  it('a named radiogroup of radios; the chosen one is checked with its tick', async () => {
    const { root, items } = await speed()
    const group = root.querySelector('[role="radiogroup"]')!
    expect(group.getAttribute('aria-label')).toBe('Speed')
    expect(items.map(i => i.getAttribute('role'))).toEqual(['radio', 'radio', 'radio', 'radio'])
    expect(items.map(i => i.getAttribute('aria-checked'))).toEqual([
      'false',
      'true',
      'false',
      'false',
    ])
    expect(items[1]!.hasAttribute('aria-pressed')).toBe(false)
    expect(items[1]!.querySelector('svg')).not.toBeNull()
    expect(items[0]!.querySelector('svg')).toBeNull()
  })

  it('the arrows go to the group (focus moves, nothing chosen); A chooses; down leaves', async () => {
    const { value, root, items } = await speed()
    items[1]!.focus()
    const seen: string[] = []
    items[1]!.addEventListener('keydown', e => seen.push(e.key))
    dispatchNav('right')
    expect(seen).toEqual(['ArrowRight'])
    expect(value.value).toBe('1')
    items[2]!.focus()
    dispatchNav('confirm')
    await nextTick()
    expect(value.value).toBe('2')
    dispatchNav('confirm')
    await nextTick()
    expect(value.value).toBe('2')
    dispatchNav('down')
    expect(document.activeElement).toBe(root.querySelector('#below'))
  })

  it('an unavailable option: disabled, a press does nothing', async () => {
    const { value, items } = await speed('4')
    expect(items[3]!.hasAttribute('disabled')).toBe(true)
    items[3]!.click()
    await nextTick()
    expect(value.value).toBe('1')
  })

  it('the controller and the arrows pass over an unavailable option', async () => {
    const { value, items } = await speed('2')
    items[1]!.focus()
    dispatchNav('right')
    await nextTick()
    expect(document.activeElement).toBe(items[3])
    dispatchNav('left')
    await nextTick()
    expect(document.activeElement).toBe(items[1])
    expect(value.value).toBe('1')
  })

  it('an icon alone is named by its label, its Tooltip for the keyboard and the controller', async () => {
    const root = await scope(() => [
      h(Segmented, { label: 'View', modelValue: 'list' }, () => [
        h(SegmentedItem, { value: 'list', icon: List, label: 'List' }),
        h(SegmentedItem, { value: 'grid', icon: LayoutGrid, label: 'Grid' }),
      ]),
    ])
    const items = root.querySelectorAll('[role="radio"]')
    expect(items[1]!.getAttribute('aria-label')).toBe('Grid')
    expect(items[1]!.hasAttribute('title')).toBe(false)
    vi.useFakeTimers()
    try {
      document.documentElement.dataset.nav = ''
      ;(items[1] as HTMLElement).focus()
      vi.advanceTimersByTime(TOOLTIP_DELAY_MS)
      await nextTick()
      expect(document.querySelector('[data-slot="ed-tooltip"]')?.textContent).toContain('Grid')
      ;(items[1] as HTMLElement).blur()
      await nextTick()
      expect(document.querySelector('[data-slot="ed-tooltip"]')).toBeNull()
    } finally {
      delete document.documentElement.dataset.nav
      vi.useRealTimers()
    }
  })

  it('Ridisegno 2 · 03: a count follows the words inside the radio’s name', async () => {
    const value = ref('all')
    const root = await scope(() => [
      h(Segmented, { label: 'Notifiche', modelValue: value.value }, () => [
        h(SegmentedItem, { value: 'all' }, () => 'Tutte'),
        h(SegmentedItem, { value: 'unread', count: 3 }, () => 'Non lette'),
      ]),
    ])
    const [all, unread] = [...root.querySelectorAll<HTMLElement>('[role="radio"]')]
    expect(all?.querySelector('[data-slot="ed-seg__count"]')).toBeNull()
    expect(unread?.querySelector('[data-slot="ed-seg__count"]')?.textContent).toBe('3')
    expect(unread?.textContent).toBe('Non lette3')
  })
})
