import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import SaveConflict from './SaveConflict.vue'
import SaveConflictSide from './SaveConflictSide.vue'

useNavHarness()

const facts = [
  { label: 'Salvato', value: 'Ieri, 16:40' },
  { label: 'Tempo di gioco', value: '—' },
]

describe('SaveConflict', () => {
  it('each «Keep this one» says which side, and the controller keeps the one it confirms', async () => {
    const keep = vi.fn()
    const root = await scope(() => [
      h(SaveConflict, () => [
        h(SaveConflictSide, { name: 'Questo computer', facts, onKeep: () => keep('here') }),
        h(SaveConflictSide, {
          name: 'Telefono di Giulia',
          newest: true,
          facts,
          onKeep: () => keep('there'),
        }),
      ]),
    ])
    const buttons = [...root.querySelectorAll<HTMLElement>('button')]
    buttons.forEach((b, i) => place(b, i * 100, 0))
    expect(buttons.map(b => b.getAttribute('aria-label'))).toEqual([
      'Keep this one: Questo computer',
      'Keep this one: Telefono di Giulia',
    ])
    buttons[0]?.focus()
    dispatchNav('right')
    dispatchNav('confirm')
    expect(keep).toHaveBeenCalledWith('there')
    expect(root.querySelectorAll('[data-slot="ed-badge"]')).toHaveLength(1)
  })
})
