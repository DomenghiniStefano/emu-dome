import { describe, expect, it } from 'vitest'
import { h, ref } from 'vue'
import { RadioGroupItem, RadioGroupRoot } from 'reka-ui'
import { dispatchNav } from '@/nav'
import { key, place, scope, useNavHarness } from '@/design-system/components/navHarness'
import ChoiceCard from './ChoiceCard.vue'
import { ChoiceCardLayout } from './variants'

useNavHarness()

// Three choice cards in Reka's radio group, as a screen writes them (`as-child`), side by side.
async function group(disabled?: string) {
  const value = ref('b')
  const root = await scope(() => [
    h(
      RadioGroupRoot,
      {
        modelValue: value.value,
        'onUpdate:modelValue': (v: unknown) => (value.value = String(v)),
        orientation: 'horizontal',
        loop: false,
      },
      () =>
        ['a', 'b', 'c'].map(v =>
          h(RadioGroupItem, { key: v, value: v, asChild: true, disabled: v === disabled }, () =>
            h(ChoiceCard, { title: v, layout: ChoiceCardLayout.Row }),
          ),
        ),
    ),
  ])
  const cards = [...root.querySelectorAll<HTMLElement>('[data-slot="card--choice"]')]
  cards.forEach((c, i) => place(c, i * 100, 0))
  return { value, cards }
}

describe('ChoiceCard', () => {
  it('is a radio: the chosen one is checked, and a confirm chooses the focused one', async () => {
    const { value, cards } = await group()
    expect(cards[1]?.getAttribute('role')).toBe('radio')
    expect(cards[1]?.getAttribute('data-state')).toBe('checked')
    cards[2]?.focus()
    dispatchNav('confirm')
    expect(value.value).toBe('c')
  })

  it('entering the group from outside lands on the chosen card, not the nearest', async () => {
    const { value, cards } = await group()
    const above = document.createElement('button')
    document.body.prepend(above)
    place(above, 0, -100)
    above.focus()
    key('ArrowDown')
    expect(document.activeElement).toBe(cards[1])
    expect(value.value).toBe('b')
  })

  it('unavailable: native disabled, not chosen by a press', async () => {
    const { value, cards } = await group('c')
    expect((cards[2] as HTMLButtonElement).disabled).toBe(true)
    cards[2]?.click()
    expect(value.value).toBe('b')
  })

  it('a row carries its whole name in title, a stack does not', async () => {
    const { cards } = await group()
    expect(cards[0]?.getAttribute('title')).toBe('a')
    const root = await scope(() => [h(ChoiceCard, { title: 'x' })])
    expect(root.querySelector('button')?.hasAttribute('title')).toBe(false)
  })
})
