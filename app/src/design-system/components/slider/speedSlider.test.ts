import { describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { dispatchNav } from '@/nav'
import { key, place, scope, useNavHarness } from '@/design-system/components/navHarness'
import SpeedSlider from './SpeedSlider.vue'
import { keyStop, nearestStop, stopAt } from './speed'

useNavHarness()

const SLOW = [
  { value: '0.25', label: '0,25×' },
  { value: '0.5', label: '0,5×' },
  { value: '0.75', label: '0,75×' },
]
const NORMAL = { value: '1', label: '1×' }
const FAST = [
  { value: '2', label: '2×' },
  { value: '3', label: '3×' },
  { value: '4', label: '4×' },
  { value: 'max', label: 'Massima', short: 'Max' },
]
const stops = { slowStops: SLOW, normal: NORMAL, fastStops: FAST }
const press = (el: Element, key: string) =>
  el.dispatchEvent(
    new KeyboardEvent('keydown', { key, code: key, bubbles: true, cancelable: true }),
  )

describe('SpeedSlider stops (pure)', () => {
  it('eight stops: three below 1×, 1× in the middle, four above', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(i => Math.round(stopAt(i, 3, 4) * 1000) / 1000)).toEqual([
      0, 16.667, 33.333, 50, 62.5, 75, 87.5, 100,
    ])
  })
  it('a press lands on the nearest stop within the knob’s side', () => {
    expect(nearestStop(10, 3, 4, 0, 7)).toBe(1)
    expect(nearestStop(58, 3, 4, 0, 7)).toBe(4)
    expect(nearestStop(58, 3, 4, 0, 2)).toBe(2)
    expect(nearestStop(20, 3, 4, 4, 7)).toBe(4)
  })
  it('keys step and stop at the ends', () => {
    expect(keyStop('ArrowRight', 7, 0, 7)).toBe(7)
    expect(keyStop('ArrowLeft', 4, 4, 7)).toBe(4)
    expect(keyStop('Home', 6, 4, 7)).toBe(4)
    expect(keyStop('End', 0, 0, 2)).toBe(2)
    expect(keyStop('a', 0, 0, 7)).toBeNull()
  })
})

