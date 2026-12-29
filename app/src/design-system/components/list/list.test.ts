import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
import { compile } from 'tailwindcss'
import { describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { Settings } from '@lucide/vue'
import { dispatchNav } from '@/nav'
import { mount } from '@vue/test-utils'
import { Button } from '@/design-system/components/button'
import { place, scope, track, useNavHarness } from '@/design-system/components/navHarness'
import List from './List.vue'
import ListItem from './ListItem.vue'
import CheatItem from './CheatItem.vue'
import NoticeItem from './NoticeItem.vue'
import { SettingRow } from '@/design-system/components/setting-row'
import { ListItemTrail } from './variants'

useNavHarness()

describe('ListItem', () => {
  it('the whole row is a button nav.ts steps to and confirms', async () => {
    const open = vi.fn()
    const remap = vi.fn()
    const root = await scope(() => [
      h(List, () => [
        h(ListItem, { title: 'Rimappa i tasti', icon: Settings, onClick: remap }),
        h(ListItem, { title: 'Effetto schermo', value: 'CRT', onClick: open }),
      ]),
    ])
    const rows = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-item"]')]
    rows.forEach((r, i) => place(r, 0, i * 50))
    expect(document.activeElement).toBe(rows[0])
    dispatchNav('down')
    expect(document.activeElement).toBe(rows[1])
    dispatchNav('confirm')
    expect(open).toHaveBeenCalledTimes(1)
    expect(remap).not.toHaveBeenCalled()
  })

  it('unavailable: skipped by nav.ts, a press reaches no listener, the reason stays', async () => {
    const go = vi.fn()
    const root = await scope(() => [
      h(List, () => [
        h(ListItem, { title: 'Prima' }),
        h(ListItem, {
          title: 'Controlli touch',
          sub: 'Solo sul telefono',
          disabled: true,
          onClick: go,
        }),
      ]),
    ])
    const rows = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-item"]')]
    rows.forEach((r, i) => place(r, 0, i * 50))
    dispatchNav('down')
    expect(document.activeElement).toBe(rows[0])
    rows[1]?.click()
    expect(go).not.toHaveBeenCalled()
    expect(rows[1]?.getAttribute('aria-disabled')).toBe('true')
    expect(rows[1]?.textContent).toContain('Solo sul telefono')
  })

  it('a jump names the section it leads to inside the row, with the arrow that leaves', async () => {
    const root = await scope(() => [
      h(
        ListItem,
        { title: 'Cosa sincronizzare', trail: ListItemTrail.Jump, section: 'Cloud' },
        { trail: () => 'Solo qui' },
      ),
      h(ListItem, { title: 'Account Google', trail: ListItemTrail.Page }),
    ])
    const [jump, page] = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-item"]')]
    // A badge stands before the section's name (r11 «Cloud» -d).
    expect(jump?.textContent).toBe('Cosa sincronizzareSolo quiCloud')
    expect(jump?.querySelector('.lucide-arrow-up-right')).not.toBeNull()
    expect(page?.querySelector('.lucide-chevron-right')).not.toBeNull()
  })

  it('a static row is not a control, its own action is', async () => {
    const more = vi.fn()
    const root = await scope(() => [
      h(
        ListItem,
        { as: 'div', title: 'Pocket Quest Advance' },
        {
          trail: () => h('button', { onClick: more }, '...'),
        },
      ),
    ])
    const row = root.querySelector('[data-slot="ed-item"]')
    expect(row?.tagName).toBe('DIV')
    expect(row?.hasAttribute('tabindex')).toBe(false)
    expect(document.activeElement).toBe(root.querySelector('button'))
    dispatchNav('confirm')
    expect(more).toHaveBeenCalledTimes(1)
  })

  it('Ridisegno 26: `checked` makes the row a checkbox A toggles; absent, a plain row', async () => {
    const on = ref<boolean | 'mixed'>(false)
    const root = await scope(() => [
      h(List, () => [
        h(ListItem, {
          title: 'Slot 3',
          checked: on.value,
          onClick: () => (on.value = on.value === true ? false : true),
        }),
        h(ListItem, { title: 'Automatico' }),
      ]),
    ])
    const [row, plain] = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-item"]')]
    expect(row!.getAttribute('role')).toBe('checkbox')
    expect(row!.getAttribute('aria-checked')).toBe('false')
    expect(plain!.hasAttribute('role')).toBe(false)
    expect(plain!.querySelector('[data-slot="ed-check"]')).toBeNull()
    dispatchNav('confirm')
    await nextTick()
    expect(row!.getAttribute('aria-checked')).toBe('true')
    expect(row!.querySelector('[data-slot="ed-check"]')?.getAttribute('data-state')).toBe('on')
    on.value = 'mixed'
    await nextTick()
    expect(row!.getAttribute('aria-checked')).toBe('mixed')
  })
})

// The rules Tailwind generates for the classes these elements carry, with index.css's one-line
// variants: the selectors of those whose body names `needle`, without the pseudo-element.
async function selectorsFor(root: Element, needle: string): Promise<string[]> {
  const index = readFileSync(resolve(cwd(), 'src/design-system/index.css'), 'utf8')
  const variants = index.match(/^@custom-variant [^{\n]+;$/gm) ?? []
  const compiler = await compile(`${variants.join('\n')}\n@tailwind utilities;`)
  const classes = [...root.querySelectorAll('[class]')].flatMap(e => [...e.classList])
  const css = compiler.build([...new Set(classes)])
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, , body]) => body?.includes(needle))
    .map(([, sel]) => (sel ?? '').trim().replace(/::before$/, ''))
}

