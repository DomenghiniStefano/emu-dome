import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { key, place, scope, useNavHarness } from '@/design-system/components/navHarness'
import RadioGroup from './RadioGroup.vue'
import RadioGroupItem from './RadioGroupItem.vue'

useNavHarness()

async function latency() {
  const value = ref('balanced')
  const root = await scope(() => [
    h(
      RadioGroup,
      {
        label: 'Audio latency',
        modelValue: value.value,
        'onUpdate:modelValue': (v: string) => (value.value = v),
      },
      () => [
        h(RadioGroupItem, { value: 'low', hint: 'Answers sooner' }, () => 'Low'),
        h(RadioGroupItem, { value: 'balanced' }, () => 'Balanced'),
        h(RadioGroupItem, { value: 'safe', disabled: true }, () => 'Safe'),
      ],
    ),
  ])
  const radios = [...root.querySelectorAll<HTMLInputElement>('input')]
  radios.forEach((r, i) => place(r, 0, i * 20))
  return { value, root, radios }
}

describe('RadioGroup', () => {
  it('a named radiogroup; the chosen one is checked and drawn filled', async () => {
    const { root, radios } = await latency()
    const group = root.querySelector('[role="radiogroup"]')!
    expect(group.getAttribute('aria-label')).toBe('Audio latency')
    expect(radios[1]!.checked).toBe(true)
    expect(radios[1]!.closest('label')!.dataset.state).toBe('on')
    expect(new Set(radios.map(r => r.name)).size).toBe(1)
  })

  it('the steps move the focus without choosing; A chooses', async () => {
    const { value, radios } = await latency()
    radios[1]!.focus()
    dispatchNav('up')
    expect(document.activeElement).toBe(radios[0])
    expect(value.value).toBe('balanced')
    key('ArrowDown')
    expect(document.activeElement).toBe(radios[1])
    key('ArrowUp')
    dispatchNav('confirm')
    await nextTick()
    expect(value.value).toBe('low')
    expect(radios[0]!.closest('label')!.dataset.state).toBe('on')
  })

  it('an unavailable option is skipped', async () => {
    const { radios } = await latency()
    radios[1]!.focus()
    dispatchNav('down')
    expect(document.activeElement).toBe(radios[1])
  })
})
