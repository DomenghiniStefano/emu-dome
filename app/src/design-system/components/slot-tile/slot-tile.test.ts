import { describe, expect, it } from 'vitest'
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

  it('a choice keeps only phrasing content: its warning is a span, a card’s a paragraph', () => {
    const props = { name: 'Slot 2', warning: 'Potrebbe non caricarsi' }
    const choice = track(mount(SlotTile, { props: { ...props, use: SlotTileUse.Choice } }))
    expect(choice.find('p').exists()).toBe(false)
    expect(choice.find('[data-slot="ed-field__warning"]').element.tagName).toBe('SPAN')
    const card = track(mount(SlotTile, { props }))
    expect(card.find('[data-slot="ed-field__warning"]').element.tagName).toBe('P')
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
