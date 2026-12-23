import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Button, ComboRow, ConsoleId } from '@/emu'
import { i18n } from '@/i18n'
import {
  BAR_HEIGHT,
  KEY_TABLE_LIMITS,
  MIN_HEIGHT,
  MIN_WIDTH,
  MIN_ZOOM,
  columnsFor,
  dragged,
  firstPlacement,
  fitRect,
  fitZoom,
  fitColumns,
  parsePlacement,
  resized,
  toPlacement,
  toRect,
  type Area,
} from './keyTableGeometry'
import { gameRows, keyboardGroups, padGroups, type KeyRow } from './keyTableRows'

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
})

const area: Area = { width: 1280, height: 720 }

describe('keyTableGeometry', () => {
  it('opens the first time at the top, in the middle', () => {
    const p = firstPlacement(area)
    const r = toRect(p, area)
    expect(p.collapsed).toBe(false)
    expect(r.left + r.width / 2).toBeCloseTo(area.width / 2, 0)
    expect(r.top).toBeLessThan(area.height / 10)
    expect(r.width).toBeGreaterThanOrEqual(MIN_WIDTH)
  })

  it('keeps a stored placement proportional to the window, and inside it', () => {
    const p = { x: 0.5, y: 0.5, w: 0.4, h: 0.4, collapsed: false }
    const big = toRect(p, { width: 2000, height: 1000 })
    expect(big).toEqual({ left: 1000, top: 500, width: 800, height: 400 })
    // A smaller window: the same fractions, pulled inside where they would hang out.
    const small = toRect({ ...p, x: 0.9, y: 0.95 }, { width: 800, height: 600 })
    expect(small.left + small.width).toBeLessThanOrEqual(800)
    expect(small.top + small.height).toBeLessThanOrEqual(600)
    expect(small.width).toBeGreaterThanOrEqual(MIN_WIDTH)
  })

  it('never goes under the minimum size, nor over a window smaller than it', () => {
    const tiny = fitRect({ left: 0, top: 0, width: 10, height: 10 }, area, false)
    expect([tiny.width, tiny.height]).toEqual([MIN_WIDTH, MIN_HEIGHT])
    const narrow = fitRect(
      { left: 0, top: 0, width: 600, height: 300 },
      { width: 200, height: 100 },
      false,
    )
    expect([narrow.width, narrow.height]).toEqual([200, 100])
  })

  it('a collapsed table only has to keep its title bar in the window', () => {
    const r = fitRect({ left: 10, top: 5000, width: 400, height: 300 }, area, true)
    expect(r.top).toBe(area.height - BAR_HEIGHT)
    const open = fitRect({ left: 10, top: 5000, width: 400, height: 300 }, area, false)
    expect(open.top).toBe(area.height - 300)
  })

  it('a drag moves it and stops at the window edges', () => {
    const start = { left: 100, top: 100, width: 400, height: 300 }
    expect(dragged(start, 50, -30, area, false)).toEqual({ ...start, left: 150, top: 70 })
    expect(dragged(start, -500, -500, area, false)).toMatchObject({ left: 0, top: 0 })
    expect(dragged(start, 5000, 5000, area, false)).toMatchObject({ left: 880, top: 420 })
  })

  it('a resize moves the corner only, within the window and above the minimum', () => {
    const start = { left: 100, top: 100, width: 400, height: 300 }
    expect(resized(start, 100, 50, area)).toEqual({ ...start, width: 500, height: 350 })
    expect(resized(start, 5000, 5000, area)).toEqual({ ...start, width: 1180, height: 620 })
    expect(resized(start, -5000, -5000, area)).toEqual({
      ...start,
      width: MIN_WIDTH,
      height: MIN_HEIGHT,
    })
  })

  it('a resize from any corner keeps the opposite corner where it is', () => {
    const start = { left: 100, top: 100, width: 400, height: 300 }
    expect(resized(start, -50, -40, area, KEY_TABLE_LIMITS, 'nw')).toEqual({
      left: 50,
      top: 60,
      width: 450,
      height: 340,
    })
    expect(resized(start, 50, -40, area, KEY_TABLE_LIMITS, 'ne')).toEqual({
      left: 100,
      top: 60,
      width: 450,
      height: 340,
    })
    expect(resized(start, -50, 40, area, KEY_TABLE_LIMITS, 'sw')).toEqual({
      left: 50,
      top: 100,
      width: 450,
      height: 340,
    })
    // Out of the window: it stops at the window's edge, the far corner still in place.
    expect(resized(start, -5000, -5000, area, KEY_TABLE_LIMITS, 'nw')).toEqual({
      left: 0,
      top: 0,
      width: 500,
      height: 400,
    })
    // Under the minimum: the far corner stays, the box is the minimum.
    expect(resized(start, 5000, 5000, area, KEY_TABLE_LIMITS, 'nw')).toEqual({
      left: 500 - MIN_WIDTH,
      top: 400 - MIN_HEIGHT,
      width: MIN_WIDTH,
      height: MIN_HEIGHT,
    })
  })

  it('shrinks the content until it fits, never under the least zoom', () => {
    // Content twice the room at any zoom it is drawn at, shrunk with it.
    expect(fitZoom(zoom => 2 * zoom)).toBe(0.5)
    expect(fitZoom(() => 0.8)).toBe(1)
    // A content that reflows: narrower at a smaller zoom, so it needs less than the plain ratio.
    const reflowing = (zoom: number) => 1.6 * zoom * zoom
    expect(reflowing(fitZoom(reflowing))).toBeLessThanOrEqual(1)
    expect(fitZoom(zoom => 100 * zoom)).toBe(MIN_ZOOM)
  })

  it('lays a shrunk list in two columns when that draws it larger', () => {
    // Narrow and low: one column needs zoom 0.4, two fit at 0.6 and have room at that zoom.
    expect(fitColumns(320, c => (c === 1 ? 0.4 : 0.6))).toEqual({ columns: 2, zoom: 0.6 })
    // Two would be larger but too narrow even shrunk: one column.
    expect(fitColumns(320, c => (c === 1 ? 0.4 : 0.9))).toEqual({ columns: 1, zoom: 0.4 })
    // Both whole: the table's own width decides.
    expect(fitColumns(320, () => 1)).toEqual({ columns: 1, zoom: 1 })
    expect(fitColumns(600, () => 1)).toEqual({ columns: 2, zoom: 1 })
  })

  it('stores fractions that read back to the same box', () => {
    const rect = { left: 128, top: 72, width: 512, height: 288 }
    const p = toPlacement(rect, area, true)
    expect(p).toEqual({ x: 0.1, y: 0.1, w: 0.4, h: 0.4, collapsed: true })
    expect(toRect(p, area)).toEqual(rect)
  })

  it('one column when narrow, two when wide', () => {
    expect(columnsFor(MIN_WIDTH)).toBe(1)
    expect(columnsFor(560)).toBe(2)
  })

  it('reads only a whole stored placement', () => {
    const text = JSON.stringify({ x: 0.1, y: 0.2, w: 0.3, h: 0.4, collapsed: true })
    expect(parsePlacement(text)).toEqual({ x: 0.1, y: 0.2, w: 0.3, h: 0.4, collapsed: true })
    expect(parsePlacement('')).toBeNull()
    expect(parsePlacement(undefined)).toBeNull()
    expect(parsePlacement('not json')).toBeNull()
    expect(
      parsePlacement(JSON.stringify({ x: 2, y: 0, w: 0.3, h: 0.4, collapsed: false })),
    ).toBeNull()
    expect(parsePlacement(JSON.stringify({ x: 0, y: 0, w: 0.3, h: 0.4 }))).toBeNull()
  })
})

