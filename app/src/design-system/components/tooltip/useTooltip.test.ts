import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { TOOLTIP_DELAY_MS, tooltipDensity, useTooltip } from './useTooltip'

// A button driven by useTooltip, its open state in `data-open`.
const Host = defineComponent({
  setup() {
    const tip = useTooltip()
    const listeners = Object.fromEntries(
      Object.entries(tip.on).map(([name, fn]) => [
        `on${name[0]!.toUpperCase()}${name.slice(1)}`,
        fn,
      ]),
    )
    return () => h('button', { ...listeners, 'data-open': String(tip.open.value) })
  },
})

let w: VueWrapper | null = null
function host(parent: HTMLElement = document.body): HTMLButtonElement {
  w = mount(Host, { attachTo: parent })
  return w.element as HTMLButtonElement
}
const isOpen = (el: HTMLElement) => el.dataset.open === 'true'
const pointer = (el: HTMLElement, type: string, pointerType = 'mouse') =>
  el.dispatchEvent(new PointerEvent(type, { pointerType, bubbles: true }))
const wait = async (ms: number) => {
  vi.advanceTimersByTime(ms)
  await w?.vm.$nextTick()
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  w?.unmount()
  w = null
  vi.useRealTimers()
  delete document.documentElement.dataset.nav
  document.body.innerHTML = ''
})

describe('useTooltip', () => {
  it('opens after a pointer rests for the delay, and closes when it leaves', async () => {
    const el = host()
    pointer(el, 'pointerenter')
    await wait(TOOLTIP_DELAY_MS - 1)
    expect(isOpen(el)).toBe(false)
    await wait(1)
    expect(isOpen(el)).toBe(true)
    pointer(el, 'pointerleave')
    await wait(0)
    expect(isOpen(el)).toBe(false)
  })

  it('opens after the same delay on the focus ring, and closes at once on blur', async () => {
    document.documentElement.dataset.nav = ''
    const el = host()
    el.focus()
    await wait(TOOLTIP_DELAY_MS - 1)
    expect(isOpen(el)).toBe(false)
    await wait(1)
    expect(isOpen(el)).toBe(true)
    el.blur()
    await wait(0)
    expect(isOpen(el)).toBe(false)
  })

  it('a press, and the focus that follows it, keep it closed', async () => {
    document.documentElement.dataset.nav = ''
    const el = host()
    pointer(el, 'pointerdown')
    el.focus()
    await wait(TOOLTIP_DELAY_MS)
    expect(isOpen(el)).toBe(false)
  })

  it('Esc closes it', async () => {
    const el = host()
    pointer(el, 'pointerenter')
    await wait(TOOLTIP_DELAY_MS)
    expect(isOpen(el)).toBe(true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wait(0)
    expect(isOpen(el)).toBe(false)
  })

  it('never opens in the touch density, nor for a finger', async () => {
    const phone = document.createElement('div')
    phone.dataset.density = 'touch'
    document.body.append(phone)
    const el = host(phone)
    pointer(el, 'pointerenter')
    await wait(TOOLTIP_DELAY_MS)
    expect(isOpen(el)).toBe(false)
    w?.unmount()
    const desk = host()
    pointer(desk, 'pointerenter', 'touch')
    await wait(TOOLTIP_DELAY_MS)
    expect(isOpen(desk)).toBe(false)
  })

  it('is the desktop only: not on the phone nor in TV', () => {
    document.body.innerHTML =
      '<div data-density="touch"><i id="t"></i></div><div data-layout="tv"><i id="v"></i></div><i id="d"></i>'
    expect(tooltipDensity(document.getElementById('t')!)).toBe(false)
    expect(tooltipDensity(document.getElementById('v')!)).toBe(false)
    expect(tooltipDensity(document.getElementById('d')!)).toBe(true)
  })
})