describe('SpeedSlider (Ridisegno 2 · 03)', () => {
  it('one knob: named «Speed», «1×, Normal» read; the scale says Max, the head and reader Massima', async () => {
    const v = ref('1')
    const root = await scope(() => [
      h(SpeedSlider, {
        ...stops,
        modelValue: v.value,
        'onUpdate:modelValue': (x: string) => (v.value = x),
      }),
    ])
    const thumb = root.querySelector<HTMLElement>('[role="slider"]')!
    expect(thumb.getAttribute('aria-label')).toBe('Speed')
    expect(thumb.getAttribute('aria-valuetext')).toBe('1×, Normal')
    expect(root.querySelector('[data-slot="ed-speed__scale"]')!.textContent).toContain('Max')
    press(thumb, 'End')
    await nextTick()
    expect(thumb.getAttribute('aria-valuetext')).toBe('Massima')
    expect(root.querySelector('[data-slot="ed-speed__value"]')!.textContent).toBe('Massima')
  })

  it('keys move at once and write once, 600 ms after the last one', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const v = ref('1')
      const write = vi.fn((x: string) => (v.value = x))
      const root = await scope(() => [
        h(SpeedSlider, { ...stops, modelValue: v.value, 'onUpdate:modelValue': write }),
      ])
      const thumb = root.querySelector<HTMLElement>('[role="slider"]')!
      press(thumb, 'ArrowRight')
      vi.advanceTimersByTime(500)
      press(thumb, 'ArrowRight')
      await nextTick()
      expect(thumb.getAttribute('aria-valuetext')).toBe('3×, Fast')
      vi.advanceTimersByTime(599)
      expect(write).not.toHaveBeenCalled()
      vi.advanceTimersByTime(1)
      expect(write).toHaveBeenCalledTimes(1)
      expect(v.value).toBe('3')
    } finally {
      vi.useRealTimers()
    }
  })

  it('the range: a step on each knob within the wait writes both, each 600 ms after its own', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const slow = ref('0.5')
      const fast = ref('2')
      const root = await scope(() => [
        h(SpeedSlider, {
          ...stops,
          range: true,
          slow: slow.value,
          fast: fast.value,
          'onUpdate:slow': (x: string) => (slow.value = x),
          'onUpdate:fast': (x: string) => (fast.value = x),
        }),
      ])
      const [lo, hi] = [...root.querySelectorAll<HTMLElement>('[role="slider"]')]
      press(lo!, 'ArrowLeft')
      vi.advanceTimersByTime(300)
      press(hi!, 'ArrowRight')
      vi.advanceTimersByTime(300)
      expect(slow.value).toBe('0.25')
      expect(fast.value).toBe('2')
      vi.advanceTimersByTime(300)
      expect(fast.value).toBe('3')
    } finally {
      vi.useRealTimers()
    }
  })

  it('a step still waiting is written when the knob loses the focus, or when the slider goes away', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      const v = ref('1')
      const shown = ref(true)
      const root = await scope(() => [
        shown.value
          ? h(SpeedSlider, {
              ...stops,
              modelValue: v.value,
              'onUpdate:modelValue': (x: string) => (v.value = x),
            })
          : h('span'),
      ])
      let thumb = root.querySelector<HTMLElement>('[role="slider"]')!
      thumb.focus()
      press(thumb, 'ArrowRight')
      thumb.blur()
      expect(v.value).toBe('2')
      thumb = root.querySelector<HTMLElement>('[role="slider"]')!
      press(thumb, 'ArrowRight')
      shown.value = false
      await nextTick()
      expect(root.querySelector('[role="slider"]')).toBeNull()
      expect(v.value).toBe('3')
      vi.advanceTimersByTime(600)
      expect(v.value).toBe('3')
    } finally {
      vi.useRealTimers()
    }
  })

  it('a press on the band: the main button only, the browser’s default kept off, the knob focused', async () => {
    const v = ref('1')
    const root = await scope(() => [
      h(SpeedSlider, {
        ...stops,
        modelValue: v.value,
        'onUpdate:modelValue': (x: string) => (v.value = x),
      }),
    ])
    const track = root.querySelector<HTMLElement>('[data-slot="ed-speed__track"]')!
    const thumb = root.querySelector<HTMLElement>('[role="slider"]')!
    track.getBoundingClientRect = () => new DOMRect(0, 0, 200, 28)
    const right = new PointerEvent('pointerdown', {
      clientX: 190,
      button: 2,
      bubbles: true,
      cancelable: true,
    })
    track.dispatchEvent(right)
    track.dispatchEvent(new PointerEvent('pointerup', { clientX: 190, bubbles: true }))
    await nextTick()
    expect(right.defaultPrevented).toBe(false)
    expect(v.value).toBe('1')
    const main = new PointerEvent('pointerdown', { clientX: 120, bubbles: true, cancelable: true })
    track.dispatchEvent(main)
    expect(main.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(thumb)
  })

  it('at the last stop → leaves for what is beside it, ← still steps (controller and keyboard)', async () => {
    const v = ref('max')
    const root = await scope(() => [
      h(SpeedSlider, {
        ...stops,
        modelValue: v.value,
        'onUpdate:modelValue': (x: string) => (v.value = x),
      }),
      h('button', { id: 'beside' }, 'Beside'),
    ])
    const thumb = root.querySelector<HTMLElement>('[role="slider"]')!
    const beside = root.querySelector<HTMLElement>('#beside')!
    place(thumb, 0, 0)
    place(beside, 400, 0)
    thumb.focus()
    dispatchNav('right')
    expect(document.activeElement).toBe(beside)
    thumb.focus()
    key('ArrowRight')
    await nextTick()
    expect(document.activeElement).toBe(beside)
    thumb.focus()
    dispatchNav('left')
    await nextTick()
    expect(document.activeElement).toBe(thumb)
    expect(thumb.getAttribute('aria-valuetext')).toBe('4×, Fast')
    key('ArrowLeft')
    await nextTick()
    expect(document.activeElement).toBe(thumb)
    expect(thumb.getAttribute('aria-valuetext')).toBe('3×, Fast')
  })

  it('a held → that reaches the last stop stays there; a new press leaves', async () => {
    const v = ref('4')
    const root = await scope(() => [
      h(SpeedSlider, {
        ...stops,
        modelValue: v.value,
        'onUpdate:modelValue': (x: string) => (v.value = x),
      }),
      h('button', { id: 'beside' }, 'Beside'),
    ])
    const thumb = root.querySelector<HTMLElement>('[role="slider"]')!
    place(thumb, 0, 0)
    place(root.querySelector('#beside')!, 400, 0)
    thumb.focus()
    dispatchNav('right', { repeat: true })
    await nextTick()
    expect(thumb.getAttribute('aria-valuetext')).toBe('Massima')
    dispatchNav('right', { repeat: true })
    await nextTick()
    expect(document.activeElement).toBe(thumb)
    dispatchNav('right')
    expect(document.activeElement!.id).toBe('beside')
  })

  it('the controller’s ◀ ▶ step the knob (nav.ts hands them over)', async () => {
    const v = ref('1')
    const root = await scope(() => [
      h(SpeedSlider, {
        ...stops,
        modelValue: v.value,
        'onUpdate:modelValue': (x: string) => (v.value = x),
      }),
    ])
    const thumb = root.querySelector<HTMLElement>('[role="slider"]')!
    thumb.focus()
    dispatchNav('left')
    await nextTick()
    expect(document.activeElement).toBe(thumb)
    expect(thumb.getAttribute('aria-valuetext')).toBe('0,75×, Slow')
  })

  it('a press on the band goes to the nearest stop and is written at the release', async () => {
    const v = ref('1')
    const root = await scope(() => [
      h(SpeedSlider, {
        ...stops,
        modelValue: v.value,
        'onUpdate:modelValue': (x: string) => (v.value = x),
      }),
    ])
    const track = root.querySelector<HTMLElement>('[data-slot="ed-speed__track"]')!
    track.getBoundingClientRect = () => new DOMRect(0, 0, 200, 28)
    track.dispatchEvent(new PointerEvent('pointerdown', { clientX: 120, bubbles: true }))
    await nextTick()
    expect(v.value).toBe('1')
    track.dispatchEvent(new PointerEvent('pointerup', { clientX: 120, bubbles: true }))
    await nextTick()
    expect(v.value).toBe('2')
  })

  it('the range: two sliders named apart, each kept on its side of 1×', async () => {
    const slow = ref('0.5')
    const fast = ref('4')
    const root = await scope(() => [
      h(SpeedSlider, {
        ...stops,
        range: true,
        slow: slow.value,
        fast: fast.value,
        'onUpdate:slow': (x: string) => (slow.value = x),
        'onUpdate:fast': (x: string) => (fast.value = x),
      }),
    ])
    const [lo, hi] = [...root.querySelectorAll<HTMLElement>('[role="slider"]')]
    expect(lo!.getAttribute('aria-label')).toBe('Speed of Slow')
    expect(hi!.getAttribute('aria-label')).toBe('Speed of Fast')
    press(lo!, 'End')
    press(hi!, 'Home')
    await nextTick()
    expect(lo!.getAttribute('aria-valuetext')).toBe('Slow, 0,75×')
    expect(hi!.getAttribute('aria-valuetext')).toBe('Fast, 2×')
  })
})
