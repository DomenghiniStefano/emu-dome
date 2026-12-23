import { describe, expect, it, vi } from 'vitest'
import { TOOLTIP_DELAY_MS } from '@/design-system/components/tooltip/useTooltip'
import { h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { RadioGroupItem } from 'reka-ui'
import { dispatchNav } from '@/nav'
import { ChoiceGroup } from '@/design-system/components/card'
import { key, place, scope, track, useNavHarness } from '@/design-system/components/navHarness'
import SlotTile from './SlotTile.vue'
import SlotTiles from './SlotTiles.vue'
import { SlotTileUse, SlotTilesForm } from './variants'

useNavHarness()

// The quick menu's row as a screen writes it: Automatico, Slot 1, Slot 2 (chosen), Slot 3 empty.
async function strip() {
  const value = ref('2')
  const root = await scope(() => [
    h(
      ChoiceGroup,
      {
        modelValue: value.value,
        'onUpdate:modelValue': (v: unknown) => (value.value = String(v)),
        asChild: true,
      },
      () =>
        h(SlotTiles, { form: SlotTilesForm.Strip }, () =>
          ['auto', '1', '2', '3'].map(v =>
            h(RadioGroupItem, { key: v, value: v, asChild: true }, () =>
              h(SlotTile, {
                use: SlotTileUse.Choice,
                name: v === 'auto' ? 'Automatico' : `Slot ${v}`,
                when: v === '3' ? undefined : 'Oggi, 18:32',
                empty: v === '3',
              }),
            ),
          ),
        ),
    ),
  ])
  const slots = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-slot"]')]
  slots.forEach((s, i) => place(s, i * 100, 0))
  return { value, slots }
}

describe('SlotTile', () => {
  it('in the quick menu it is a radio: the chosen slot is checked, A chooses the focused one', async () => {
    const { value, slots } = await strip()
    expect(slots[2]?.getAttribute('role')).toBe('radio')
    expect(slots[2]?.getAttribute('data-state')).toBe('checked')
    slots[0]?.focus()
    dispatchNav('confirm')
    await nextTick()
    expect(value.value).toBe('auto')
  })

  it('the d-pad and the arrows move along the row without choosing', async () => {
    const { value, slots } = await strip()
    slots[1]?.focus()
    dispatchNav('right')
    expect(document.activeElement).toBe(slots[2])
    key('ArrowRight')
    expect(document.activeElement).toBe(slots[3])
    expect(value.value).toBe('2')
  })

  it('an empty slot says «Empty» in place of when, and draws the well instead of a picture', () => {
    const w = track(mount(SlotTile, { props: { name: 'Slot 6', empty: true, when: 'Ieri' } }))
    expect(w.get('[data-slot="ed-slot__when"]').text()).toBe('Empty')
    expect(w.find('[data-slot="ed-slot__glyph"]').exists()).toBe(false)
  })

  it('a card is an article with its actions; a choice never shows actions', () => {
    const slots = { actions: () => h('button', 'Carica') }
    const card = track(mount(SlotTile, { props: { name: 'Slot 1', when: 'Oggi' }, slots }))
    expect(card.element.tagName).toBe('ARTICLE')
    expect(card.find('[data-slot="ed-slot__actions"]').exists()).toBe(true)
    const choice = track(
      mount(SlotTile, { props: { name: 'Slot 1', use: SlotTileUse.Choice }, slots }),
    )
    expect(choice.element.tagName).toBe('BUTTON')
    expect(choice.find('[data-slot="ed-slot__actions"]').exists()).toBe(false)
  })

  it('a warning is the triangle after when, its text the name: a stop in a card, none in a choice', () => {
    const props = { name: 'Slot 2', when: 'Oggi', warning: 'Potrebbe non caricarsi' }
    const choice = track(mount(SlotTile, { props: { ...props, use: SlotTileUse.Choice } }))
    const inChoice = choice.get('[data-slot="ed-slot__warning"]')
    expect(inChoice.element.tagName).toBe('SPAN')
    expect(inChoice.attributes('tabindex')).toBeUndefined()
    // The choice's accessible name holds it (its content), and no focusable sits inside it.
    expect(choice.text()).toContain('Potrebbe non caricarsi')
    expect(choice.find('[tabindex]').exists()).toBe(false)
    const card = track(mount(SlotTile, { props }))
    const inCard = card.get('[data-slot="ed-slot__warning"]')
    expect(inCard.attributes('tabindex')).toBe('0')
    expect(inCard.text()).toBe('Potrebbe non caricarsi')
    // On the same line as when, after it.
    expect(inCard.element.previousElementSibling?.getAttribute('data-slot')).toBe('ed-slot__when')
  })

  it('on the phone and in TV a card’s warning is no stop and no tap: no Tooltip shows there', async () => {
    const props = { name: 'Slot 2', warning: 'Potrebbe non caricarsi' }
    const html = document.documentElement
    for (const [attr, value] of [
      ['density', 'touch'],
      ['layout', 'tv'],
    ] as const) {
      html.dataset[attr] = value
      try {
        const card = track(mount(SlotTile, { props, attachTo: document.body }))
        await nextTick()
        const warning = card.get('[data-slot="ed-slot__warning"]')
        expect(warning.attributes('tabindex')).toBeUndefined()
        expect(warning.attributes('data-ring')).toBeUndefined()
        // Still named for a screen reader.
        expect(warning.text()).toBe('Potrebbe non caricarsi')
      } finally {
        delete html.dataset[attr]
      }
    }
  })

  it('a card’s warning becomes a stop again when the desktop comes back', async () => {
    const html = document.documentElement
    html.dataset.layout = 'tv'
    const card = track(
      mount(SlotTile, {
        props: { name: 'Slot 2', warning: 'Potrebbe non caricarsi' },
        attachTo: document.body,
      }),
    )
    await nextTick()
    expect(card.get('[data-slot="ed-slot__warning"]').attributes('tabindex')).toBeUndefined()
    delete html.dataset.layout
    // The observer answers in a microtask.
    await new Promise(r => setTimeout(r, 0))
    await nextTick()
    expect(card.get('[data-slot="ed-slot__warning"]').attributes('tabindex')).toBe('0')
  })

  it('a card’s warning shows its Tooltip to the keyboard and the controller, hides it on blur', async () => {
    vi.useFakeTimers()
    try {
      document.documentElement.dataset.nav = ''
      const card = track(
        mount(SlotTile, {
          props: { name: 'Slot 2', warning: 'Potrebbe non caricarsi' },
          attachTo: document.body,
        }),
      )
      const warning = card.get<HTMLElement>('[data-slot="ed-slot__warning"]')
      warning.element.focus()
      vi.advanceTimersByTime(TOOLTIP_DELAY_MS)
      await nextTick()
      expect(document.querySelector('[data-slot="ed-tooltip"]')?.textContent).toContain(
        'Potrebbe non caricarsi',
      )
      warning.element.blur()
      await nextTick()
      expect(document.querySelector('[data-slot="ed-tooltip"]')).toBeNull()
    } finally {
      delete document.documentElement.dataset.nav
      vi.useRealTimers()
    }
  })

  it('with no picture it draws the save glyph; with one, the picture', () => {
    const none = track(mount(SlotTile, { props: { name: 'Slot 1' } }))
    expect(none.find('[data-slot="ed-slot__glyph"]').exists()).toBe(true)
    const shot = track(
      mount(SlotTile, { props: { name: 'Slot 1' }, slots: { shot: () => h('img', { alt: '' }) } }),
    )
    expect(shot.find('[data-slot="ed-slot__glyph"]').exists()).toBe(false)
    expect(shot.find('img').exists()).toBe(true)
  })
})
