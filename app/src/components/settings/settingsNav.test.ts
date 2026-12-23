import { describe, expect, it, vi } from 'vitest'
import type { SettingEntry, SettingKey, SettingsSchema } from '@/emu'
import { navGroups, SPACE } from './settingsNav'

// The bridge reads Tauri's globals when it loads; these functions never call it.
vi.mock('@/emu', () => ({ emu: {} }))

const entry = (key: SettingKey, over: Partial<SettingEntry> = {}): SettingEntry => ({
  key,
  page: key.split('.')[0] ?? '',
  kind: { type: 'toggle' },
  default: false,
  levels: ['default', 'global'],
  perDevice: false,
  platform: 'all',
  phase: 0,
  hiddenOptions: [],
  synonyms: [],
  mostUsed: false,
  needsNativeVideo: false,
  wired: true,
  unsupportedConsoles: [],
  consoles: ['gb', 'gbc', 'gba', 'nds', '3ds'],
  ...over,
})

const schema = (device: 'desktop' | 'phone'): SettingsSchema => ({
  device,
  currentPhase: 1,
  pages: ['video', 'touch', 'library', 'online'],
  groups: [
    { id: 'game', pages: ['video'] },
    { id: 'controls', pages: ['touch'] },
    { id: 'app', pages: ['library', 'online'] },
  ],
  sections: [],
  entries: [
    entry('video.fps'),
    entry('touch.tedit', { platform: 'phone' }),
    entry('library.sort'),
    entry('online.wfc', { wired: false }),
  ],
})

describe('navGroups', () => {
  it('puts «In primo piano» first, alone, then the groups, «Spazio» after «Libreria»', () => {
    const g = navGroups(schema('phone'))
    expect(g.map(x => x.id)).toEqual([null, 'game', 'controls', 'app'])
    expect(g[0]?.pages.map(p => p.id)).toEqual(['overview'])
    expect(g[3]?.pages.map(p => p.id)).toEqual(['library', SPACE, 'online'])
  })
  it('leaves out a page with no row on this device, and a group left empty', () => {
    const g = navGroups(schema('desktop'))
    expect(g.map(x => x.id)).toEqual([null, 'game', 'app'])
  })
  it('says «Prossimamente» for a page whose every row is still to come', () => {
    const app = navGroups(schema('desktop'))[2]
    expect(app?.pages.find(p => p.id === 'online')?.soon).toBe(true)
    expect(app?.pages.find(p => p.id === 'library')?.soon).toBe(false)
  })
})