describe('List separators and contexts (#460)', () => {
  it('between two rows with an icon the line starts at the text, elsewhere at the padding', async () => {
    const root = await scope(() => [
      h(List, () => [
        h(ListItem, { title: 'D:/Giochi', icon: Settings }),
        h(ListItem, { title: 'C:/ROM', icon: Settings }),
        h(ListItem, { title: 'Senza icona' }),
        h(ListItem, { title: 'Di nuovo con icona', icon: Settings }),
      ]),
    ])
    const rows = [...root.querySelectorAll('[data-slot="ed-item"]')]
    const selectors = await selectorsFor(root, '--d-item-rule')
    expect(selectors).toHaveLength(1)
    const indented = rows.map(r => r.matches(selectors[0] ?? ''))
    expect(indented).toEqual([false, true, false, false])
  })

  // happy-dom has no layout: the rule that keeps a list from being squashed in a flex column.
  it('never shrinks below its rows, whatever its parent', async () => {
    const root = await scope(() => [h(List, () => [h(ListItem, { title: 'A' })])])
    const list = root.querySelector('[data-slot="ed-list"]')!
    const selectors = await selectorsFor(root, 'min-height: fit-content')
    expect(selectors.some(s => list.matches(s))).toBe(true)
  })

  it('in a Popover body the group goes edge to edge, elsewhere it keeps its ground', async () => {
    const root = await scope(() => [
      h('div', { 'data-slot': 'ed-popover__body' }, [h(List, () => [h(ListItem, { title: 'A' })])]),
      h(List, () => [h(ListItem, { title: 'B' })]),
    ])
    const lists = [...root.querySelectorAll('[data-slot="ed-list"]')]
    const selectors = (await selectorsFor(root, 'background-color: transparent')).filter(s =>
      s.includes('popover'),
    )
    expect(selectors).toHaveLength(1)
    expect(lists.map(l => l.matches(selectors[0] ?? ''))).toEqual([true, false])
  })
})

describe('List separators with setting rows (Ridisegno 07)', () => {
  it('a line before a row that follows a ListItem or a SettingRow, none before the first', async () => {
    const root = await scope(() => [
      h(List, () => [
        h(SettingRow, { title: 'Volume' }),
        h(ListItem, { title: 'Remap the buttons' }),
        h(SettingRow, { title: 'Language' }),
        h(SettingRow, { title: 'Theme' }),
      ]),
    ])
    const rows = [...root.querySelectorAll('[data-slot="ed-list"] > *')]
    const hidden = await selectorsFor(root, 'display: none')
    // The rule hides the line unless the row follows another: happy-dom cannot match a `:not()` of a
    // complex selector, so the selector inside it is matched (the row is lined where it matches).
    expect(hidden).toHaveLength(1)
    const lined = hidden[0]!.match(/:not\((.*)\)$/)![1]!
    expect(rows.map(r => r.matches(lined))).toEqual([false, true, true, true])
  })
})

