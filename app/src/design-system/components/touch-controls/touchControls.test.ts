import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { scope, useNavHarness } from '@/design-system/components/navHarness'
import PadDpad from './PadDpad.vue'
import PadKey from './PadKey.vue'
import PadStick from './PadStick.vue'
import TouchPad from './TouchPad.vue'
import type { PadDirection } from './padShapes'
import { PadKeyKind, PadStyle } from './variants'

useNavHarness()

describe('TouchControls', () => {
  it('only the quick menu is named and in the Tab order; the playing keys are hidden from a screen reader', async () => {
    const root = await scope(() => [
      h(TouchPad, () => [
        h(PadKey, { kind: PadKeyKind.Shoulder }, () => 'L'),
        h(PadKey, { kind: PadKeyKind.Face, 'data-key': 'A' }, () => 'A'),
        h(PadKey, { kind: PadKeyKind.Menu }),
      ]),
    ])
    const keys = root.querySelectorAll<HTMLElement>('[data-slot="ed-pad__key"]')
    expect([...keys].map(k => k.getAttribute('aria-hidden'))).toEqual(['true', 'true', null])
    expect(keys[2]!.getAttribute('aria-label')).toBe('Quick menu')
    expect([...keys].map(k => k.getAttribute('tabindex'))).toEqual(['-1', '-1', null])
  })

  it('a held key, the held arms of the cross and the moved knob follow what the screen gives', async () => {
    const key = ref(false)
    const dirs = ref<PadDirection[]>([])
    const knob = ref<{ x: number; y: number } | undefined>()
    const root = await scope(() => [
      h(TouchPad, { padStyle: PadStyle.Outline }, () => [
        h(PadKey, { held: key.value }, () => 'A'),
        h(PadDpad, { held: dirs.value }),
        h(PadStick, { held: knob.value !== undefined, knob: knob.value }),
      ]),
    ])
    expect(root.querySelector('[data-slot="ed-pad"]')!.getAttribute('data-pad')).toBe('outline')
    const lit = () => root.querySelectorAll('[data-slot="ed-pad__dpad"] [data-held]').length
    expect(root.querySelector('[data-slot="ed-pad__key"]')!.hasAttribute('data-held')).toBe(false)
    expect(lit()).toBe(0)

    key.value = true
    dirs.value = ['up', 'right']
    knob.value = { x: 14, y: -10 }
    await nextTick()
    expect(root.querySelector('[data-slot="ed-pad__key"]')!.hasAttribute('data-held')).toBe(true)
    expect(lit()).toBe(2)
    expect(root.querySelector('[data-slot="ed-pad__stick"]')!.hasAttribute('data-held')).toBe(true)
    expect(root.querySelector<HTMLElement>('[data-slot="ed-pad__knob"]')!.style.transform).toBe(
      'translate(14px, -10px)',
    )

    knob.value = undefined
    await nextTick()
    expect(root.querySelector<HTMLElement>('[data-slot="ed-pad__knob"]')!.style.transform).toBe('')
  })
})
