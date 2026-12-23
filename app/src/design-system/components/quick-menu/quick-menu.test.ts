import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { mount } from '@vue/test-utils'
import { Play, Save, Upload } from '@lucide/vue'
import { dispatchNav } from '@/nav'
import { Button } from '@/design-system/components/button'
import { ActionBar } from '@/design-system/components/action-bar'
import { place, scope, track, useNavHarness } from '@/design-system/components/navHarness'
import QuickMenu from './QuickMenu.vue'
import QuickMenuActions from './QuickMenuActions.vue'
import QuickMenuFoot from './QuickMenuFoot.vue'
import QuickMenuLevel from './QuickMenuLevel.vue'
import QuickMenuSection from './QuickMenuSection.vue'
import QuickMenuTile from './QuickMenuTile.vue'

useNavHarness()

describe('QuickMenu', () => {
  it('is a modal dialog named «Quick menu», or by the game when it shows its name', () => {
    const plain = track(mount(QuickMenu))
    expect(plain.attributes('role')).toBe('dialog')
    expect(plain.attributes('aria-modal')).toBe('true')
    expect(plain.attributes('aria-label')).toBe('Quick menu')
    const named = track(mount(QuickMenu, { props: { title: 'Dual Screen Tales' } }))
    const id = named.attributes('aria-labelledby')
    expect(named.get(`[id="${id}"]`).text()).toBe('Dual Screen Tales')
    expect(named.attributes('aria-label')).toBeUndefined()
  })

  it('a section is named by its title, which the slot gets to name its group', () => {
    const w = track(
      mount(QuickMenuSection, {
        props: { title: 'Strumenti' },
        slots: { default: (p: { titleId: string }) => h('div', { 'aria-labelledby': p.titleId }) },
      }),
    )
    const id = w.attributes('aria-labelledby')
    expect(w.get(`[id="${id}"]`).text()).toBe('Strumenti')
    expect(w.get('div[aria-labelledby]').attributes('aria-labelledby')).toBe(id)
  })

  it('on a level, the controller reaches «Riprendi» and back, each saying what it does', async () => {
    const back = vi.fn()
    const resume = vi.fn()
    const root = await scope(() => [
      h(QuickMenuLevel, { title: 'Altro', onBack: back, onResume: resume }),
    ])
    const [link, play] = [...root.querySelectorAll<HTMLElement>('button')]
    if (link) place(link, 0, 0)
    if (play) place(play, 200, 0)
    expect(play?.getAttribute('aria-label')).toBe('Resume the game')
    link?.focus()
    dispatchNav('right')
    expect(document.activeElement).toBe(play)
    dispatchNav('confirm')
    expect(resume).toHaveBeenCalledTimes(1)
    play?.focus()
    dispatchNav('left')
    dispatchNav('confirm')
    expect(back).toHaveBeenCalledTimes(1)
  })

  it('the one High of the phone tiles is «Riprendi»; the others are Medium', () => {
    const w = track(
      mount(QuickMenuActions, {
        props: { tiles: true },
        slots: {
          default: () => [
            h(QuickMenuTile, { icon: Upload, label: 'Carica', note: 'Slot 1' }),
            h(QuickMenuTile, { icon: Save, label: 'Salva', note: 'Slot 1' }),
            h(QuickMenuTile, { icon: Play, label: 'Riprendi', high: true }),
          ],
        },
      }),
    )
    const emphases = w.findAll('[data-slot="ed-btn"]').map(b => b.attributes('data-emphasis'))
    expect(emphases).toEqual(['medium', 'medium', 'high'])
  })

  it('the Medium buttons inside take the veil over the game (the overlay surface)', () => {
    const w = track(
      mount(QuickMenu, {
        slots: { default: () => h(QuickMenuFoot, () => h(Button, () => 'Chiudi il gioco')) },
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
