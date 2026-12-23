import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/i18n'
import { KbdShape } from '@/design-system/components/kbd'
import KeyTable from './KeyTable.vue'
import type { KeyGroup } from './keyTableRows'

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
  // jsdom has no pointer capture.
  HTMLElement.prototype.setPointerCapture = () => {}
  SVGElement.prototype.setPointerCapture = () => {}
  Object.assign(window, { innerWidth: 1280, innerHeight: 720 })
})

const key = (id: string, shape: KbdShape = KbdShape.Key) => ({ id, label: id, shape })
const groups: KeyGroup[] = [
  {
    id: 'game',
    title: 'Game',
    rows: [
      { id: 'a', name: 'A', keys: [[key('X')]] },
      { id: 'select', name: 'Select', keys: [] },
    ],
  },
  {
    id: 'shortcuts',
    title: 'Shortcuts',
    rows: [
      { id: 'save', name: 'Quick save', keys: [[key('F1')]] },
      { id: 'load', name: 'Quick load', keys: [[key('L3', KbdShape.Shoulder), key('RB')]] },
    ],
  },
]
const placement = { x: 0.1, y: 0.1, w: 0.5, h: 0.5, collapsed: false }

function pointer(type: string, init: { x: number; y: number }) {
  return new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    pointerId: 1,
    clientX: init.x,
    clientY: init.y,
  })
}

