import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import { Slider } from '@/design-system/components/slider'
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
    const described = soon!.querySelector('input')!.getAttribute('aria-describedby')!.split(' ')
    expect(described.map(i => document.getElementById(i)?.textContent?.trim())).toEqual([
      'Coming soon',
      'A counter in a corner.',
    ])
  })

  it('a row that goes with the focus in it hands it to the next row, else to the page’s nearest control', async () => {
    const shown = ref(['a', 'b'])
    const button = (id: string) => h('button', { id, key: id }, id)
    const root = await scope(() => [
      h('div', { 'data-slot': 'ed-page' }, [
        button('filter'),
        h(
          'div',
          { key: 'list' },
          shown.value.map(id =>
            h(SettingRow, { key: id, title: id }, { default: () => button(`in-${id}`) }),
          ),
        ),
      ]),
      button('outside'),
    ])
    root.querySelector<HTMLElement>('#in-a')!.focus()
    shown.value = ['b']
    await nextTick()
    await nextTick()
    expect(document.activeElement?.id).toBe('in-b')
    shown.value = []
    await nextTick()
    await nextTick()
    expect(document.activeElement?.id).toBe('filter')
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

// DS.md §3: never a sheet over a sheet.
describe.each(['density', 'layout'] as const)('SettingOrder’s «…» on a %s with sheets', attr => {
  afterEach(() => delete document.documentElement.dataset[attr])

  it('opens a menu over the Dialog, not a second one; B closes it alone, the focus on the «…»', async () => {
    document.documentElement.dataset[attr] = attr === 'density' ? 'touch' : 'tv'
    await scope(() => [
      h(SettingOrder, {
        title: 'Layouts to cycle',
        options: [
          { value: 'v', label: 'Stacked' },
          { value: 's', label: 'Side by side' },
        ],
        modelValue: ['v', 's'],
      }),
    ])
    document.querySelector<HTMLElement>('[data-slot="ed-order"] ~ button')!.click()
    await nextTick()
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!
    const more = dialog.querySelector<HTMLElement>('[data-order-value="s"] [aria-haspopup]')!
    more.focus()
    more.click()
    for (let i = 0; i < 5; i++) await nextTick()
    const menu = document.querySelector<HTMLElement>('[role="menu"]')!
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1)
    expect(dialog.contains(menu)).toBe(false)
    expect(menu.className).toContain('z-dialog')
    expect(menu.className).not.toContain('z-menu')
    expect(menu.contains(document.activeElement)).toBe(true)
    dispatchNav('back')
    await new Promise(r => setTimeout(r, 0))
    for (let i = 0; i < 5; i++) await nextTick()
    expect(document.querySelector('[role="menu"]')).toBeNull()
    expect(document.querySelector('[role="dialog"]')).toBe(dialog)
    expect(document.activeElement).toBe(more)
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

/** A real key on `el`; whether it reached the window (where the app's listener hands it to nav.ts). */
function keyReachesWindow(el: Element, code: string): boolean {
  let reached = false
  const seen = () => (reached = true)
  window.addEventListener('keydown', seen)
  el.dispatchEvent(
    new KeyboardEvent('keydown', { key: code, code, bubbles: true, cancelable: true }),
  )
  window.removeEventListener('keydown', seen)
  return reached
}

describe('fix round (review 07)', () => {
  const ACCENTS = [
    { value: 'dome', label: 'Amber' },
    { value: 'iris', label: 'Violet' },
  ]

  it('a Slider in a row keeps the held repeat; a short choice steps once', async () => {
    const volume = ref(50)
    const root = await scope(() => [
      h(
        SettingRow,
        { title: 'Volume' },
        {
          default: (p: SlotProps) =>
            h(Slider, {
              labelledby: p.labelledby,
              valueText: `${volume.value} %`,
              modelValue: volume.value,
              'onUpdate:modelValue': (v: number) => (volume.value = v),
            }),
        },
      ),
      segRow({}),
    ])
    await nextTick()
    const [slider, seg] = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-setting"]')]
    expect(slider!.hasAttribute('data-nav-once')).toBe(false)
    expect(seg!.dataset.navOnce).toBe('x')
    // happy-dom runs no Reka slider step: what counts is that the held step reaches the thumb.
    const seen: string[] = []
    const thumb = root.querySelector<HTMLElement>('[role="slider"]')!
    thumb.addEventListener('keydown', e => seen.push(e.key))
    thumb.focus()
    dispatchNav('right', { repeat: true })
    expect(seen).toEqual(['ArrowRight'])
    const option = seg!.querySelector<HTMLElement>('[aria-checked="true"]')!
    option.addEventListener('keydown', e => seen.push(e.key))
    option.focus()
    dispatchNav('right', { repeat: true })
    expect(seen).toEqual(['ArrowRight'])
  })

  it('Swatches: at the last circle the arrow goes on to nav.ts; inside, it is taken', async () => {
    const value = ref('iris')
    const root = await scope(() => [
      h(Swatches, {
        options: ACCENTS,
        modelValue: value.value,
        'onUpdate:modelValue': (v: string) => (value.value = v),
      }),
    ])
    const [first, last] = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-swatch"]')]
    expect(keyReachesWindow(last!, 'ArrowRight')).toBe(true)
    expect(value.value).toBe('iris')
    expect(keyReachesWindow(last!, 'ArrowLeft')).toBe(false)
    await nextTick()
    expect(value.value).toBe('dome')
    expect(keyReachesWindow(first!, 'ArrowLeft')).toBe(true)
  })

  it('a TV row: at the last choice the arrow goes on to nav.ts; a locked row takes only left / right', async () => {
    const value = ref('fill')
    const root = await scope(() => [
      h('div', { 'data-layout': 'tv' }, [segRow({}, value)]),
      segRow({ locked: 'Applies to every game.' }),
    ])
    const [tv, locked] = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-setting"]')]
    const last = tv!.querySelector('[aria-checked="true"]')!
    expect(keyReachesWindow(last, 'ArrowRight')).toBe(true)
    expect(keyReachesWindow(last, 'ArrowLeft')).toBe(false)
    await nextTick()
    expect(value.value).toBe('int')
    const option = locked!.querySelector('[role="radio"]')!
    expect(keyReachesWindow(option, 'ArrowRight')).toBe(false)
    expect(keyReachesWindow(option, 'ArrowDown')).toBe(true)
  })

  it('after «Reset» a row that goes away gives the focus to the next row', async () => {
    const shown = ref(true)
    const root = await scope(() => [
      h('div', [
        ...(shown.value
          ? [segRow({ title: 'Gone', modified: true, onReset: () => (shown.value = false) })]
          : []),
        segRow({ title: 'Next' }),
      ]),
    ])
    const back = root.querySelector<HTMLElement>('[data-slot="ed-setting__origin"] button')!
    back.focus()
    back.click()
    await nextTick()
    await nextTick()
    expect(root.querySelectorAll('[data-slot="ed-setting"]')).toHaveLength(1)
    expect(document.activeElement?.getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement?.closest('[data-slot="ed-setting"]')?.textContent).toContain(
      'Next',
    )
  })

  it('a reset that lands ticks later (the backend) still puts the focus on the control', async () => {
    const modified = ref(true)
    const value = ref('fill')
    const root = await scope(() => [segRow({ modified: modified.value, onReset: () => {} }, value)])
    const back = root.querySelector<HTMLElement>('[data-slot="ed-setting__origin"] button')!
    back.focus()
    back.click()
    for (let i = 0; i < 3; i++) await nextTick()
    // The page read again: the value and `modified` arrive now.
    value.value = 'int'
    modified.value = false
    await nextTick()
    await nextTick()
    expect(root.querySelector('[data-slot="ed-setting__origin"]')).toBeNull()
    expect(document.activeElement?.getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement?.textContent).toBe('int')
  })

  it('a row a late reset removes gives the focus to the next row', async () => {
    const shown = ref(true)
    const root = await scope(() => [
      h('div', [
        ...(shown.value ? [segRow({ title: 'Gone', modified: true, onReset: () => {} })] : []),
        segRow({ title: 'Next' }),
      ]),
    ])
    const back = root.querySelector<HTMLElement>('[data-slot="ed-setting__origin"] button')!
    back.focus()
    back.click()
    for (let i = 0; i < 3; i++) await nextTick()
    shown.value = false
    await nextTick()
    await nextTick()
    expect(root.querySelectorAll('[data-slot="ed-setting"]')).toHaveLength(1)
    expect(document.activeElement?.getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement?.closest('[data-slot="ed-setting"]')?.textContent).toContain(
      'Next',
    )
  })

  it('a bare Switch that is disabled does not change on a press', async () => {
    const on = ref(false)
    const root = await scope(() => [
      h(Switch, {
        labelledby: 'x',
        disabled: true,
        modelValue: on.value,
        'onUpdate:modelValue': (v: boolean) => (on.value = v),
      }),
    ])
    const input = root.querySelector<HTMLInputElement>('input')!
    input.click()
    await nextTick()
    expect(on.value).toBe(false)
    expect(input.checked).toBe(false)
    expect(input.getAttribute('aria-disabled')).toBe('true')
  })

  it('in TV a right click with the mouse does not reset; nav.ts’s X does', async () => {
    const reset = vi.fn()
    const root = await scope(() => [
      h('div', { 'data-layout': 'tv' }, [segRow({ modified: true, onReset: reset })]),
    ])
    const option = root.querySelector('[aria-checked="true"]')!
    option.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 }),
    )
    expect(reset).not.toHaveBeenCalled()
    option.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
    expect(reset).toHaveBeenCalledTimes(1)
  })
})

describe('Swatches unavailable (review 07, item 39)', () => {
  it('disabled: a press and the arrows choose nothing; the arrow goes on to nav.ts', async () => {
    const value = ref('dome')
    const root = await scope(() => [
      h(Swatches, {
        options: [
          { value: 'dome', label: 'Amber' },
          { value: 'iris', label: 'Violet' },
        ],
        disabled: true,
        modelValue: value.value,
        'onUpdate:modelValue': (v: string) => (value.value = v),
      }),
    ])
    const [first, second] = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-swatch"]')]
    second!.click()
    expect(keyReachesWindow(first!, 'ArrowRight')).toBe(true)
    await nextTick()
    expect(value.value).toBe('dome')
    expect(second!.getAttribute('aria-disabled')).toBe('true')
  })
})

describe('SettingRow parts (Ridisegno 2 · 03)', () => {
  it('`go`: the link is the first child, named by the row and the page; a press on it emits go, one on the control does not', async () => {
    const go = vi.fn()
    const on = ref(false)
    const root = await scope(() => [
      h(
        SettingRow,
        {
          title: 'Effetto schermo',
          go: 'Schermi e immagine',
          layout: SettingLayout.Keep,
          onGo: go,
        },
        {
          default: (p: SlotProps) =>
            h(Switch, {
              labelledby: p.labelledby,
              modelValue: on.value,
              'onUpdate:modelValue': (v: boolean) => (on.value = v),
            }),
        },
      ),
    ])
    const row = root.querySelector<HTMLElement>('[data-slot="ed-setting"]')!
    const link = row.firstElementChild as HTMLAnchorElement
    expect(link.dataset.slot).toBe('ed-setting__go')
    expect(link.getAttribute('aria-label')).toBe('Effetto schermo: change in Schermi e immagine')
    expect(link.title).toBe('Change in Schermi e immagine')
    row.querySelector<HTMLInputElement>('input[role="switch"]')!.click()
    await nextTick()
    expect(on.value).toBe(true)
    expect(go).not.toHaveBeenCalled()
    link.click()
    expect(go).toHaveBeenCalledTimes(1)
    // The controller's Start on the row's control: the same page.
    row.querySelector<HTMLInputElement>('input[role="switch"]')!.focus()
    dispatchNav('start')
    expect(go).toHaveBeenCalledTimes(2)
    expect(on.value).toBe(true)
  })

  it('`go`: the link over the row and the control above it reach each other by ◀ ▶ (the link measured at its ›)', async () => {
    const on = ref(false)
    const root = await scope(() => [
      h(
        SettingRow,
        { title: 'Effetto schermo', go: 'Schermi e immagine', layout: SettingLayout.Keep },
        {
          default: (p: SlotProps) =>
            h(Switch, {
              labelledby: p.labelledby,
              modelValue: on.value,
              'onUpdate:modelValue': (v: boolean) => (on.value = v),
            }),
        },
      ),
    ])
    const row = root.querySelector<HTMLElement>('[data-slot="ed-setting"]')!
    const link = row.firstElementChild as HTMLAnchorElement
    const control = row.querySelector<HTMLElement>('[role="switch"]')!
    // The link covers the whole row, the Switch lies inside it, the › at the top right (an SVG:
    // the harness lays out HTML elements only).
    link.getBoundingClientRect = () => new DOMRect(0, 0, 400, 60)
    link.querySelector('svg')!.getBoundingClientRect = () => new DOMRect(380, 10, 10, 10)
    place(control, 300, 10)
    link.focus()
    dispatchNav('left')
    expect(document.activeElement).toBe(control)
    dispatchNav('right')
    expect(document.activeElement).toBe(link)
  })

  it('`go` on a locked row: the link still opens the page; a value shown still lets the press through to it', async () => {
    const go = vi.fn()
    const root = await scope(() => [
      h(SettingRow, {
        title: 'Effetto schermo',
        go: 'Schermi e immagine',
        locked: 'Set by the console.',
        still: 'CRT',
        onGo: go,
      }),
    ])
    const row = root.querySelector<HTMLElement>('[data-slot="ed-setting"]')!
    ;(row.firstElementChild as HTMLAnchorElement).click()
    expect(go).toHaveBeenCalledTimes(1)
    const control = row.querySelector<HTMLElement>('[data-slot="ed-setting__control"]')!
    expect(control.className).toContain('pointer-events-none')
    // Locked: the value keeps its strength.
    expect(control.className).not.toContain('opacity-')
  })

  it('a value shown still on a row not there yet fades with it', async () => {
    const root = await scope(() => [
      h(SettingRow, { title: 'Effetto schermo', soon: true, still: 'CRT' }),
    ])
    const control = root.querySelector<HTMLElement>('[data-slot="ed-setting__control"]')!
    expect(control.className).toContain('opacity-disabled')
  })

  it('«Chi vince» describes the row; «Modificato» is in danger', async () => {
    const root = await scope(() => [
      switchRow({ override: 'Pocket Quest Advance usa «Morbida».', modified: true }),
    ])
    const p = root.querySelector<HTMLElement>('[data-slot="ed-setting__override"]')!
    const input = root.querySelector<HTMLInputElement>('input[role="switch"]')!
    expect(input.getAttribute('aria-describedby')!.split(' ')).toContain(p.id)
    expect(p.textContent).toBe('Pocket Quest Advance usa «Morbida».')
    expect(root.querySelector('[data-slot="ed-setting__mark"]')!.className).toContain('text-danger')
  })

  it('`highlighted` rings the row for 2 s, then the ring goes', async () => {
    // Only the timers: `scope` waits for `Date.now()` to move.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const root = await scope(() => [switchRow({ highlighted: true })])
      const row = root.querySelector<HTMLElement>('[data-slot="ed-setting"]')!
      expect(row.className).toContain('inset-ring-ink')
      vi.advanceTimersByTime(1999)
      await nextTick()
      expect(row.className).toContain('inset-ring-ink')
      vi.advanceTimersByTime(1)
      await nextTick()
      expect(row.className).not.toContain('inset-ring-ink')
    } finally {
      vi.useRealTimers()
    }
  })

  it('`still`: an unavailable row shows its value at the right and no control', async () => {
    const control = vi.fn(() => h('span', 'control'))
    const root = await scope(() => [
      h(
        SettingRow,
        { title: 'Copertine generate', soon: true, still: 'Colore e titolo' },
        { default: control },
      ),
    ])
    const value = root.querySelector<HTMLElement>(
      '[data-slot="ed-setting__control"] > [data-slot="ed-setting__value"]',
    )!
    expect(value.textContent).toBe('Colore e titolo')
    expect(value.className).toContain('text-ink-muted')
    expect(control).not.toHaveBeenCalled()
  })
})
