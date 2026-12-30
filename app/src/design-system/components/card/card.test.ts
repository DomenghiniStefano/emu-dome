import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { RadioGroupItem } from 'reka-ui'
import { dispatchNav } from '@/nav'
import { key, place, scope, useNavHarness } from '@/design-system/components/navHarness'
import ChoiceCard from './ChoiceCard.vue'
import ChoiceGroup from './ChoiceGroup.vue'
import { revealChosen } from './choices'
import { ChoiceCardLayout, ChoicesColumns } from './variants'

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

describe('ChoiceGroup columns (Ridisegno 2 · 03, ed-choices)', () => {
  async function choices(disabled?: string) {
    const value = ref('d')
    const root = await scope(() => [
      h(
        ChoiceGroup,
        {
          modelValue: value.value,
          columns: ChoicesColumns.Three,
          disabled: disabled === 'all',
          'onUpdate:modelValue': (v: unknown) => (value.value = String(v)),
        },
        () =>
          ['a', 'b', 'c', 'd'].map(v =>
            h(RadioGroupItem, { key: v, value: v, asChild: true }, () =>
              h(ChoiceCard, { title: v, text: 'desc', why: v === 'c' ? 'why' : undefined }),
            ),
          ),
      ),
    ])
    const strip = root.querySelector<HTMLElement>('[data-slot="ed-choices"]')!
    const cards = [...strip.querySelectorAll<HTMLElement>('[data-card="choice"]')]
    cards.forEach((c, i) => place(c, i * 100, 0))
    return { value, strip, cards }
  }

  it('is the strip, still a radio group: the d-pad moves, A chooses', async () => {
    const { value, strip, cards } = await choices()
    expect(strip.getAttribute('role')).toBe('radiogroup')
    expect(cards[3]?.getAttribute('data-state')).toBe('checked')
    cards[0]?.focus()
    dispatchNav('right')
    expect(document.activeElement).toBe(cards[1])
    expect(value.value).toBe('d')
    dispatchNav('confirm')
    await nextTick()
    expect(value.value).toBe('b')
  })

  it('chosen as the frames draw it: the ink edge in a strip in every theme, elsewhere only in Chiaro on `surface`', async () => {
    const { cards } = await choices()
    const classes = cards[3]!.className.split(' ')
    expect(classes).toEqual(
      expect.arrayContaining([
        'data-[state=checked]:bg-selected',
        'in-data-[slot=ed-choices]:data-[state=checked]:inset-ring-ink',
        'light:data-[state=checked]:inset-ring-ink',
        'light:not-in-data-[slot=ed-choices]:data-[state=checked]:bg-surface',
      ]),
    )
    // No edge on every chosen card (DS.md's wording): Scuro and Nero outside a strip have none.
    expect(classes).not.toContain('data-[state=checked]:inset-ring-ink')
  })

  it('the group forwards `disabled` to Reka: no card is chosen by a press', async () => {
    const { value, cards } = await choices('all')
    cards[0]?.click()
    expect(value.value).toBe('d')
  })

  it('the why of a card is its own line', async () => {
    const { cards } = await choices()
    expect(cards[2]?.querySelector('[data-slot="ed-card__why"]')?.textContent).toBe('why')
    expect(cards[1]?.querySelector('[data-slot="ed-card__why"]')).toBeNull()
  })

  it('name, description and reason in one column with no gap; with a reason the description fades, the reason does not', async () => {
    const { cards } = await choices()
    const texts = cards[2]!.querySelector<HTMLElement>('[data-slot="ed-choices__text"]')!
    expect(texts.className.split(' ')).toEqual(
      expect.arrayContaining(['flex', 'flex-col', 'min-w-0']),
    )
    expect(texts.className).not.toMatch(/\bgap-/)
    const fades = (el: Element | null | undefined) =>
      el?.className.includes('group-disabled/choice:opacity-disabled')
    expect(fades(cards[2]!.querySelector('[data-slot="ed-card__text"]'))).toBe(true)
    expect(fades(cards[2]!.querySelector('[data-slot="ed-card__why"]'))).toBe(false)
    expect(fades(cards[1]!.querySelector('[data-slot="ed-card__text"]'))).toBe(false)
  })
})

describe('revealChosen', () => {
  // A strip 300 wide with 16 of padding, cards 124 wide from x = 16.
  function strip(chosen: number, scrollWidth = 900) {
    const el = document.createElement('div')
    el.style.paddingLeft = '16px'
    Object.defineProperty(el, 'scrollWidth', { value: scrollWidth })
    Object.defineProperty(el, 'clientWidth', { value: 300 })
    el.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 0, width: 300, height: 100 })
    for (let i = 0; i < 6; i++) {
      const c = document.createElement('button')
      c.dataset.state = i === chosen ? 'checked' : 'unchecked'
      Object.defineProperty(c, 'offsetWidth', { value: 124 })
      c.getBoundingClientRect = () =>
        DOMRect.fromRect({ x: 16 + i * 132 - el.scrollLeft, y: 0, width: 124, height: 100 })
      el.append(c)
    }
    document.body.append(el)
    return el
  }

  it('scrolls a chosen card out of view to the strip start', () => {
    const el = strip(4)
    revealChosen(el)
    expect(el.scrollLeft).toBe(4 * 132)
  })

  it('leaves a strip alone when the chosen card shows, or nothing scrolls', () => {
    const shown = strip(1)
    revealChosen(shown)
    expect(shown.scrollLeft).toBe(0)
    const still = strip(4, 300)
    revealChosen(still)
    expect(still.scrollLeft).toBe(0)
  })
})
