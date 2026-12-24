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
const vol = (over: Partial<SettingEntry> = {}) =>
  ({
    key: 'audio.vol',
    page: 'audio',
    phase: 1,
    platform: 'all',
    consoles: ['gba', 'nds'],
    kind: { type: 'slider' },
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
  it('lists the game’s volume on «Audio» only, for the consoles the schema names', () => {
    const on = (view: QuickMenuView, console: 'nds' | '3ds') =>
      gameEntries(view, schema('phone', [vol()]), console).map(e => e.key)
    expect(on(QuickMenuView.Audio, 'nds')).toEqual(['audio.vol'])
    expect(on(QuickMenuView.Audio, '3ds')).toEqual([])
    expect(on(QuickMenuView.Controls, 'nds')).toEqual([])
    expect(gameEntries(QuickMenuView.Audio, null, 'nds')).toEqual([])
  })

  it('leaves out a row of a later phase or of another device', () => {
    expect(gameEntries(QuickMenuView.Audio, schema('phone', [vol({ phase: 4 })]), 'nds')).toEqual(
      [],
    )
    expect(
      gameEntries(QuickMenuView.Audio, schema('desktop', [vol({ platform: 'phone' })]), 'nds'),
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
    bridge.page.mockResolvedValue([row('audio.vol', 80), row('audio.lat', 50)])
    const { game } = setup()
    await game.load()
    expect(bridge.page).toHaveBeenCalledWith('audio', GAME)
    expect(Object.keys(game.rows.value)).toEqual(['audio.vol'])
    await game.set('audio.vol', 60)
    expect(bridge.set).toHaveBeenCalledWith('audio.vol', GAME, 60)
  })

  it('reads nothing and sets nothing without an open game', async () => {
    bridge.gameScope.mockResolvedValue(null)
    const { game } = setup()
    await game.load()
    await game.set('audio.vol', 60)
    expect(bridge.page).not.toHaveBeenCalled()
    expect(bridge.set).not.toHaveBeenCalled()
    expect(game.rows.value).toEqual({})
  })

  it('reads again when the row changes elsewhere, not for other settings', async () => {
    bridge.page.mockResolvedValue([row('audio.vol', 80)])
    setup()
    await new Promise(r => setTimeout(r, 0))
    const calls = bridge.page.mock.calls.length
    bridge.changed.forEach(cb => cb({ key: 'touch.tvib', level: 'global' } as SettingsChanged))
    expect(bridge.page.mock.calls.length).toBe(calls)
    bridge.changed.forEach(cb => cb({ key: 'audio.vol', level: 'game' } as SettingsChanged))
    await new Promise(r => setTimeout(r, 0))
    // One read of each page the game's rows are on: audio, saves, consoles.
    expect(bridge.page.mock.calls.slice(calls).map(c => c[0])).toEqual([
      'audio',
      'saves',
      'consoles',
    ])
  })

  it('reports a failed read or write', async () => {
    bridge.page.mockRejectedValue(new Error('read'))
    bridge.set.mockRejectedValue(new Error('write'))
    const { game, onError } = setup()
    await game.load()
    await game.set('audio.vol', 60)
    expect(onError).toHaveBeenCalledTimes(2)
  })
})
