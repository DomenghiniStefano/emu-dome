// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { SettingEntry, SettingKey, SettingsSchema } from '@/emu'
import { foldedParent, foldedRow, navGroups, SPACE } from './settingsNav'
import { OVERVIEW } from './settingsPage'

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
  pages: ['cloud', 'video', 'touch', 'library', 'about', 'bios', 'online'],
  groups: [
    { id: 'top', pages: ['cloud'], untitled: true, folded: false },
    { id: 'game', pages: ['video'], untitled: false, folded: false },
    { id: 'controls', pages: ['touch'], untitled: false, folded: false },
    { id: 'app', pages: ['library', 'about'], untitled: false, folded: false },
    { id: 'advanced', pages: ['bios', 'online'], untitled: false, folded: true },
  ],
  sections: [],
  entries: [
    entry('cloud.ssaves'),
    entry('video.fps'),
    entry('touch.tedit', { platform: 'phone' }),
    entry('library.sort'),
    entry('about.ver'),
    entry('bios.bgb'),
    entry('online.wfc', { wired: false }),
  ],
})

describe('navGroups', () => {
  it('puts Cloud and «Impostazioni più usate» first, untitled, then the groups, «Spazio» after «Libreria»', () => {
    const g = navGroups(schema('phone'))
    expect(g.map(x => x.id)).toEqual([null, 'game', 'controls', 'app'])
    expect(g[0]?.pages.map(p => p.id)).toEqual(['cloud', OVERVIEW])
    expect(g[3]?.pages.map(p => p.id)).toEqual(['library', SPACE, 'about', 'advanced'])
  })
  it('folds a folded group into one row at the end of the group before it, with its pages', () => {
    const app = navGroups(schema('phone'))[3]
    const advanced = app?.pages.at(-1)
    expect(advanced?.pages?.map(p => p.id)).toEqual(['bios', 'online'])
    expect(advanced?.soon).toBe(false)
    expect(foldedParent(navGroups(schema('phone')), 'online')?.id).toBe('advanced')
    expect(foldedParent(navGroups(schema('phone')), 'library')).toBeNull()
    expect(foldedRow(navGroups(schema('phone')), 'advanced')?.pages?.length).toBeGreaterThan(0)
    expect(foldedRow(navGroups(schema('phone')), 'online')).toBeNull()
  })
  it('leaves out a page with no row on this device, and a group left empty', () => {
    const g = navGroups(schema('desktop'))
    expect(g.map(x => x.id)).toEqual([null, 'game', 'app'])
  })
  it('says «Prossimamente» for a page whose every row is still to come', () => {
    const advanced = navGroups(schema('desktop'))[2]?.pages.at(-1)
    expect(advanced?.pages?.find(p => p.id === 'online')?.soon).toBe(true)
    expect(advanced?.pages?.find(p => p.id === 'bios')?.soon).toBe(false)
  })
})
