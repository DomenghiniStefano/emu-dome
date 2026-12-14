import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { key, scope, useNavHarness } from '@/design-system/components/navHarness'
import { Kbd } from '@/design-system/components/kbd'
import CaptureField from './CaptureField.vue'

useNavHarness()

const texts = { listeningText: 'Press a key', emptyText: 'No key' }

describe('CaptureField', () => {
  it('A starts listening; listening it shows the prompt and the seconds; Esc cancels', async () => {
    const listening = ref(false)
    const root = await scope(() => [
      h(
        CaptureField,
        {
          ...texts,
          listening: listening.value,
          countdown: 5,
          onStart: () => (listening.value = true),
          onCancel: () => (listening.value = false),
        },
        () => h(Kbd, () => 'F1'),
      ),
    ])
    const field = root.querySelector<HTMLElement>('[data-slot="capture"]')!
    expect(field.textContent).toBe('F1')
    dispatchNav('confirm')
    await nextTick()
    expect(listening.value).toBe(true)
    expect(field.textContent).toContain('Press a key')
    expect(field.querySelector('[data-slot="capture__count"]')!.textContent!.trim()).toBe('5')
    key('Escape')
    await nextTick()
    expect(listening.value).toBe(false)
    expect(field.textContent).toBe('F1')
  })

  it('no key: the empty text; Esc while not listening does nothing here', async () => {
    let cancelled = 0
    const root = await scope(() => [h(CaptureField, { ...texts, onCancel: () => cancelled++ })])
    expect(root.textContent).toBe('No key')
    key('Escape')
    expect(cancelled).toBe(0)
  })
})