describe('KeyTable', () => {
  it('lists its groups with their keys, two columns when wide', () => {
    const w = mount(KeyTable, {
      props: { title: 'Keyboard keys', groups, placement },
      global: { plugins: [i18n] },
    })
    expect(w.text()).toContain('Game')
    expect(w.text()).toContain('Shortcuts')
    expect(w.text()).toContain('Quick save')
    expect(w.text()).toContain('F1')
    expect(w.find('.grid-cols-2').exists()).toBe(true)
    w.unmount()
  })

  it('draws a combination as keys pressed together, no «+», and «None» for a button with no key', () => {
    const w = mount(KeyTable, {
      props: { title: 'Keyboard keys', groups, placement },
      global: { plugins: [i18n] },
    })
    const rows = w.findAll('[data-key-table] section > div')
    const load = rows.find(r => r.text().startsWith('Quick load'))!
    const together = load.findAll('[data-slot="ed-kbd-row"]')
    expect(together).toHaveLength(1)
    expect(together[0]!.findAll('kbd').map(k => k.text())).toEqual(['L3', 'RB'])
    expect(load.text()).not.toContain('+')
    const select = rows.find(r => r.text().startsWith('Select'))!
    expect(select.find('kbd').exists()).toBe(false)
    expect(select.text()).toContain('None')
    w.unmount()
  })

  it('one column when narrow', () => {
    const narrow = { ...placement, w: 0.25 }
    const w = mount(KeyTable, {
      props: { title: 'Keyboard keys', groups, placement: narrow },
      global: { plugins: [i18n] },
    })
    expect(w.find('.grid-cols-1').exists()).toBe(true)
    w.unmount()
  })

  it('collapses to its title bar and opens again, keeping where it is', async () => {
    const w = mount(KeyTable, {
      props: { title: 'Keyboard keys', groups, placement },
      global: { plugins: [i18n] },
    })
    await w.get('[aria-label="Collapse"]').trigger('click')
    expect(w.emitted('place')?.[0]).toEqual([{ ...placement, collapsed: true }])
    await w.setProps({ placement: { ...placement, collapsed: true } })
    expect(w.text()).not.toContain('Quick save')
    await w.get('[aria-label="Expand"]').trigger('click')
    expect(w.emitted('place')?.[1]).toEqual([placement])
    w.unmount()
  })

  it('the × asks to hide it', async () => {
    const w = mount(KeyTable, {
      props: { title: 'Keyboard keys', groups, placement },
      global: { plugins: [i18n] },
    })
    await w.get('[aria-label="Hide"]').trigger('click')
    expect(w.emitted('hide')).toHaveLength(1)
    w.unmount()
  })

  it('a drag of the title bar moves it and keeps the place once, at the end', () => {
    const w = mount(KeyTable, {
      props: { title: 'Keyboard keys', groups, placement },
      global: { plugins: [i18n] },
      attachTo: document.body,
    })
    const bar = w.get('header').element
    bar.dispatchEvent(pointer('pointerdown', { x: 200, y: 100 }))
    bar.dispatchEvent(pointer('pointermove', { x: 328, y: 172 }))
    expect(w.emitted('place')).toBeUndefined()
    bar.dispatchEvent(pointer('pointerup', { x: 328, y: 172 }))
    expect(w.emitted('place')).toHaveLength(1)
    const [p] = w.emitted('place')![0] as [typeof placement]
    expect(p.x).toBeCloseTo(0.2, 3)
    expect(p.y).toBeCloseTo(0.2, 3)
    expect(p.w).toBeCloseTo(0.5, 3)
    w.unmount()
  })

  it('a press on a button of the bar is not a drag', () => {
    const w = mount(KeyTable, {
      props: { title: 'Keyboard keys', groups, placement },
      global: { plugins: [i18n] },
      attachTo: document.body,
    })
    const hide = w.get('[aria-label="Hide"]').element
    hide.dispatchEvent(pointer('pointerdown', { x: 10, y: 10 }))
    hide.dispatchEvent(pointer('pointermove', { x: 90, y: 90 }))
    hide.dispatchEvent(pointer('pointerup', { x: 90, y: 90 }))
    expect(w.emitted('place')).toBeUndefined()
    w.unmount()
  })

  it('a drag of the corner resizes it, not past the window', () => {
    const w = mount(KeyTable, {
      props: { title: 'Keyboard keys', groups, placement },
      global: { plugins: [i18n] },
      attachTo: document.body,
    })
    const corner = w.get('[data-corner="se"]').element
    corner.dispatchEvent(pointer('pointerdown', { x: 700, y: 400 }))
    corner.dispatchEvent(pointer('pointermove', { x: 9000, y: 9000 }))
    corner.dispatchEvent(pointer('pointerup', { x: 9000, y: 9000 }))
    const [p] = w.emitted('place')![0] as [typeof placement]
    expect(p.x + p.w).toBeLessThanOrEqual(1)
    expect(p.y + p.h).toBeLessThanOrEqual(1)
    expect(p.x).toBeCloseTo(0.1, 3)
    w.unmount()
  })

  it('a drag of its top-left corner resizes it with the bottom-right corner in place', () => {
    const w = mount(KeyTable, {
      props: { title: 'Keyboard keys', groups, placement },
      global: { plugins: [i18n] },
      attachTo: document.body,
    })
    const corner = w.get('[data-corner="nw"]').element
    corner.dispatchEvent(pointer('pointerdown', { x: 100, y: 100 }))
    corner.dispatchEvent(pointer('pointermove', { x: 60, y: 80 }))
    corner.dispatchEvent(pointer('pointerup', { x: 60, y: 80 }))
    const [p] = w.emitted('place')![0] as [typeof placement]
    expect(p.x).toBeLessThan(placement.x)
    expect(p.y).toBeLessThan(placement.y)
    expect(p.x + p.w).toBeCloseTo(placement.x + placement.w, 3)
    expect(p.y + p.h).toBeCloseTo(placement.y + placement.h, 3)
    w.unmount()
  })

  it('a press on it does not reach the game underneath', () => {
    const w = mount(KeyTable, {
      props: { title: 'Keyboard keys', groups, placement },
      global: { plugins: [i18n] },
      attachTo: document.body,
    })
    const seen = vi.fn()
    window.addEventListener('pointerdown', seen)
    w.get('section').element.dispatchEvent(pointer('pointerdown', { x: 10, y: 10 }))
    window.removeEventListener('pointerdown', seen)
    expect(seen).not.toHaveBeenCalled()
    w.unmount()
  })
})
