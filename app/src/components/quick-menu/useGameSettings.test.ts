import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import type { SettingEntry, SettingRow, SettingsChanged, SettingsSchema } from '@/emu'
import { gameEntries, useGameSettings } from './useGameSettings'
import { QuickMenuView } from './view'

const bridge = vi.hoisted(() => ({
  page: vi.fn(),
  set: vi.fn(),
  gameScope: vi.fn(),
  changed: [] as Array<(e: SettingsChanged) => void>,
}))
vi.mock('@/emu', () => ({
  emu: {
    settings: {
      page: bridge.page,
      set: bridge.set,
      gameScope: bridge.gameScope,
      onChanged: (cb: (e: SettingsChanged) => void) => {
        bridge.changed.push(cb)
        return Promise.resolve(() => {})
      },
    },
  },
}))

const GAME = { level: 'game', console: 'nds', game: 'nds:abc' }
const bpad = (over: Partial<SettingEntry> = {}) =>
  ({
    key: 'touch.tbpad',
    page: 'touch',
    phase: 1,
    platform: 'phone',
    consoles: ['nds'],
    kind: { type: 'toggle' },
    ...over,
  }) as SettingEntry
const schema = (device: 'phone' | 'desktop', entries: SettingEntry[]) =>
  ({ currentPhase: 1, device, entries }) as unknown as SettingsSchema
const row = (key: string, value: SettingRow['value']) =>
  ({ key, value, source: 'game', changed: true }) as SettingRow

function setup() {
  const onError = vi.fn()
  let game!: ReturnType<typeof useGameSettings>
  mount(
    defineComponent({
      setup() {
        game = useGameSettings(onError)
        return () => h('div')
      },
    }),
  )
  return { game, onError }
}

describe('gameEntries', () => {
  it('lists «Schermo sotto come touchpad» in Controlli for a DS game on a phone only', () => {
    const on = (device: 'phone' | 'desktop', console: 'nds' | 'gba') =>
      gameEntries(QuickMenuView.Controls, schema(device, [bpad()]), console).map(e => e.key)
    expect(on('phone', 'nds')).toEqual(['touch.tbpad'])
    expect(on('desktop', 'nds')).toEqual([])
    expect(on('phone', 'gba')).toEqual([])
    expect(gameEntries(QuickMenuView.Speed, schema('phone', [bpad()]), 'nds')).toEqual([])
    expect(gameEntries(QuickMenuView.Controls, null, 'nds')).toEqual([])
  })

  it('follows the consoles the schema names: a 3DS game gets the row once Rust lists it', () => {
    const on = (consoles: SettingEntry['consoles'], console: 'nds' | '3ds') =>
      gameEntries(QuickMenuView.Controls, schema('phone', [bpad({ consoles })]), console).map(
        e => e.key,
      )
    expect(on(['nds', '3ds'], '3ds')).toEqual(['touch.tbpad'])
    expect(on(['nds', '3ds'], 'nds')).toEqual(['touch.tbpad'])
    expect(on(['nds'], '3ds')).toEqual([])
  })

  it('leaves out a row of a later phase', () => {
    expect(
      gameEntries(QuickMenuView.Controls, schema('phone', [bpad({ phase: 4 })]), 'nds'),
    ).toEqual([])
  })
})

describe('useGameSettings', () => {
  beforeEach(() => {
    bridge.page.mockReset()
    bridge.set.mockReset()
    bridge.gameScope.mockReset()
    bridge.changed.length = 0
    bridge.gameScope.mockResolvedValue(GAME)
  })

  it('reads and sets the row at the open game’s Game level, never «in prova»', async () => {
    bridge.page.mockResolvedValue([row('touch.tbpad', true), row('touch.topac', 50)])
    const { game } = setup()
    await game.load()
    expect(bridge.page).toHaveBeenCalledWith('touch', GAME)
    expect(Object.keys(game.rows.value)).toEqual(['touch.tbpad'])
    await game.set('touch.tbpad', false)
    expect(bridge.set).toHaveBeenCalledWith('touch.tbpad', GAME, false)
  })

  it('reads nothing and sets nothing without an open game', async () => {
    bridge.gameScope.mockResolvedValue(null)
    const { game } = setup()
    await game.load()
    await game.set('touch.tbpad', true)
    expect(bridge.page).not.toHaveBeenCalled()
    expect(bridge.set).not.toHaveBeenCalled()
    expect(game.rows.value).toEqual({})
  })

  it('reads again when the switch changes elsewhere, not for other settings', async () => {
    bridge.page.mockResolvedValue([row('touch.tbpad', false)])
    setup()
    await new Promise(r => setTimeout(r, 0))
    const calls = bridge.page.mock.calls.length
    bridge.changed.forEach(cb => cb({ key: 'touch.tvib', level: 'global' } as SettingsChanged))
    expect(bridge.page.mock.calls.length).toBe(calls)
    bridge.changed.forEach(cb => cb({ key: 'touch.tbpad', level: 'game' } as SettingsChanged))
    await new Promise(r => setTimeout(r, 0))
    // One read of each page the game's rows are on: touch and audio.
    expect(bridge.page.mock.calls.length).toBe(calls + 2)
  })

  it('reports a failed read or write', async () => {
    bridge.page.mockRejectedValue(new Error('read'))
    bridge.set.mockRejectedValue(new Error('write'))
    const { game, onError } = setup()
    await game.load()
    await game.set('touch.tbpad', true)
    expect(onError).toHaveBeenCalledTimes(2)
  })
})
