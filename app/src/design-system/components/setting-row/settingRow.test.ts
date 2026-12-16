import { describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import { Switch } from '@/design-system/components/switch'
import SettingOrder from './SettingOrder.vue'
import SettingRow from './SettingRow.vue'
import Swatches from './Swatches.vue'
import { fullOrder, moveItem, neighbour } from './settingRow'
import { SettingLayout } from './variants'

useNavHarness()

type SlotProps = { labelledby: string; describedby?: string; disabled: boolean; controlId: string }

/** A row whose control is a Switch, the row its label. */
function switchRow(props: Record<string, unknown>, on = ref(false)) {
  return h(
    SettingRow,
    {
      title: 'Show FPS',
      desc: 'A counter in a corner.',
      as: 'label',
      layout: SettingLayout.Keep,
      ...props,
    },
    {
      default: (p: SlotProps) =>
        h(Switch, {
          id: p.controlId,
          labelledby: p.labelledby,
          describedby: p.describedby,
          disabled: p.disabled,
          modelValue: on.value,
          'onUpdate:modelValue': (v: boolean) => (on.value = v),
        }),
    },
  )
}

/** A row whose control is a Segmented (Fit · Integer · Fill). */
function segRow(props: Record<string, unknown>, value = ref('int')) {
  return h(
    SettingRow,
    { title: 'Picture size', ...props },
    {
      default: () =>
        h(
          Segmented,
          {
            label: 'Picture size',
            modelValue: value.value,
            'onUpdate:modelValue': (v: string) => (value.value = v),
          },
          () => ['fit', 'int', 'fill'].map(v => h(SegmentedItem, { key: v, value: v }, () => v)),
        ),
    },
  )
}

describe('SettingRow', () => {
  it('a Switch row is its label: named by the title, described by mark, text and origin; a press anywhere changes it', async () => {
    const on = ref(false)
    const root = await scope(() => [switchRow({ modified: true }, on)])
    const input = root.querySelector<HTMLInputElement>('input[role="switch"]')!
    const row = root.querySelector<HTMLElement>('[data-slot="ed-setting"]')!
    expect(row.tagName).toBe('LABEL')
    expect(document.getElementById(input.getAttribute('aria-labelledby')!)!.textContent).toBe(
      'Show FPS',
    )
    const described = input
      .getAttribute('aria-describedby')!
      .split(' ')
      .map(i => document.getElementById(i)!.textContent!.trim())
    expect(described).toEqual(['Changed', 'A counter in a corner.', 'Reset'])
    // The browser sends a press anywhere on a <label> to its control (happy-dom does not).
    expect((row as HTMLLabelElement).control).toBe(input)
    input.focus()
    dispatchNav('confirm')
    await nextTick()
    expect(on.value).toBe(true)
  })

  it('locked or not there yet: the press stops at the row, the control is aria-disabled, the reason is read', async () => {
    const on = ref(false)
    const root = await scope(() => [
      switchRow({ locked: 'Applies to every game.' }, on),
      switchRow({ title: 'Turbo', soon: true }, on),
    ])
    const [locked, soon] = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-setting"]')]
    for (const row of [locked!, soon!]) {
      const input = row.querySelector<HTMLInputElement>('input')!
      expect(input.getAttribute('aria-disabled')).toBe('true')
      expect(input.disabled).toBe(false)
      row.click()
      input.click()
      await nextTick()
      expect(on.value).toBe(false)
    }
    expect(locked!.querySelector('[data-slot="ed-setting__origin"]')!.textContent).toBe(
      'Applies to every game.',
    )
    expect(soon!.textContent).toContain('Coming soon')
  })

  it('«Reset» names the setting; after it the focus goes to the control, the way back being gone', async () => {
    const modified = ref(true)
    const value = ref('fill')
    const reset = vi.fn(() => {
      modified.value = false
      value.value = 'int'
    })
    const root = await scope(() => [segRow({ modified: modified.value, onReset: reset }, value)])
    const back = root.querySelector<HTMLElement>('[data-slot="ed-setting__origin"] button')!
    expect(back.getAttribute('aria-label')).toBe('Reset: Picture size')
    back.focus()
    back.click()
    await nextTick()
    await nextTick()
    expect(reset).toHaveBeenCalledTimes(1)
    expect(root.querySelector('[data-slot="ed-setting__origin"]')).toBeNull()
    expect(document.activeElement?.getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement?.textContent).toBe('int')
  })

  it('the origin: inherited from a level, or back to the first level above with a value', async () => {
    const root = await scope(() => [
      segRow({ inherited: 'Nintendo DS' }),
      segRow({ modified: true, resetTo: 'All games' }),
    ])
    const [inherited, back] = [...root.querySelectorAll('[data-slot="ed-setting__origin"]')]
    expect(inherited!.textContent).toBe('As in «Nintendo DS»')
    const button = back!.querySelector('button')!
    expect(button.textContent).toBe('Use the value of «All games»')
    expect(button.getAttribute('aria-label')).toBe('Use the value of «All games»: Picture size')
  })

  it('a summary: the value under the name, the level above under it, the icon alone to go back', async () => {
    const reset = vi.fn()
    const root = await scope(() => [
      h(SettingRow, {
        title: 'Aspect ratio',
        value: '16:9',
        origin: 'For every GBA game: 4:3',
        resetTo: 'Game Boy Advance',
        onReset: reset,
      }),
    ])
    expect(root.querySelector('[data-slot="ed-setting__value"]')!.textContent).toBe('16:9')
    const icon = root.querySelector<HTMLElement>('[data-slot="ed-setting__control"] button')!
    expect(icon.getAttribute('aria-label')).toBe(
      'Use the value of «Game Boy Advance»: Aspect ratio',
    )
    expect(document.activeElement).toBe(icon)
    dispatchNav('confirm')
    expect(reset).toHaveBeenCalledTimes(1)
  })

  it('in TV ◀ ▶ choose the next choice, one at a time and not round; X resets; on the desktop they only move', async () => {
    const value = ref('int')
    const reset = vi.fn()
    const root = await scope(() => [
      h('div', { 'data-layout': 'tv' }, [segRow({ modified: true, onReset: reset }, value)]),
    ])
    const opts = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-seg__opt"]')]
    opts.forEach((o, i) => place(o, i * 20, 0))
    opts[1]!.focus()
    dispatchNav('right')
    await nextTick()
    expect(value.value).toBe('fill')
    expect(document.activeElement).toBe(opts[2])
    dispatchNav('right')
    await nextTick()
    expect(value.value).toBe('fill')
    dispatchNav('left')
    await nextTick()
    dispatchNav('left')
    await nextTick()
    expect(value.value).toBe('fit')
    dispatchNav('more')
    expect(reset).toHaveBeenCalledTimes(1)
  })

  it('on the desktop ◀ ▶ are the Segmented’s: the focus moves, nothing is chosen', async () => {
    const value = ref('int')
    const root = await scope(() => [segRow({}, value)])
    const opts = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-seg__opt"]')]
    opts.forEach((o, i) => place(o, i * 20, 0))
    opts[1]!.focus()
    dispatchNav('right')
    await nextTick()
    expect(value.value).toBe('int')
  })
})

describe('Swatches', () => {
  const ACCENTS = [
    { value: 'dome', label: 'Amber' },
    { value: 'iris', label: 'Violet' },
    { value: 'cobalt', label: 'Blue' },
  ]

  it('a radiogroup named by the row, each circle by its colour; A chooses; the name after them', async () => {
    const value = ref('iris')
    const root = await scope(() => [
      h(
        SettingRow,
        { title: 'Accent colour' },
        {
          default: (p: SlotProps) =>
            h(Swatches, {
              options: ACCENTS,
              labelledby: p.labelledby,
              modelValue: value.value,
              'onUpdate:modelValue': (v: string) => (value.value = v),
            }),
        },
      ),
    ])
    const group = root.querySelector('[role="radiogroup"]')!
    expect(document.getElementById(group.getAttribute('aria-labelledby')!)!.textContent).toBe(
      'Accent colour',
    )
    const circles = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-swatch"]')]
    expect(circles.map(c => c.getAttribute('aria-label'))).toEqual(['Amber', 'Violet', 'Blue'])
    expect(circles.map(c => c.dataset.accent)).toEqual(['dome', 'iris', 'cobalt'])
    expect(root.querySelector('[data-slot="ed-swatches__name"]')!.textContent).toBe('Violet')
    circles[2]!.focus()
    dispatchNav('confirm')
    await nextTick()
    expect(value.value).toBe('cobalt')
    expect(circles[2]!.getAttribute('aria-checked')).toBe('true')
  })

  it('in a TV row ◀ ▶ change the colour', async () => {
    const value = ref('dome')
    const root = await scope(() => [
      h('div', { 'data-layout': 'tv' }, [
        h(
          SettingRow,
          { title: 'Accent colour' },
          {
            default: () =>
              h(Swatches, {
                options: ACCENTS,
                modelValue: value.value,
                'onUpdate:modelValue': (v: string) => (value.value = v),
              }),
          },
        ),
      ]),
    ])
    root.querySelector<HTMLElement>('[aria-checked="true"]')!.focus()
    dispatchNav('right')
    await nextTick()
    expect(value.value).toBe('iris')
  })
})

describe('SettingOrder', () => {
  const LAYOUTS = [
    { value: 'v', label: 'Stacked' },
    { value: 's', label: 'Side by side' },
    { value: 'b', label: 'Big and small' },
  ]

  it('the chosen items in order with their number; the Dialog ticks and moves them, the focus stays on the moved «…»', async () => {
    const chosen = ref(['s', 'v'])
    const root = await scope(() => [
      h(SettingOrder, {
        title: 'Layouts to cycle',
        options: LAYOUTS,
        modelValue: chosen.value,
        'onUpdate:modelValue': (v: string[]) => (chosen.value = v),
      }),
    ])
    const items = () =>
      [...root.querySelectorAll('[data-slot="ed-order"] li')].map(li => li.textContent)
    expect(items()).toEqual(['1Side by side', '2Stacked'])
    root.querySelector<HTMLElement>('button')!.click()
    await nextTick()
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!
    expect(dialog.textContent).toContain('They take turns in this order.')
    const rows = () =>
      [...dialog.querySelectorAll<HTMLElement>('[data-order-value]')].map(r => r.dataset.orderValue)
    expect(rows()).toEqual(['s', 'v', 'b'])
    dialog.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[2]!.click()
    await nextTick()
    expect(chosen.value).toEqual(['s', 'v', 'b'])
    const more = dialog.querySelector<HTMLElement>('[data-order-value="s"] [aria-haspopup]')!
    expect(more.getAttribute('aria-label')).toBe('More actions: Side by side')
    more.click()
    await nextTick()
    const down = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      m => m.textContent === 'Move down',
    )!
    down.click()
    for (let i = 0; i < 5; i++) await nextTick()
    await new Promise(r => setTimeout(r, 0))
    for (let i = 0; i < 5; i++) await nextTick()
    expect(chosen.value).toEqual(['v', 's', 'b'])
    expect(rows()).toEqual(['v', 's', 'b'])
    expect(document.activeElement).toBe(
      dialog.querySelector('[data-order-value="s"] [aria-haspopup]'),
    )
  })
})

describe('SettingRow helpers', () => {
  it('neighbour stops at both ends', () => {
    expect(neighbour(['a', 'b', 'c'], 1, 1)).toBe('c')
    expect(neighbour(['a', 'b', 'c'], 2, 1)).toBeNull()
    expect(neighbour(['a', 'b', 'c'], 0, -1)).toBeNull()
    expect(neighbour(['a', 'b', 'c'], -1, 1)).toBeNull()
  })
  it('fullOrder: the chosen in their order, then the rest; moveItem keeps the ends', () => {
    expect(fullOrder(['a', 'b', 'c', 'd'], ['c', 'a', 'x'])).toEqual(['c', 'a', 'b', 'd'])
    expect(moveItem(['a', 'b', 'c'], 'a', 1)).toEqual(['b', 'a', 'c'])
    expect(moveItem(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c'])
    expect(moveItem(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c'])
  })
})
