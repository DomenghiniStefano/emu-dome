import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { scope, useNavHarness } from '@/design-system/components/navHarness'
import Switch from './Switch.vue'

useNavHarness()

describe('Switch', () => {
  it('a switch named by its words; A turns it on and off', async () => {
    const on = ref(false)
    const root = await scope(() => [
      h(
        Switch,
        { modelValue: on.value, 'onUpdate:modelValue': (v: boolean) => (on.value = v) },
        () => 'Controller vibration',
      ),
    ])
    const input = root.querySelector('input')!
    expect(input.getAttribute('role')).toBe('switch')
    expect(input.closest('label')!.textContent).toContain('Controller vibration')
    expect(document.activeElement).toBe(input)
    dispatchNav('confirm')
    await nextTick()
    expect(on.value).toBe(true)
    expect(input.closest('label')!.dataset.state).toBe('on')
    dispatchNav('confirm')
    await nextTick()
    expect(on.value).toBe(false)
  })

  it('unavailable: native disabled, never reached', async () => {
    const root = await scope(() => [
      h(Switch, { disabled: true }, () => 'Cloud'),
      h('button', 'After'),
    ])
    expect(root.querySelector('input')!.disabled).toBe(true)
    expect(document.activeElement).toBe(root.querySelector('button'))
  })
})