describe('keyTableRows', () => {
  const keymap: Record<string, Button> = { KeyX: 'a', KeyZ: 'b', Enter: 'start', ArrowUp: 'up' }
  /** A row's keys read out: keys pressed together by a space, alternatives by « / »; none empty. */
  const pressed = (r?: KeyRow) => r?.keys.map(alt => alt.map(k => k.label).join(' ')).join(' / ')

  it('lists the console’s buttons with the user’s keys, none for a button with no key', () => {
    const rows = gameRows('gba', keymap)
    expect(rows.map(r => r.id)).toEqual([
      'a',
      'b',
      'l',
      'r',
      'start',
      'select',
      'up',
      'down',
      'left',
      'right',
    ])
    expect(pressed(rows.find(r => r.id === 'a'))).toBe('X')
    expect(rows.find(r => r.id === 'select')?.keys).toEqual([])
  })

  it('a remap shows: the keys come from the map, never from a default', () => {
    expect(pressed(gameRows('gba', { KeyQ: 'a' }).find(r => r.id === 'a'))).toBe('Q')
  })

  it('a button with two keys lists them as alternatives, not pressed together', () => {
    expect(pressed(gameRows('gba', { KeyX: 'a', KeyQ: 'a' }).find(r => r.id === 'a'))).toBe('X / Q')
  })

  it('a Game Boy has no L and R, a DS has X and Y', () => {
    expect(gameRows('gb', keymap).some(r => r.id === 'l')).toBe(false)
    expect(gameRows('nds', keymap).some(r => r.id === 'x')).toBe(true)
    expect(gameRows('gba', keymap).some(r => r.id === 'x')).toBe(false)
  })

  it('a 3DS game lists ZL and ZR plain, without the remap page’s «(3DS only)»', () => {
    const rows = gameRows('3ds', { Digit1: 'l2', Digit2: 'r2' })
    expect(rows.find(r => r.id === 'l2')?.name).toBe('ZL')
    expect(pressed(rows.find(r => r.id === 'l2'))).toBe('1')
    expect(rows.find(r => r.id === 'r2')?.name).toBe('ZR')
    expect(pressed(rows.find(r => r.id === 'r2'))).toBe('2')
  })

  it('the keyboard has «Game» and «Shortcuts», the shortcuts as C01 lists them', () => {
    const groups = keyboardGroups('gba', keymap)
    expect(groups.map(g => [g.id, g.title])).toEqual([
      ['game', 'Game'],
      ['shortcuts', 'Shortcuts'],
    ])
    const shortcuts = groups[1]!.rows
    expect(pressed(shortcuts.find(r => r.id === 'save'))).toBe('F1')
    expect(pressed(shortcuts.find(r => r.id === 'keytable'))).toBe('F10')
  })

  it('the two-screen keys (swap, layout, lid) are listed for a DS and a 3DS only', () => {
    const ids = (c: ConsoleId) => keyboardGroups(c, keymap)[1]!.rows.map(r => r.id)
    expect(ids('gba')).not.toContain('swap')
    expect(ids('gba')).not.toContain('lid')
    for (const c of ['nds', '3ds'] as const) {
      expect(ids(c)).toEqual(expect.arrayContaining(['swap', 'layout', 'lid']))
    }
    const lid = keyboardGroups('nds', keymap)[1]!.rows.find(r => r.id === 'lid')
    expect(pressed(lid)).toBe('F7')
  })

  it('a 3DS lists the Circle Pad and the C-stick; the keyboard has no key for them', () => {
    const game = keyboardGroups('3ds', keymap)[0]!.rows
    expect(game.find(r => r.id === 'circlePad')).toMatchObject({ name: 'Circle Pad', keys: [] })
    expect(game.find(r => r.id === 'cStick')).toMatchObject({ name: 'C-stick', keys: [] })
    for (const c of ['gba', 'nds', 'gb'] as const) {
      const ids = keyboardGroups(c, keymap)[0]!.rows.map(r => r.id)
      expect(ids).not.toContain('circlePad')
      expect(ids).not.toContain('cStick')
    }
  })

  it('a controller on a 3DS says which stick drives each in words (no key), and none on other consoles', () => {
    const sticks = padGroups('xbox', 'l3', [], '3ds')
    expect(sticks.map(g => g.id)).toEqual(['sticks', 'pad'])
    expect(sticks[0]!.rows.map(r => [r.name, r.text, r.keys])).toEqual([
      ['Circle Pad', 'Left stick', []],
      ['C-stick', 'Right stick', []],
    ])
    expect(padGroups('xbox', 'l3', [], 'nds').map(g => g.id)).toEqual(['pad'])
    expect(padGroups('xbox', 'l3', []).map(g => g.id)).toEqual(['pad'])
  })

  it('a controller has its shortcuts only, with the button to hold', () => {
    const combos: ComboRow[] = [
      { hotkey: 'save', pos: 'r1', default: 'r1', status: 'active', toRemember: true },
      { hotkey: 'fps', pos: 'north', default: 'north', status: 'active', toRemember: false },
    ]
    const groups = padGroups('xbox', 'l3', combos)
    expect(groups).toHaveLength(1)
    expect(groups[0]!.hint).toBe('Hold L3 and press a button')
    // Pressed together: the shortcut button and the button, no «+» (Kit «Kbd»).
    expect(pressed(groups[0]!.rows.find(r => r.id === 'save'))).toBe('L3 RB')
    expect(groups[0]!.rows.some(r => r.id === 'fps')).toBe(false)
  })
})
