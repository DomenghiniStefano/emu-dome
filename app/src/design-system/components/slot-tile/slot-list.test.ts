import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { ChoiceGroup } from '@/design-system/components/card'
import { scope, useNavHarness } from '@/design-system/components/navHarness'
import SlotCell from './SlotCell.vue'
import SlotList from './SlotList.vue'
import SlotRow from './SlotRow.vue'
import SlotStrip from './SlotStrip.vue'
import SlotTag from './SlotTag.vue'
import { flipFrom, slotHidden, slotsMore } from './slotList'
import { SLOT_MOVE, SLOT_MOVE_MS, SlotListForm, SlotTagKind } from './variants'

useNavHarness()

interface Slot {
  id: string
  name: string
  when?: string
}
const slots = (n: number): Slot[] =>
  Array.from({ length: n }, (_, i) => ({
    id: String(i),
    name: `Slot ${i}`,
    when: `Oggi, 1${i}:00`,
  }))

const rows = (root: HTMLElement) => [
  ...root.querySelectorAll<HTMLElement>('[data-slot=ed-slotrow]'),
]

async function gameList(n: number) {
  const play = vi.fn()
  const open = vi.fn()
  const root = await scope(() => [
    h(
      SlotList<Slot>,
      {
        items: slots(n),
        itemKey: (s: Slot) => s.id,
        form: SlotListForm.Game,
        labelledby: 'saves',
        moreLabel: (k: number) => `Mostra altri ${k} salvataggi rapidi`,
      },
      {
        row: ({ item, hidden }: { item: Slot; hidden: boolean }) =>
          h(SlotRow, {
            name: item.name,
            when: item.when,
            hidden,
            onOpen: () => open(item.id),
            onPlay: () => play(item.id),
          }),
      },
    ),
  ])
  return { root, play, open }
}

describe('SlotList, the game form', () => {
  afterEach(() => delete document.documentElement.dataset.layout)

  it('pure parts: hidden past 3 while closed, the count behind the button, the FLIP offset', () => {
    expect(slotHidden(SlotListForm.Game, false, 3)).toBe(true)
    expect(slotHidden(SlotListForm.Game, true, 3)).toBe(false)
    expect(slotHidden(SlotListForm.Menu, false, 5)).toBe(false)
    expect(slotsMore(SlotListForm.Game, 3)).toBe(0)
    expect(slotsMore(SlotListForm.Game, 5)).toBe(2)
    expect(flipFrom(new DOMRect(0, 120, 10, 10), new DOMRect(0, 0, 10, 10))).toEqual({
      x: 0,
      y: 120,
    })
    expect(flipFrom(new DOMRect(0, 0, 10, 10), new DOMRect(0, 0, 10, 10))).toBeUndefined()
    expect(flipFrom(undefined, new DOMRect())).toBeUndefined()
  })

  it('a list of rows, each a button «Open …» then ▷ «Play from here»; the 3 newest shown', async () => {
    const { root, play, open } = await gameList(5)
    const list = root.querySelector('[data-slot=ed-slotlist]')!
    expect(list.getAttribute('role')).toBe('list')
    expect(list.getAttribute('aria-labelledby')).toBe('saves')
    const all = rows(root)
    expect(all.map(r => r.hidden)).toEqual([false, false, false, true, true])
    // The row's grid would win over the bare attribute: the class hides it.
    expect(all.map(r => r.classList.contains('hidden'))).toEqual([false, false, false, true, true])
    expect(all[0]!.getAttribute('role')).toBe('listitem')
    const hit = all[1]!.querySelector<HTMLButtonElement>('[data-slot=ed-slotrow__hit]')!
    expect(hit.getAttribute('aria-label')).toBe('Open Slot 1, Oggi, 11:00')
    hit.click()
    expect(open).toHaveBeenCalledWith('1')
    all[1]!.querySelector<HTMLButtonElement>('[aria-label="Play from here: Slot 1"]')!.click()
    expect(play).toHaveBeenCalledWith('1')
  })

  it('«Show 2 more» opens the rest and becomes «Show less»; one more says so; 3 or fewer: none', async () => {
    const { root } = await gameList(5)
    const more = root.querySelector<HTMLButtonElement>('[data-slot=ed-slotlist__more]')!
    const list = root.querySelector('[data-slot=ed-slotlist]')!
    expect(more.textContent).toBe('Show 2 more')
    expect(more.getAttribute('aria-label')).toBe('Mostra altri 2 salvataggi rapidi')
    expect(more.getAttribute('aria-expanded')).toBe('false')
    expect(more.getAttribute('aria-controls')).toBe(list.id)
    more.click()
    await nextTick()
    expect(rows(root).every(r => !r.hidden)).toBe(true)
    expect(more.textContent).toBe('Show less')
    expect(more.getAttribute('aria-expanded')).toBe('true')
    document.body.innerHTML = ''
    const four = await gameList(4)
    expect(four.root.querySelector('[data-slot=ed-slotlist__more]')?.textContent).toBe(
      'Show one more',
    )
    document.body.innerHTML = ''
    const three = await gameList(3)
    expect(three.root.querySelector('[data-slot=ed-slotlist__more]')).toBeNull()
  })

  it('in TV, A on «Show more» takes the focus to the first slot it showed', async () => {
    document.documentElement.dataset.layout = 'tv'
    const { root } = await gameList(5)
    root.querySelector<HTMLButtonElement>('[data-slot=ed-slotlist__more]')!.focus()
    dispatchNav('confirm')
    await nextTick()
    await nextTick()
    expect(document.activeElement).toBe(rows(root)[3]!.querySelector('[data-slot=ed-slotrow__hit]'))
  })
})

