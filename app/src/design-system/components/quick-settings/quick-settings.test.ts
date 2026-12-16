import { describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { dispatchNav } from '@/nav'
import { key, place, scope, useNavHarness } from '@/design-system/components/navHarness'
import QuickSetting from './QuickSetting.vue'

useNavHarness()

// A tile, and a button to its left so a step that goes on to nav.ts has somewhere to land.
async function tile(props: Record<string, unknown>, tv = false) {
  const previous = vi.fn()
  const next = vi.fn()
  const root = await scope(() => [
    h('div', { 'data-layout': tv ? 'tv' : undefined }, [
      h('button', { id: 'before' }, 'before'),
      h(QuickSetting, {
        name: 'Smussatura',
        value: 'Morbida',
        ...props,
        onPrevious: previous,
        onNext: next,
      }),
    ]),
  ])
  const before = root.querySelector<HTMLElement>('#before')
  const arrows = [...root.querySelectorAll<HTMLElement>('[data-slot="ed-input__action"]')]
  if (before) place(before, 0, 0)
  arrows.forEach((a, i) => place(a, 100 + i * 100, 0))
  return { root, before, arrows, previous, next }
}

describe('QuickSetting', () => {
  it('names its arrows after the setting; at an end that arrow is unavailable', async () => {
    const { arrows, previous } = await tile({ first: true })
    expect(arrows[0]?.getAttribute('aria-label')).toBe('Previous value: Smussatura')
    expect(arrows[1]?.getAttribute('aria-label')).toBe('Next value: Smussatura')
    arrows[0]?.click()
    expect(previous).not.toHaveBeenCalled()
  })

  it('on the desktop the arrows are buttons: the controller confirms one to step', async () => {
    const { arrows, next } = await tile({})
    arrows[1]?.focus()
    dispatchNav('confirm')
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('in TV left and right step the value and keep the focus', async () => {
    const { arrows, previous, next } = await tile({}, true)
    arrows[1]?.focus()
    dispatchNav('left')
    expect(previous).toHaveBeenCalledTimes(1)
    key('ArrowRight')
    expect(next).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(arrows[1])
  })

  it('a held direction steps once in TV, and still moves along on the desktop', async () => {
    const tvTile = await tile({}, true)
    tvTile.arrows[1]?.focus()
    // A held direction repeats only after its delay: the mark is written by then.
    await nextTick()
    dispatchNav('right', { repeat: true })
    expect(tvTile.next).not.toHaveBeenCalled()
    const desk = await tile({})
    desk.arrows[0]?.focus()
    dispatchNav('right', { repeat: true })
    expect(document.activeElement).toBe(desk.arrows[1])
  })

  it('in TV the focused tile steps, not only the last one in the row', async () => {
    const first = vi.fn()
    const last = vi.fn()
    const root = await scope(() => [
      h('div', { 'data-layout': 'tv' }, [
        h(QuickSetting, { name: 'Dimensione', value: 'Adatta', onNext: first }),
        h(QuickSetting, { name: 'Smussatura', value: 'Morbida', onNext: last }),
      ]),
    ])
    root.querySelectorAll<HTMLElement>('[data-slot="ed-input__action"]')[1]?.focus()
    dispatchNav('right')
    expect(first).toHaveBeenCalledTimes(1)
    expect(last).not.toHaveBeenCalled()
  })

  it('in TV at the first value left goes on to nav.ts, which moves on', async () => {
    const { arrows, before, previous } = await tile({ first: true }, true)
    arrows[1]?.focus()
    // The keyboard's arrow, not only the controller's step: the unavailable ‹ is skipped.
    key('ArrowLeft')
    expect(previous).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(before)
  })

  it('locked: no arrows, the stepper described by the reason after the lock', async () => {
    const { root, arrows } = await tile({ locked: 'Non disponibile qui.' })
    expect(arrows).toHaveLength(0)
    const stepper = root.querySelector('[data-slot="ed-stepper"]')
    const origin = root.querySelector('[data-slot="ed-qset__origin"]')
    expect(stepper?.getAttribute('aria-describedby')).toBe(origin?.id)
    expect(origin?.textContent).toContain('Non disponibile qui.')
  })

  it('in trial the mark comes before where the value comes from', async () => {
    const { root } = await tile({ trial: true, origin: 'Solo questo gioco' })
    expect(root.querySelector('[data-slot="ed-qset__origin"]')?.textContent?.trim()).toBe(
      'On trial · Solo questo gioco',
    )
  })
})