describe('CheatItem and NoticeItem (Ridisegno 2 · 03)', () => {
  it('a cheat: its Switch named by its name, «…» says which cheat; both are stops', async () => {
    const on = ref(false)
    const more = vi.fn()
    const root = await scope(() => [
      h(List, () => [
        h(CheatItem, {
          title: 'Monete infinite',
          sub: 'GameShark · 2 righe',
          modelValue: on.value,
          'onUpdate:modelValue': (v: boolean) => (on.value = v),
          onMore: more,
        }),
      ]),
    ])
    const sw = root.querySelector<HTMLInputElement>('input[role="switch"]')!
    const name = document.getElementById(sw.getAttribute('aria-labelledby')!)!
    expect(name.textContent).toBe('Monete infinite')
    expect(sw.closest('[data-slot="ed-item__switch"]')).not.toBeNull()
    sw.click()
    await nextTick()
    expect(on.value).toBe(true)
    const dots = root.querySelector<HTMLElement>('[aria-haspopup="menu"]')!
    expect(dots.getAttribute('aria-label')).toBe('More actions: Monete infinite')
    dots.click()
    expect(more).toHaveBeenCalledTimes(1)
  })

  it('an unread notice: the dot, «Unread ·» before the time, check then × last, named by the notice', async () => {
    const read = vi.fn()
    const remove = vi.fn()
    const root = await scope(() => [
      h(List, () => [
        h(NoticeItem, {
          icon: Settings,
          title: 'Sincronizzazione completata',
          text: '1 file caricato su Google Drive.',
          time: '11:20',
          unread: true,
          onRead: read,
          onRemove: remove,
        }),
      ]),
    ])
    const row = root.querySelector<HTMLElement>('[data-item="notice"]')!
    expect(row.hasAttribute('data-unread')).toBe(true)
    expect(row.querySelector('[data-slot="ed-notice__time"]')!.textContent!.trim()).toBe(
      'Unread · 11:20',
    )
    const buttons = [...row.querySelectorAll<HTMLElement>('[data-slot="ed-notice__trail"] > *')]
    expect(buttons.map(b => b.getAttribute('aria-label'))).toEqual([
      'Mark as read: Sincronizzazione completata, 11:20',
      'Delete the notification: Sincronizzazione completata, 11:20',
    ])
    buttons[0]!.click()
    buttons[1]!.click()
    expect(read).toHaveBeenCalledTimes(1)
    expect(remove).toHaveBeenCalledTimes(1)
  })

  it('a notice’s buttons: the short words in their tooltips, the long names for a screen reader', () => {
    const w = track(
      mount(NoticeItem, { props: { icon: Settings, title: 'Novità', time: 'Ieri', unread: true } }),
    )
    const buttons = w.findAllComponents(Button)
    expect(buttons.map(b => b.props('label'))).toEqual(['Mark as read', 'Delete'])
    expect(buttons.map(b => b.attributes('aria-label'))).toEqual([
      'Mark as read: Novità, Ieri',
      'Delete the notification: Novità, Ieri',
    ])
  })

  it('↓ from a left-aligned control reaches each cheat before the next left-aligned one', async () => {
    const root = await scope(() => [
      h('button', { id: 'tab' }, 'Trucchi'),
      h(List, () => [
        h(CheatItem, { title: 'Monete infinite', noMore: true }),
        h(CheatItem, { title: 'Vite infinite', noMore: true }),
      ]),
      h('button', { id: 'add' }, 'Aggiungi un codice'),
    ])
    const tab = root.querySelector<HTMLElement>('#tab')!
    const add = root.querySelector<HTMLElement>('#add')!
    const [first, second] = [...root.querySelectorAll<HTMLElement>('input[role="switch"]')]
    place(tab, 0, 0)
    place(first!, 600, 60)
    place(second!, 600, 120)
    place(add, 0, 180)
    tab.focus()
    const steps = [
      ['down', first],
      ['down', second],
      ['down', add],
      ['up', second],
      ['up', first],
      ['up', tab],
    ] as const
    for (const [dir, next] of steps) {
      dispatchNav(dir)
      expect(document.activeElement).toBe(next)
    }
  })

  it('a cheat in game: no «…», the Switch the only stop', async () => {
    const root = await scope(() => [
      h(List, () => [h(CheatItem, { title: 'Monete infinite', noMore: true })]),
    ])
    expect(root.querySelector('[aria-haspopup="menu"]')).toBeNull()
    expect(root.querySelector('input[role="switch"]')).not.toBeNull()
  })

  it('a read notice: no «Unread», only ×', async () => {
    const root = await scope(() => [
      h(List, () => [h(NoticeItem, { icon: Settings, title: 'Novità', time: 'Ieri' })]),
    ])
    expect(root.querySelector('[data-slot="ed-notice__time"]')!.textContent!.trim()).toBe('Ieri')
    expect(root.querySelectorAll('[data-slot="ed-notice__trail"] > *')).toHaveLength(1)
  })

  it('ListItem `found` rings the row for 2 s', async () => {
    // Only the timers: `scope` waits for `Date.now()` to move.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const root = await scope(() => [
        h(List, () => [h(ListItem, { title: 'Lingua', found: true })]),
      ])
      const row = root.querySelector<HTMLElement>('[data-slot="ed-item"]')!
      expect(row.className).toContain('inset-ring-ink')
      vi.advanceTimersByTime(2000)
      await nextTick()
      expect(row.className).not.toContain('inset-ring-ink')
    } finally {
      vi.useRealTimers()
    }
  })
})
