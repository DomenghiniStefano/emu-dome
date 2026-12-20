// The search's results as the palette draws them: group, line, value, keys, icon, unavailable.
import { describe, expect, it } from 'vitest'
import { ArrowDownUp, Settings2 } from '@lucide/vue'
import type { LibraryGame, SettingEntry } from '@/emu'
import { PaletteGroup } from '@/design-system/components/command-palette'
import { itemId, paletteItem } from './searchItems'
import type { ActionItem, GameItem, SettingItem } from './useSearchSources'

const action = (more: Partial<ActionItem> = {}): ActionItem => ({
  kind: 'action',
  id: 'swap',
  name: 'Scambia gli schermi',
  keys: ['L3', 'Alto'],
  reason: null,
  ...more,
})
const setting = (more: Partial<SettingItem> = {}): SettingItem => ({
  kind: 'setting',
  entry: { key: 'general.theme' } as SettingEntry,
  name: 'Tema',
  where: 'Impostazioni › Generale',
  value: 'Scuro',
  reason: null,
  ...more,
})
const game = (more: Partial<GameItem> = {}): GameItem => ({
  kind: 'game',
  game: { id: 'gba:01' } as LibraryGame,
  name: 'Pocket Quest',
  where: 'GBA · 3 h',
  reason: null,
  ...more,
})

describe('itemId', () => {
  it('is the kind and the thing’s own key', () => {
    expect(itemId(action())).toBe('action:swap')
    expect(itemId(setting())).toBe('setting:general.theme')
    expect(itemId(game())).toBe('game:gba:01')
  })
})

describe('paletteItem', () => {
  it('an action: its group, its icon and keys, no line', () => {
    const p = paletteItem(action())
    expect(p).toMatchObject({
      group: PaletteGroup.Actions,
      icon: ArrowDownUp,
      keys: ['L3', 'Alto'],
    })
    expect(p.sub).toBeUndefined()
    expect(p.disabled).toBe(false)
  })

  it('an action with no keys shows none', () => {
    expect(paletteItem(action({ keys: [] })).keys).toBeUndefined()
  })

  it('a setting: its page as the line, its value, the settings icon', () => {
    expect(paletteItem(setting())).toMatchObject({
      group: PaletteGroup.Settings,
      sub: 'Impostazioni › Generale',
      value: 'Scuro',
      icon: Settings2,
    })
    expect(paletteItem(setting({ value: '' })).value).toBeUndefined()
  })

  it('a game: no icon (its cover comes through the lead slot), its line', () => {
    const p = paletteItem(game())
    expect(p).toMatchObject({ group: PaletteGroup.Games, sub: 'GBA · 3 h' })
    expect(p.icon).toBeUndefined()
  })

  it('a result that cannot be chosen here: unavailable, the reason as its line', () => {
    const p = paletteItem(action({ reason: 'Apri un gioco per usarla' }))
    expect(p.disabled).toBe(true)
    expect(p.sub).toBe('Apri un gioco per usarla')
  })

  it('a near miss goes to «Forse cercavi»', () => {
    expect(paletteItem(setting(), true).group).toBe(PaletteGroup.Suggestions)
  })
})
