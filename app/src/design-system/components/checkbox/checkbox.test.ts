import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { key, place, scope, useNavHarness } from '@/design-system/components/navHarness'
import Checkbox from './Checkbox.vue'

useNavHarness()

describe('Checkbox', () => {
  it('nav.ts moves between rows and A toggles the focused one', async () => {
    const a = ref(true)
    const b = ref(false)
    const root = await scope(() => [
      h(
        Checkbox,
        { modelValue: a.value, 'onUpdate:modelValue': (v: boolean) => (a.value = v) },
        () => 'Favourites',
      ),
      h(
        Checkbox,
        { modelValue: b.value, 'onUpdate:modelValue': (v: boolean) => (b.value = v) },
        () => 'Never played',
      ),
    ])
    const [one, two] = root.querySelectorAll<HTMLInputElement>('input')
    place(one!, 0, 0)
    place(two!, 0, 20)
    expect(document.activeElement).toBe(one)
    dispatchNav('down')
    expect(document.activeElement).toBe(two)
    dispatchNav('confirm')
    await nextTick()
    expect(b.value).toBe(true)
    expect(two!.closest('label')!.dataset.state).toBe('on')
    key('ArrowUp')
    expect(document.activeElement).toBe(one)
    expect(a.value).toBe(true)
  })

  it('the words name it; mixed shows the dash and says so', async () => {
    const root = await scope(() => [h(Checkbox, { mixed: true }, () => 'All consoles')])
    const input = root.querySelector('input')!
    expect(input.closest('label')!.textContent).toContain('All consoles')
    expect(input.getAttribute('aria-checked')).toBe('mixed')
    expect(input.indeterminate).toBe(true)
    expect(input.closest('label')!.dataset.state).toBe('mixed')
  })

  it('unavailable: native disabled, skipped by the steps', async () => {
    const root = await scope(() => [
      h(Checkbox, { disabled: true }, () => 'Sync'),
      h('button', 'After'),
    ])
    expect(root.querySelector('input')!.disabled).toBe(true)
    expect(document.activeElement).toBe(root.querySelector('button'))
  })
})
