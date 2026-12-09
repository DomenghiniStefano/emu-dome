import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { ConsoleId, InputDisplayState } from '@/emu'
import { i18n } from '@/i18n'
import {
  dragged,
  fitRect,
  resized,
  toRect,
  type Area,
} from '@/components/key-table/keyTableGeometry'
import InputDisplay from './InputDisplay.vue'
import { firstPlacement, limitsFor, MIN_WIDTH, PAD } from './inputDisplayBox'
import {
  consoleButtonsOf,
  drawnButtons,
  hasSticks,
  knobOffset,
  layoutFor,
  stickMoved,
} from './inputDisplayLayout'

// emu.ts (through i18n) builds its protocol URLs from Tauri's bridge when it loads: a stand-in.
vi.hoisted(() => {
  Object.assign(window, {
    __TAURI_INTERNALS__: {
      convertFileSrc: (path: string, protocol: string) => `${protocol}://${path}`,
    },
  })
})

beforeAll(() => {
  i18n.global.locale.value = 'en'
  HTMLElement.prototype.setPointerCapture = () => {}
  SVGElement.prototype.setPointerCapture = () => {}
  Object.assign(window, { innerWidth: 1280, innerHeight: 720 })
})

const CONSOLES: ConsoleId[] = ['gb', 'gbc', 'gba', 'nds', '3ds']
const area: Area = { width: 1280, height: 720 }
const IDLE: InputDisplayState = { buttons: [], left: { x: 0, y: 0 }, right: { x: 0, y: 0 } }

describe('the layouts', () => {
  it('draw every button of their console once, and none it does not have', () => {
    for (const console of CONSOLES) {
      const drawn = drawnButtons(layoutFor(console))
      expect([...drawn].sort(), console).toEqual([...consoleButtonsOf(console)].sort())
      expect(new Set(drawn).size, console).toBe(drawn.length)
    }
  })

  it('keep every part inside the drawing', () => {
    for (const console of CONSOLES) {
      const { width, height, parts } = layoutFor(console)
      for (const p of parts) {
        expect(p.x, console).toBeGreaterThan(0)
        expect(p.x, console).toBeLessThan(width)
        expect(p.y, console).toBeGreaterThan(0)
        expect(p.y, console).toBeLessThan(height)
      }
    }
  })

  it('give the 3DS its two sticks and no other console any', () => {
    expect(hasSticks(layoutFor('3ds'))).toBe(true)
    for (const console of CONSOLES.filter(c => c !== '3ds'))
      expect(hasSticks(layoutFor(console)), console).toBe(false)
  })

  it('light a stick past a few per cent, and keep its knob inside the ring', () => {
    expect(stickMoved({ x: 3, y: -4 })).toBe(false)
    expect(stickMoved({ x: 0, y: 40 })).toBe(true)
    expect(knobOffset({ x: 0, y: 0 })).toEqual([0, 0])
    const [x, y] = knobOffset({ x: 100, y: 100 })
    expect(Math.hypot(x, y)).toBeCloseTo(15, 5)
    const [left] = knobOffset({ x: -100, y: 0 })
    expect(left).toBeCloseTo(-15, 5)
  })
})

describe('the box', () => {
  it('keeps its console’s shape whatever the window or the user asks for', () => {
    for (const console of CONSOLES) {
      const limits = limitsFor(console)
      const aspect = limits.aspect!
      const r = fitRect({ left: 10, top: 10, width: 500, height: 40 }, area, false, limits)
      expect((r.height - 2 * PAD) * aspect + 2 * PAD).toBeCloseTo(r.width, 5)
      const small = fitRect({ left: 0, top: 0, width: 20, height: 20 }, area, false, limits)
      expect(small.width).toBe(MIN_WIDTH)
      expect(small.height).toBeCloseTo(2 * PAD + (MIN_WIDTH - 2 * PAD) / aspect, 5)
    }
  })

  it('opens the first time in the bottom-right corner, inside the window', () => {
    for (const console of CONSOLES) {
      const limits = limitsFor(console)
      const r = toRect(firstPlacement(area, limits), area, limits)
      expect(r.left + r.width).toBeLessThanOrEqual(area.width)
      expect(r.top + r.height).toBeLessThanOrEqual(area.height)
      expect(r.left).toBeGreaterThan(area.width / 2)
      expect(r.top).toBeGreaterThan(area.height / 2)
    }
  })

  it('a resize follows the larger move and stops at the window’s edges', () => {
    const limits = limitsFor('gba')
    const start = fitRect({ left: 100, top: 100, width: 300, height: 100 }, area, false, limits)
    const wider = resized(start, 40, 0, area, limits)
    expect(wider.width).toBeCloseTo(start.width + 40, 5)
    expect(wider.height).toBeGreaterThan(start.height)
    // A pull downwards alone grows it too, in proportion.
    const taller = resized(start, 0, 30, area, limits)
    expect(taller.width).toBeGreaterThan(start.width)
    // Never out of the window.
    const huge = resized(start, 5000, 5000, area, limits)
    expect(huge.left + huge.width).toBeLessThanOrEqual(area.width)
    expect(huge.top + huge.height).toBeLessThanOrEqual(area.height + 0.001)
  })

  it('a drag moves it and stops at the window edges, shape kept', () => {
    const limits = limitsFor('nds')
    const start = toRect(firstPlacement(area, limits), area, limits)
    const moved = dragged(start, 9999, 9999, area, false, limits)
    expect(moved.left + moved.width).toBeCloseTo(area.width, 5)
    expect(moved.width).toBeCloseTo(start.width, 5)
    expect(moved.height).toBeCloseTo(start.height, 5)
  })

  it('a window lower than the drawing makes the box smaller, never taller than the window', () => {
    const low: Area = { width: 1280, height: 200 }
    const limits = limitsFor('3ds')
    const r = toRect(firstPlacement(low, limits), low, limits)
    expect(r.top).toBeGreaterThanOrEqual(0)
    expect(r.top + r.height).toBeLessThanOrEqual(low.height + 0.001)
  })
})

