import { describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { key, place, scope, useNavHarness } from '@/design-system/components/navHarness'
import Slider from './Slider.vue'

useNavHarness()

// happy-dom does not run Reka's slider keys: the value's step is checked in a real browser
// (scripts/headless/kit-nav.mjs). Here: the name, the value in words, and which steps it keeps.
describe('Slider', () => {
  it('a slider named by its label, the value in words beside it', async () => {
    const volume = ref(45)
    const root = await scope(() => [
      h('span', { id: 'vol' }, 'Volume'),
      h(Slider, {
        modelValue: volume.value,
        'onUpdate:modelValue': (v: number) => (volume.value = v),
        valueText: `${volume.value} %`,
        labelledby: 'vol',
      }),
    ])
    const thumb = root.querySelector<HTMLElement>('[role="slider"]')!
    expect(thumb.getAttribute('aria-labelledby')).toBe('vol')
    expect(thumb.getAttribute('aria-valuetext')).toBe('45 %')
    expect(thumb.getAttribute('aria-valuenow')).toBe('45')
    expect(root.querySelector('[data-slot="ed-slider__value"]')!.textContent).toBe('45 %')
  })

  it('left / right stay on the thumb; down leaves it', async () => {
    const root = await scope(() => [
      h(Slider, { modelValue: 50, valueText: '50 %' }),
      h('button', { id: 'below' }, 'Below'),
    ])
    const thumb = root.querySelector<HTMLElement>('[role="slider"]')!
    place(thumb, 0, 0)
    place(root.querySelector('#below')!, 0, 40)
    thumb.focus()
    const seen: string[] = []
    thumb.addEventListener('keydown', e => seen.push(e.key))
    dispatchNav('right')
    dispatchNav('left')
    expect(seen).toEqual(['ArrowRight', 'ArrowLeft'])
    expect(document.activeElement).toBe(thumb)
    dispatchNav('down')
    expect(document.activeElement).toBe(root.querySelector('#below'))
  })

  // The value's step on left / right is Reka's: checked in kit-nav.mjs (see the note above).
  it("the keyboard: left / right stay on it, down leaves it as the d-pad's, the value kept (#456)", async () => {
    const root = await scope(() => [
      h(Slider, { modelValue: 50, valueText: '50 %' }),
      h('button', { id: 'below' }, 'Below'),
    ])
    const thumb = root.querySelector<HTMLElement>('[role="slider"]')!
    const below = root.querySelector<HTMLElement>('#below')!
    place(thumb, 0, 0)
    place(below, 0, 40)
    thumb.focus()
    const focused: Element[] = []
    root.addEventListener('focusin', e => focused.push(e.target as Element))
    key('ArrowRight')
    key('ArrowLeft')
    await nextTick()
    expect(focused).toEqual([])
    expect(document.activeElement).toBe(thumb)
    key('ArrowDown')
    await nextTick()
    expect(thumb.getAttribute('aria-valuenow')).toBe('50')
    expect(focused).toEqual([below])
  })

  it('marks: one per step, from end to end', async () => {
    const root = await scope(() => [
      h(Slider, { modelValue: 2, min: 0, max: 8, step: 1, marks: true, valueText: '200 %' }),
    ])
    expect(root.querySelectorAll('[data-slot="ed-slider__ticks"] i')).toHaveLength(9)
  })

  it('unavailable: aria-disabled, out of reach', async () => {
    const root = await scope(() => [
      h(Slider, { modelValue: 50, valueText: '100 %', disabled: true }),
      h('button', 'After'),
    ])
    const thumb = root.querySelector('[role="slider"]')!
    expect(thumb.getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(root.querySelector('button'))
  })
})
