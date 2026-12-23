import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import Chip from './Chip.vue'
import ChipRow from './ChipRow.vue'

useNavHarness()

describe('Chip', () => {
  it('toggles with A, never by the focus passing over it; on shows the tick', async () => {
    const gba = ref(false)
    const nds = ref(false)
    const root = await scope(() => [
      h(ChipRow, () => [
        h(
          Chip,
          {
            modelValue: gba.value,
            'onUpdate:modelValue': (v: boolean) => (gba.value = v),
            count: 42,
          },
          () => 'Game Boy Advance',
        ),
        h(
          Chip,
          { modelValue: nds.value, 'onUpdate:modelValue': (v: boolean) => (nds.value = v) },
          () => 'Nintendo DS',
        ),
      ]),
    ])
    const [one, two] = root.querySelectorAll<HTMLElement>('[data-slot="ed-chip"]')
    place(one!, 0, 0)
    place(two!, 40, 0)
    expect(document.activeElement).toBe(one)
    dispatchNav('right')
    expect(document.activeElement).toBe(two)
    expect(nds.value).toBe(false)
    dispatchNav('confirm')
    await nextTick()
    expect(nds.value).toBe(true)
    expect(two!.getAttribute('aria-pressed')).toBe('true')
    expect(two!.querySelector('svg')).not.toBeNull()
    dispatchNav('confirm')
    await nextTick()
    expect(nds.value).toBe(false)
    expect(one!.textContent).toBe('Game Boy Advance42')
  })

  it('unavailable: aria-disabled, skipped, a press does nothing', async () => {
    const on = ref(false)
    const root = await scope(() => [
      h(
        Chip,
        {
          modelValue: on.value,
          'onUpdate:modelValue': (v: boolean) => (on.value = v),
          disabled: true,
        },
        () => 'Nintendo 3DS',
      ),
      h('button', { id: 'after' }, 'After'),
    ])
    const chip = root.querySelector<HTMLElement>('[data-slot="ed-chip"]')!
    expect(chip.getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(root.querySelector('#after'))
    chip.click()
    await nextTick()
    expect(on.value).toBe(false)
  })
})
