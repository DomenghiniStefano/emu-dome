import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { RadioGroupItem } from 'reka-ui'
import { dispatchNav } from '@/nav'
import { key, place, scope, useNavHarness } from '@/design-system/components/navHarness'
import ChoiceCard from './ChoiceCard.vue'
import ChoiceGroup from './ChoiceGroup.vue'
import { ChoiceCardLayout } from './variants'

useNavHarness()

// Four choice cards in a ChoiceGroup, as a screen writes them (`as-child`), on a 2 × 2 grid:
// a b / c d.
async function group(disabled?: string) {
  const value = ref('b')
  const root = await scope(() => [
    h(
      ChoiceGroup,
      {
        modelValue: value.value,
        'onUpdate:modelValue': (v: unknown) => (value.value = String(v)),
      },
      () =>
        ['a', 'b', 'c', 'd'].map(v =>
          h(RadioGroupItem, { key: v, value: v, asChild: true, disabled: v === disabled }, () =>
            h(ChoiceCard, { title: v, layout: ChoiceCardLayout.Row }),
          ),
        ),
    ),
  ])
  const cards = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-card"][data-card="choice"]')]
  cards.forEach((c, i) => place(c, (i % 2) * 100, Math.floor(i / 2) * 100))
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

  it('the d-pad moves the focus over the grid and keeps the choice; A chooses', async () => {
    const { value, cards } = await group()
    cards[0]?.focus()
    dispatchNav('right')
    expect(document.activeElement).toBe(cards[1])
    dispatchNav('down')
    expect(document.activeElement).toBe(cards[3])
    expect(value.value).toBe('b')
    dispatchNav('confirm')
    await nextTick()
    expect(value.value).toBe('d')
  })

  it('the arrow keys move like the d-pad, without choosing', async () => {
    const { value, cards } = await group()
    cards[1]?.focus()
    key('ArrowDown')
    expect(document.activeElement).toBe(cards[3])
    key('ArrowLeft')
    expect(document.activeElement).toBe(cards[2])
    expect(value.value).toBe('b')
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

  it('Ridisegno 26: `checked` makes it a checkbox A toggles; under a group the group decides', async () => {
    const on = ref(false)
    const root = await scope(() => [
      h(ChoiceCard, { text: '12 nov', checked: on.value, onClick: () => (on.value = !on.value) }),
    ])
    const card = root.querySelector<HTMLElement>('[data-card="choice"]')!
    expect(card.getAttribute('role')).toBe('checkbox')
    expect(card.querySelector('[data-slot="ed-card__title"]')).toBeNull()
    dispatchNav('confirm')
    await nextTick()
    expect(card.getAttribute('aria-checked')).toBe('true')
    expect(card.getAttribute('data-state')).toBe('checked')
    const { cards } = await group()
    expect(cards[1]?.getAttribute('role')).toBe('radio')
  })
})
