import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { ArrowLeft } from '@lucide/vue'
import { dispatchNav } from '@/nav'
import { place, scope, useNavHarness } from '@/design-system/components/navHarness'
import { KbdShape } from '@/design-system/components/kbd'
import TesterCard from './TesterCard.vue'
import type { TesterKey, TesterPress } from './testerCard'

useNavHarness()
afterEach(() => vi.useRealTimers())

const KEYS: TesterKey[] = [
  { id: 'l', label: 'L', shape: KbdShape.Shoulder },
  { id: 'left', label: 'Left', shape: KbdShape.Dpad, icon: ArrowLeft },
  { id: 'a', label: 'A', shape: KbdShape.Face },
  { id: 'b', label: 'B', shape: KbdShape.Face },
]

const down = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>('[data-slot="ed-kbd"][data-down]')].map(k => k.textContent)
const status = (root: HTMLElement) =>
  root.querySelector<HTMLElement>('[data-slot="ed-tester__status"]')!.textContent
const announced = (root: HTMLElement) =>
  root.querySelector<HTMLElement>('[role="status"]')!.textContent

describe('TesterCard', () => {
  it('lights every held key and names the last press, «nothing» when it does nothing', async () => {
    const held = ref<string[]>([])
    const last = ref<TesterPress | undefined>()
    const root = await scope(() => [
      h(TesterCard, { keys: KEYS, held: held.value, last: last.value }),
    ])
    expect(down(root)).toEqual([])
    expect(status(root)).toBe('No button pressed')

    held.value = ['l', 'a']
    last.value = { button: 'A', action: 'B' }
    await nextTick()
    expect(down(root)).toEqual(['L', 'A'])
    expect(status(root)).toBe('Last button pressed: A · in the game: B')
    expect(
      [...root.querySelectorAll('[data-slot="ed-tester__status"] b')].map(b => b.textContent),
    ).toEqual(['A', 'B'])

    last.value = { button: 'L' }
    await nextTick()
    expect(status(root)).toBe('Last button pressed: L · in the game: nothing')
  })

  it('tells a screen reader the last press half a second after the presses stop, nothing at the mount', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const last = ref<TesterPress | undefined>()
    const root = await scope(() => [h(TesterCard, { keys: KEYS, held: [], last: last.value })])
    vi.advanceTimersByTime(1000)
    await nextTick()
    expect(announced(root)).toBe('')
    last.value = { button: 'A', action: 'B' }
    await nextTick()
    vi.advanceTimersByTime(300)
    last.value = { button: 'B', action: 'A' }
    await nextTick()
    vi.advanceTimersByTime(300)
    await nextTick()
    // The second press restarted the wait: nothing said for the first one.
    expect(announced(root)).not.toContain('A · in the game: B')
    vi.advanceTimersByTime(200)
    await nextTick()
    expect(announced(root)).toBe('Last button pressed: B · in the game: A')
  })

  it('with a controller, the line says which key ends the test', async () => {
    const root = await scope(() => [h(TesterCard, { keys: KEYS, held: [], exitKey: 'Home' })])
    const exit = root.querySelectorAll<HTMLElement>('[data-slot="ed-tester__status"]')[1]!
    expect(exit.textContent).toBe('Press Home to stop trying')
    expect(exit.querySelector('[data-slot="ed-kbd"]')!.textContent).toBe('Home')

    const without = await scope(() => [h(TesterCard, { keys: KEYS, held: [] })])
    expect(without.querySelectorAll('[data-slot="ed-tester__status"]')).toHaveLength(1)
  })

  it('with a mouse or a keyboard, the test ends when the focus leaves the card', async () => {
    let left = 0
    const root = await scope(() => [
      h(TesterCard, { keys: KEYS, held: [], onLeave: () => left++ }),
      h('button', 'Next'),
    ])
    const card = root.querySelector<HTMLElement>('[data-slot="ed-tester"]')!
    expect(document.activeElement).toBe(card)
    place(card, 0, 0)
    place(root.querySelector('button')!, 0, 50)
    dispatchNav('down')
    await nextTick()
    expect(document.activeElement).toBe(root.querySelector('button'))
    expect(left).toBe(1)
  })

  it('emits «enter» when the focus comes in and at a press, to start the test again', async () => {
    let entered = 0
    const root = await scope(() => [
      h(TesterCard, { keys: KEYS, held: [], onEnter: () => entered++ }),
    ])
    const card = root.querySelector<HTMLElement>('[data-slot="ed-tester"]')!
    card.focus()
    expect(entered).toBe(1)
    card.click()
    expect(entered).toBe(2)
  })
})