describe('SlotList, the quick menu', () => {
  afterEach(() => vi.useRealTimers())

  async function menu(order: string[]) {
    const items = ref(order.map(id => ({ id, name: id === 'a' ? 'Automatico' : `Slot ${id}` })))
    const value = ref('1')
    const root = await scope(() => [
      h(
        ChoiceGroup,
        {
          modelValue: value.value,
          'onUpdate:modelValue': (v: unknown) => (value.value = String(v)),
          asChild: true,
        },
        () =>
          h(
            SlotList<{ id: string; name: string }>,
            { items: items.value, itemKey: (s: { id: string }) => s.id, compact: true },
            {
              row: ({ item }: { item: { id: string; name: string } }) =>
                h(
                  SlotRow,
                  { name: item.name, when: 'Oggi, 11:04', value: item.id },
                  item.id === '1'
                    ? { tags: () => h(SlotTag, { kind: SlotTagKind.Quick }, () => 'Quick') }
                    : {},
                ),
            },
          ),
      ),
    ])
    return { root, items, value }
  }

  it('each row a radio named by the slot and its time; A chooses; the chosen one shows its check', async () => {
    const { root, value } = await menu(['a', '1', '2'])
    expect(root.querySelector('[role=radiogroup]')?.getAttribute('data-slot-rows')).toBe('compact')
    const hits = [...root.querySelectorAll<HTMLElement>('[data-slot=ed-slotrow__hit]')]
    expect(hits[1]!.getAttribute('role')).toBe('radio')
    expect(hits[1]!.getAttribute('aria-label')).toBe('Slot 1, Oggi, 11:04')
    expect(hits[1]!.getAttribute('data-state')).toBe('checked')
    expect(rows(root)[1]!.querySelector('[data-slot=ed-slotrow__check]')).not.toBeNull()
    expect(rows(root)[1]!.querySelector('[data-slot=ed-tag]')?.textContent).toBe('Quick')
    hits[0]!.focus()
    dispatchNav('confirm')
    await nextTick()
    expect(value.value).toBe('a')
  })

  it('after a save the moved rows slide from where they were, and the list takes no taps for 280', async () => {
    const { root, items } = await menu(['a', '1', '2'])
    vi.useFakeTimers()
    // Each row 60 below the one before, wherever it is in the list now.
    for (const r of rows(root))
      vi.spyOn(r, 'getBoundingClientRect').mockImplementation(
        () => new DOMRect(0, [...r.parentElement!.children].indexOf(r) * 60, 10, 10),
      )
    const two = rows(root)[2]!
    items.value = [items.value[2]!, items.value[0]!, items.value[1]!]
    await nextTick()
    await nextTick()
    expect(rows(root)[0]).toBe(two)
    expect(two.classList.contains(SLOT_MOVE)).toBe(true)
    expect(two.style.getPropertyValue('--slot-from-y')).toBe('120px')
    // The radio group (ChoiceGroup as-child) is the list itself, its data-slot the group's.
    const list = root.querySelector('[role=radiogroup]')!
    await nextTick()
    expect(list.classList.contains('pointer-events-none')).toBe(true)
    vi.advanceTimersByTime(SLOT_MOVE_MS)
    await nextTick()
    expect(list.classList.contains('pointer-events-none')).toBe(false)
  })
})

describe('SlotStrip and SlotCell', () => {
  it('cells are radios, an empty one says «Free»; the last opens every slot', async () => {
    const open = vi.fn()
    const value = ref('1')
    const root = await scope(() => [
      h(ChoiceGroup, { modelValue: value.value, asChild: true }, () =>
        h(SlotStrip, () => [
          h(SlotCell, { name: 'Slot 1', when: 'Ieri', value: '1' }),
          h(SlotCell, { name: 'Slot 5', empty: true, value: '5' }),
          h(SlotCell, { more: true, onOpen: open }, () => 'Every slot'),
        ]),
      ),
    ])
    const cells = [...root.querySelectorAll<HTMLElement>('[data-slot=ed-slotcell]')]
    expect(cells[0]!.getAttribute('role')).toBe('radio')
    expect(cells[0]!.getAttribute('data-state')).toBe('checked')
    expect(cells[1]!.getAttribute('aria-label')).toBe('Slot 5, Free')
    expect(cells[1]!.querySelector('[data-slot=ed-slotcell__when]')?.textContent).toBe('Free')
    cells[2]!.click()
    expect(open).toHaveBeenCalledTimes(1)
  })
})
