import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { MoveHorizontal } from '@lucide/vue'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import { Kbd, KbdShape } from '@/design-system/components/kbd'
import { cn } from '@/design-system/lib/cn'
import ButtonBar from './ButtonBar.vue'
import { BUTTON_HINT, ButtonBarForm, buttonBarVariants } from './variants'
import ButtonHint from './ButtonHint.vue'

useNavHarness()

const bar = (props: Record<string, unknown> = {}) =>
  h(ButtonBar, { label: 'Keys', ...props }, () => [
    h(ButtonHint, () => [h(Kbd, { shape: KbdShape.Face }, () => 'A'), 'Open']),
    h(ButtonHint, () => [
      h(Kbd, { shape: KbdShape.Dpad, icon: MoveHorizontal, label: 'D-pad left and right' }),
      'Change',
    ]),
  ])

describe('ButtonBar', () => {
  it('never takes the focus: the steps stay on the screen’s controls', async () => {
    const root = await scope(() => [h('button', 'Play'), bar()])
    const play = root.querySelector('button')!
    place(play, 0, 0)
    place(root.querySelector('[data-slot="ed-hints"]')!, 0, 100)
    play.focus()
    dispatchNav('down')
    expect(document.activeElement).toBe(play)
    expect(
      root.querySelectorAll('[data-slot="ed-hints"] [tabindex], [data-slot="ed-hints"] button'),
    ).toHaveLength(0)
  })

  it('a named group, not announced at each change; the keys read with their words', async () => {
    const root = await scope(() => [bar()])
    const group = root.querySelector('[data-slot="ed-hints"]')!
    expect(group.getAttribute('role')).toBe('group')
    expect(group.getAttribute('aria-label')).toBe('Keys')
    expect(group.hasAttribute('aria-live')).toBe(false)
    expect([...group.querySelectorAll('[data-slot="ed-hint"]')].map(e => e.textContent)).toEqual([
      'AOpen',
      'D-pad left and rightChange',
    ])
  })

  it('over a veil it says so to its hints', async () => {
    const root = await scope(() => [bar({ onScrim: true }), bar()])
    const [over, plain] = root.querySelectorAll('[data-slot="ed-hints"]')
    expect(over!.hasAttribute('data-on-scrim')).toBe(true)
    expect(plain!.hasAttribute('data-on-scrim')).toBe(false)
  })

  it('over a veil the Overlay keeps its place and layer; the other forms rise above the veil', () => {
    const overlay = cn(buttonBarVariants({ form: ButtonBarForm.Overlay, onScrim: true })).split(' ')
    expect(overlay).toEqual(expect.arrayContaining(['absolute', 'z-toast']))
    expect(overlay).not.toContain('relative')
    expect(overlay).not.toContain('z-hints-scrim')
    const bar = cn(buttonBarVariants({ form: ButtonBarForm.Bar, onScrim: true })).split(' ')
    expect(bar).toEqual(expect.arrayContaining(['relative', 'z-hints-scrim']))
    // The words go to `ink` over the veil.
    expect(BUTTON_HINT.split(' ')).toContain('in-data-[on-scrim]:text-ink')
  })
})
