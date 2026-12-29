import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { mount } from '@vue/test-utils'
import { Play } from '@lucide/vue'
import { dispatchNav } from '@/nav'
import { Button } from '@/design-system/components/button'
import { ActionBar } from '@/design-system/components/action-bar'
import { scope, track, useNavHarness } from '@/design-system/components/navHarness'
import QuickMenu from './QuickMenu.vue'
import QuickMenuBase from './QuickMenuBase.vue'
import { QuickMenuForm } from './variants'

useNavHarness()

describe('QuickMenu', () => {
  it('is a modal dialog named «Quick menu», the side panel unless told otherwise', () => {
    const w = track(mount(QuickMenu))
    expect(w.attributes('role')).toBe('dialog')
    expect(w.attributes('aria-modal')).toBe('true')
    expect(w.attributes('aria-label')).toBe('Quick menu')
    expect(w.attributes('data-qm')).toBe(QuickMenuForm.Drawer)
    const inner = track(mount(QuickMenu, { props: { label: 'Quick menu: Cheats' } }))
    expect(inner.attributes('aria-label')).toBe('Quick menu: Cheats')
  })

  it('the Medium buttons inside take the veil over the game (the overlay surface)', () => {
    const w = track(
      mount(QuickMenu, {
        props: { form: QuickMenuForm.Sheet },
        slots: {
          default: () => h(QuickMenuBase, () => h(Button, { icon: Play }, () => 'Riprendi')),
        },
      }),
    )
    expect(w.attributes('data-surface')).toBe('overlay')
  })

  it('the action bar says its note over the buttons, which the controller reaches', async () => {
    const load = vi.fn()
    const root = await scope(() => [
      h(ActionBar, { note: '3 salvataggi scelti' }, () => [
        h(Button, { onClick: load }, () => 'Carica'),
        h(Button, () => 'Salva'),
      ]),
    ])
    expect(root.querySelector('[data-slot="ed-actionbar__note"]')?.textContent).toBe(
      '3 salvataggi scelti',
    )
    const first = root.querySelector<HTMLElement>('[data-slot="ed-btn"]')
    first?.focus()
    dispatchNav('confirm')
    expect(load).toHaveBeenCalledTimes(1)
  })
})