describe('InputDisplay', () => {
  const placement = { x: 0.6, y: 0.5, w: 0.3, h: 0.3, collapsed: false }
  const mountFor = (console: ConsoleId, state: InputDisplayState) =>
    mount(InputDisplay, {
      props: { console, state, placement },
      global: { plugins: [i18n] },
    })

  it('draws every button of the console, none held', () => {
    for (const console of CONSOLES) {
      const w = mountFor(console, IDLE)
      for (const b of consoleButtonsOf(console).filter(
        b => !['up', 'down', 'left', 'right'].includes(b),
      ))
        expect(w.find(`[data-button="${b}"]`).exists(), `${console} ${b}`).toBe(true)
      expect(w.find('[data-dpad]').exists(), console).toBe(true)
      expect(w.findAll('[data-held="true"]')).toHaveLength(0)
      w.unmount()
    }
  })

  it('shows a held button as held and the rest as not, the d-pad’s arms too', () => {
    const w = mountFor('nds', { ...IDLE, buttons: ['a', 'l', 'start', 'up'] })
    for (const b of ['a', 'l', 'start'])
      expect(w.find(`[data-button="${b}"]`).attributes('data-held'), b).toBe('true')
    for (const b of ['b', 'x', 'y', 'r', 'select'])
      expect(w.find(`[data-button="${b}"]`).attributes('data-held'), b).toBe('false')
    expect(w.find('rect[data-button="up"]').exists()).toBe(true)
    expect(w.find('rect[data-button="down"]').exists()).toBe(false)
    w.unmount()
  })

  it('draws the 3DS sticks, the moved one lit', () => {
    const w = mountFor('3ds', { ...IDLE, left: { x: 60, y: 0 } })
    expect(w.find('[data-stick="left"]').attributes('data-moved')).toBe('true')
    expect(w.find('[data-stick="right"]').attributes('data-moved')).toBe('false')
    w.unmount()
    const nds = mountFor('nds', IDLE)
    expect(nds.find('[data-stick]').exists()).toBe(false)
    nds.unmount()
  })

  it('hides with its ×, and a press on it never reaches the game', async () => {
    const w = mountFor('gba', IDLE)
    await w.find('section button').trigger('click')
    expect(w.emitted('hide')).toHaveLength(1)
    const outer = vi.fn()
    document.body.addEventListener('pointerdown', outer)
    const section = mount(InputDisplay, {
      props: { console: 'gba', state: IDLE, placement },
      global: { plugins: [i18n] },
      attachTo: document.body,
    })
    section
      .find('section')
      .element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    expect(outer).not.toHaveBeenCalled()
    document.body.removeEventListener('pointerdown', outer)
    section.unmount()
    w.unmount()
  })

  it('is placed over the window by its box and keeps its drawing’s shape', () => {
    const w = mountFor('gba', IDLE)
    const style = w.find('section').attributes('style') ?? ''
    const width = Number(/width:\s*([\d.]+)px/.exec(style)?.[1])
    const height = Number(/height:\s*([\d.]+)px/.exec(style)?.[1])
    const { width: vw, height: vh } = layoutFor('gba')
    expect((height - 2 * PAD) * (vw / vh) + 2 * PAD).toBeCloseTo(width, 1)
    w.unmount()
  })
})
