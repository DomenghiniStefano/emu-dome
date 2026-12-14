import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { Settings } from '@lucide/vue'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import List from './List.vue'
import ListItem from './ListItem.vue'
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
    const rows = [...root.querySelectorAll<HTMLElement>('[data-slot="item"]')]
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
    const rows = [...root.querySelectorAll<HTMLElement>('[data-slot="item"]')]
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
      h(ListItem, { title: 'Cosa sincronizzare', trail: ListItemTrail.Jump, section: 'Cloud' }),
      h(ListItem, { title: 'Account Google', trail: ListItemTrail.Page }),
    ])
    const [jump, page] = [...root.querySelectorAll<HTMLElement>('[data-slot="item"]')]
    expect(jump?.textContent).toBe('Cosa sincronizzareCloud')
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
          trail: () => h('button', '...'),
        },
      ),
    ])
    const row = root.querySelector('[data-slot="item"]')
    expect(row?.tagName).toBe('DIV')
    expect(row?.hasAttribute('tabindex')).toBe(false)
    // A native listener: Vue drops an event stamped before its handler was attached, which a
    // click in the same millisecond as the mount can be in happy-dom.
    const own = root.querySelector('button')
    own?.addEventListener('click', more)
    own?.focus()
    dispatchNav('confirm')
    expect(more).toHaveBeenCalledTimes(1)
  })
})
