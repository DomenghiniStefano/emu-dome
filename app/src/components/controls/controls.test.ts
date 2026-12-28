import { beforeAll, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import type { ComboRow, LibraryGame, PadInfo, PadState, RemapRow } from '@/emu'
import { i18n } from '@/i18n'
import { captureDeviceOf, connectionText, deviceInUse, familyOf, menuBackPos } from './devices'
import { ScopeKind } from '@/design-system/components/scope-bar'
import { lastPlayedConsole, levelScope } from './levels'
import { isUsedTwice, neighbourAt, refocusAt, shownRows, sourceUses } from './remapTable'
import { keyboardRememberLines, padRememberLines } from './shortcutLines'
import { axisUnit, deadZoneDiameter, stickDot } from './stick'
import { ControlsPage, hasPage, pageAfter } from './pages'
import { ShortcutGroup, shortcutGroups } from './shortcutGroups'
import { buttonsUsing, newlyHeld } from './tester'
import { useButtonTester } from './useButtonTester'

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

const pad = (id: number, battery: number | null = null): PadInfo => ({
  id,
  name: `Pad ${id}`,
  family: 'xbox',
  vendor: 0,
  product: 0,
  battery,
})
const row = (button: RemapRow['button'], source: string | null, changed = false): RemapRow => ({
  button,
  source,
  default: 'south',
  changed,
})

describe('devices', () => {
  it('uses the chosen controller, else the first, else none', () => {
    const pads = [pad(1), pad(2)]
    expect(deviceInUse(pads, 2)).toEqual(pad(2))
    expect(deviceInUse(pads, null)).toEqual(pad(1))
    expect(deviceInUse(pads, 9)).toEqual(pad(1))
    expect(deviceInUse([], null)).toBeNull()
    expect(deviceInUse([], 'keyboard')).toBe('keyboard')
  })

  it('names the family, and the keyboard for no device', () => {
    expect(familyOf(pad(1))).toBe('xbox')
    expect(familyOf('keyboard')).toBe('keyboard')
    expect(familyOf(null)).toBe('keyboard')
  })

  it('says the battery only when known', () => {
    expect(connectionText(pad(1))).toBe('Connected')
    expect(connectionText(pad(1, 80))).toBe('Connected · battery 80%')
  })

  it('cancels a capture with the back button of the menus', () => {
    expect(menuBackPos('bottom')).toBe('east')
    expect(menuBackPos('right')).toBe('south')
    expect(menuBackPos(undefined)).toBe('south')
    expect(captureDeviceOf(pad(3), 'east')).toEqual({ kind: 'pad', id: 3, back: 'east' })
    expect(captureDeviceOf('keyboard', 'east')).toEqual({ kind: 'keyboard' })
  })
})

describe('pages', () => {
  it('gives the keyboard the remap page alone', () => {
    expect(hasPage('keyboard', ControlsPage.Remap)).toBe(true)
    expect(hasPage('keyboard', ControlsPage.Shortcuts)).toBe(false)
    expect(hasPage('keyboard', ControlsPage.Sticks)).toBe(false)
    expect(Object.values(ControlsPage).every(p => hasPage('generic', p))).toBe(true)
  })

  it('closes a page that stops being shown, keeps one not shown yet', () => {
    const S = ControlsPage.Shortcuts
    expect(pageAfter(S, null, S)).toBeNull()
    expect(pageAfter(ControlsPage.Remap, null, null)).toBe(ControlsPage.Remap)
    expect(pageAfter(S, S, null)).toBe(S)
  })
})

describe('tester', () => {
  it('finds what was just pressed', () => {
    expect(newlyHeld(new Set(['a']), ['a', 'b', 'c'])).toEqual(['b', 'c'])
    expect(newlyHeld(new Set(['a']), [])).toEqual([])
  })

  it('lists the game buttons a source gives', () => {
    const rows = [row('a', 'east'), row('b', 'south'), row('x', 'east')]
    expect(buttonsUsing(rows, 'east')).toEqual(['a', 'x'])
    expect(buttonsUsing(rows, 'north')).toEqual([])
  })
})

describe('remap levels', () => {
  const game = { level: 'game', console: 'gba', game: 'gba:01' } as const

  it('maps a voice to its scope, all games without context', () => {
    expect(levelScope(ScopeKind.Game, 'gba', game)).toBe(game)
    expect(levelScope(ScopeKind.Console, 'nds', null)).toEqual({
      level: 'console',
      console: 'nds',
    })
    expect(levelScope(ScopeKind.All, 'nds', game)).toEqual({ level: 'global' })
    expect(levelScope(ScopeKind.Console, null, null)).toEqual({ level: 'global' })
    expect(levelScope(ScopeKind.Game, null, null)).toEqual({ level: 'global' })
  })

  it('takes the console of the last game played', () => {
    const g = (console_: string, lastPlayed: number | null) =>
      ({ console: console_, lastPlayed }) as LibraryGame
    expect(lastPlayedConsole([g('gba', 1), g('nds', 5), g('gb', null)])).toBe('nds')
    expect(lastPlayedConsole([g('gb', null)])).toBeNull()
  })
})

describe('remap table', () => {
  it('flags a source used twice', () => {
    const rows = [row('a', 'east', true), row('b', 'south'), row('x', 'south'), row('y', null)]
    const uses = sourceUses(rows)
    expect(uses.get('south')).toBe(2)
    expect(isUsedTwice(rows[1]!, uses)).toBe(true)
    expect(isUsedTwice(rows[0]!, uses)).toBe(false)
    expect(isUsedTwice(rows[3]!, uses)).toBe(false)
  })

  it('shows only the changed rows when asked', () => {
    const rows = [row('a', 'east', true), row('b', 'south'), row('x', 'north', true)]
    expect(shownRows(rows, false)).toBe(rows)
    expect(shownRows(rows, true).map(r => r.button)).toEqual(['a', 'x'])
  })

  it('moves the focus to the row that took the place, else the one before, else none', () => {
    expect(neighbourAt(1, 3)).toBe(1)
    expect(neighbourAt(2, 2)).toBe(1)
    expect(neighbourAt(0, 0)).toBeNull()
  })

  it('moves the focus only when its row left the list', () => {
    expect(refocusAt('a', 0, ['a', 'b'])).toBeUndefined()
    expect(refocusAt('a', 0, ['b'])).toBe(0)
    expect(refocusAt('b', 1, ['a'])).toBe(0)
    expect(refocusAt('a', 0, [])).toBeNull()
  })
})

describe('shortcuts to remember', () => {
  const combo = (
    hotkey: ComboRow['hotkey'],
    pos: ComboRow['pos'],
    toRemember = true,
  ): ComboRow => ({ hotkey, pos, default: pos, status: 'active', toRemember })

  it('opens the menu with Home and pairs the slots on one line', () => {
    const lines = padRememberLines('xbox', 'l3', [
      combo('menu', null),
      combo('save', 'r1'),
      combo('prev_slot', 'left'),
      combo('next_slot', 'right'),
      combo('fps', 'north', false),
      combo('load', null),
    ])
    expect(lines.map(l => l.key)).toEqual(['menu', 'save', 'slot'])
    // As Kbds: the modifier and the button together, the slots' arrows on one row.
    const labels = (k: (typeof lines)[number]['keys']) => k.map(alt => alt.map(x => x.label))
    expect(labels(lines[1]!.keys)).toEqual([['L3', 'RB']])
    expect(labels(lines[2]!.keys)).toEqual([['L3', 'D-pad left', 'D-pad right']])
    expect(lines[0]!.keys).toHaveLength(1)
  })

  it('groups the shortcuts in their order and leaves out an empty group', () => {
    const groups = shortcutGroups([
      combo('fps', 'north'),
      combo('menu', 'start'),
      combo('pause', 'south'),
      combo('save', 'r1'),
      combo('screenshot', 'east'),
    ])
    expect(groups.map(g => [g.group, g.rows.map(r => r.hotkey)])).toEqual([
      [ShortcutGroup.Menu, ['menu', 'save']],
      [ShortcutGroup.Speed, ['pause']],
      [ShortcutGroup.Screen, ['fps', 'screenshot']],
    ])
  })

  it('names the two-screen keys as such: they are listed for every console', () => {
    const names = Object.fromEntries(keyboardRememberLines().map(l => [l.key, l.name]))
    for (const k of ['swap', 'layout', 'lid']) expect(names[k]).toContain('Nintendo DS and 3DS')
    expect(names.mic).toContain('Nintendo DS only')
  })

  it('lists every key of the keyboard table', () => {
    const lines = keyboardRememberLines()
    expect(lines.find(l => l.key === 'save')?.keys.map(alt => alt.map(k => k.label))).toEqual([
      ['F1'],
    ])
    // Alternatives, not keys pressed together: one Kbd row each.
    expect(lines.find(l => l.key === 'slot')?.keys.map(alt => alt.map(k => k.label))).toEqual([
      ['F2'],
      ['F3'],
    ])
  })
})

describe('live stick', () => {
  it('centres the dot at rest and reaches the edge at full tilt', () => {
    expect(stickDot(0, 0, 120, 12)).toEqual({ left: 54, top: 54 })
    expect(stickDot(1, -1, 120, 12)).toEqual({ left: 108, top: 0 })
    expect(axisUnit(32767)).toBe(1)
    expect(axisUnit(undefined)).toBe(0)
    expect(deadZoneDiameter(120, 15)).toBe(18)
  })
})

describe('useButtonTester', () => {
  function harness(padId: number | null, paused = () => false) {
    let api: ReturnType<typeof useButtonTester> | undefined
    const wrapper = mount(
      defineComponent({
        setup() {
          api = useButtonTester({
            padId: () => padId,
            describe: s => ({ button: `pressed ${s}` }),
            paused,
          })
          return () => h('div')
        },
      }),
    )
    if (!api) throw new Error('not set up')
    return { api, wrapper }
  }
  const state = (held: string[]) => [{ id: 1, held, axes: [0, 0, 0, 0, 0, 0] }] as PadState[]

  it('lights what a controller holds and describes the newest press', () => {
    const { api, wrapper } = harness(1)
    api.onPads(state(['south']))
    api.onPads(state(['south', 'r1']))
    expect([...api.held.value]).toEqual(['south', 'r1'])
    expect(api.last.value).toEqual({ button: 'pressed r1' })
    api.reset()
    expect(api.held.value.size).toBe(0)
    expect(api.last.value).toBeUndefined()
    wrapper.unmount()
  })

  it('keeps quiet while paused, and reads the keyboard only without a controller', () => {
    let paused = true
    const pads = harness(1, () => paused)
    pads.api.onPads(state(['east']))
    expect(pads.api.last.value).toBeUndefined()
    paused = false
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyX' }))
    expect(pads.api.held.value.has('KeyX')).toBe(false)
    pads.wrapper.unmount()

    const keys = harness(null)
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyX' }))
    expect(keys.api.held.value.has('KeyX')).toBe(true)
    expect(keys.api.last.value).toEqual({ button: 'pressed KeyX' })
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyX' }))
    expect(keys.api.held.value.size).toBe(0)
    keys.wrapper.unmount()
  })
})
