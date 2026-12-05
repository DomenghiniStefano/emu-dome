import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { ComboRow } from '@/emu'
import { i18n } from '@/i18n'
import { menuHints } from './hints'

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

const combo = (hotkey: ComboRow['hotkey'], pos: ComboRow['pos']): ComboRow => ({
  hotkey,
  pos,
  default: pos,
  status: 'active',
  toRemember: true,
})
const combos = [
  combo('save', 'r1'),
  combo('load', 'l1'),
  combo('prev_slot', 'left'),
  combo('next_slot', 'right'),
  combo('ff_hold', 'r2'),
  combo('screenshot', null),
]

describe('menuHints', () => {
  it('with the keyboard, the keys of the mockup: F1, F4, F2 · F3, Tab, F12, F11, F10', () => {
    expect(menuHints('keyboard', [], 'l3')).toEqual({
      save: 'F1',
      load: 'F4',
      slots: 'F2 · F3',
      ff: 'Tab',
      shot: 'F12',
      full: 'F11',
      keys: 'F10',
    })
  })

  it('with a controller, its combos; what only the keyboard has shows nothing', () => {
    const hints = menuHints('controller', combos, 'l3')
    expect(hints.save).toBe('L3 + R1')
    expect(hints.load).toBe('L3 + L1')
    expect(hints.slots).toBe('L3 + ← →')
    expect(hints.ff).toBe('L3 + R2')
    // No button for the screenshot: no hint rather than «Nessuno».
    expect(hints.shot).toBeUndefined()
    expect(hints.full).toBeUndefined()
    expect(hints.keys).toBeUndefined()
  })

  it('on touch there is none', () => {
    expect(menuHints('touch', combos, 'l3')).toEqual({})
  })
})
