import { describe, expect, it, vi } from 'vitest'
import type { PresetChange, SettingEntry, SettingKey, SettingKind, SettingsSchema } from '@/emu'
import type { Translator } from '@/i18n/message'
import { changeRows, presetName } from './presetChanges'

// The bridge talks to Tauri as it loads; these functions never call it.
vi.mock('@/emu', () => ({ emu: {} }))

const KNOWN = new Set([
  'settings.video.filter.option.none',
  'settings.video.filter.option.light',
  'settings.presets.preset.option.performance',
])
const i18n: Translator = {
  t: (key, params) => (params ? `${key}${JSON.stringify(params)}` : key),
  te: key => KNOWN.has(key),
}

const entry = (key: SettingKey, kind: SettingKind): SettingEntry => ({
  key,
  page: key.split('.')[0]!,
  kind,
  default: null,
  levels: ['default', 'global'],
  perDevice: false,
  platform: 'all',
  phase: 1,
  hiddenOptions: [],
  synonyms: [],
  mostUsed: false,
  needsNativeVideo: false,
  wired: true,
  unsupportedConsoles: [],
  consoles: ['gb', 'gbc', 'gba', 'nds', '3ds'],
})

const schema = {
  entries: [
    entry('video.filter', {
      type: 'choice',
      style: 'segments',
      options: ['none', 'light', 'soft'],
      moreAtRuntime: false,
    }),
    entry('speed.rew', { type: 'toggle' }),
  ],
} as unknown as SettingsSchema

describe('changeRows', () => {
  it('names each setting with its old and its new value, as the pages do', () => {
    const changes: PresetChange[] = [
      { key: 'video.filter', from: 'light', to: 'none' },
      { key: 'speed.rew', from: true, to: false },
    ]
    expect(changeRows(changes, schema, i18n)).toEqual([
      {
        key: 'video.filter',
        text:
          'presets.change{"name":"settings.video.filter.name",' +
          '"from":"settings.video.filter.option.light","to":"settings.video.filter.option.none"}',
      },
      {
        key: 'speed.rew',
        text:
          'presets.change{"name":"settings.speed.rew.name",' +
          '"from":"details.settings.on","to":"details.settings.off"}',
      },
    ])
  })

  it('lists nothing when nothing changes, and skips a key the schema lacks', () => {
    expect(changeRows([], schema, i18n)).toEqual([])
    const unknown: PresetChange[] = [{ key: 'video.vsync', from: false, to: true }]
    expect(changeRows(unknown, schema, i18n)).toEqual([])
  })
})

describe('presetName', () => {
  it('is the option text of the presets row', () => {
    expect(presetName('performance', i18n)).toBe('settings.presets.preset.option.performance')
  })
})
