import { describe, expect, it, vi } from 'vitest'
import type {
  GameOverride,
  SettingEntry,
  SettingKey,
  SettingKind,
  SettingsSchema,
  SettingValue,
} from '@/emu'
import { overrideRows, pointerRow, settingValueText } from './gameOverrides'
import type { Translator } from '@/i18n/message'

// The bridge talks to Tauri as it loads; these functions never call it.
vi.mock('@/emu', () => ({ emu: {} }))

const KNOWN = new Set(['settings.video.filter.option.smooth'])
const i18n: Translator = {
  t: (key, params) => (params ? `${key}${JSON.stringify(params)}` : key),
  te: key => KNOWN.has(key),
}

const entry = (key: SettingKey, kind: SettingKind, phase = 0): SettingEntry => ({
  key,
  page: key.split('.')[0]!,
  kind,
  default: null,
  levels: ['default', 'global', 'console', 'game'],
  perDevice: false,
  platform: 'all',
  phase,
  hiddenOptions: [],
  synonyms: [],
  mostUsed: false,
  needsNativeVideo: false,
  wired: true,
  unsupportedConsoles: [],
  consoles: ['gb', 'gbc', 'gba', 'nds', '3ds'],
})

const filter = entry('video.filter', {
  type: 'choice',
  style: 'list',
  options: ['smooth', 'sharp'],
  moreAtRuntime: false,
})

describe('settingValueText', () => {
  it('names a toggle on or off', () => {
    const e = entry('general.bgpause', { type: 'toggle' })
    expect(settingValueText(e, true, i18n)).toBe('details.settings.on')
    expect(settingValueText(e, false, i18n)).toBe('details.settings.off')
  })

  it('names a choice by its option, or by its id without a translation', () => {
    expect(settingValueText(filter, 'smooth', i18n)).toBe('settings.video.filter.option.smooth')
    expect(settingValueText(filter, 'sharp', i18n)).toBe('sharp')
  })

  it('lists the options of a multiple choice', () => {
    const e = entry('video.filter', { type: 'multi', options: ['smooth', 'sharp'] })
    expect(settingValueText(e, ['smooth', 'sharp'], i18n)).toBe(
      'settings.video.filter.option.smooth, sharp',
    )
  })

  it('puts a slider value in its unit', () => {
    const e = entry('a11y.textsize', {
      type: 'slider',
      min: 80,
      max: 150,
      step: 10,
      unit: 'percent',
      values: [],
    })
    expect(settingValueText(e, 120, i18n)).toBe('settingsUi.unit.percent{"v":120}')
  })

  it('says nothing of a binding list without its custom label', () => {
    const e = entry('pad.remap', { type: 'bindings', table: 'remap' })
    expect(settingValueText(e, 'x', i18n)).toBe('')
  })

  it('calls an empty binding list the default, not a custom one', () => {
    const e = entry('pad.remap', { type: 'bindings', table: 'remap' })
    const known = { ...i18n, te: () => true }
    expect(settingValueText(e, [], known)).toBe('settings.pad.remap.value.default')
    expect(settingValueText(e, ['xbox:a=east'], known)).toBe('settings.pad.remap.value.custom')
  })

  it('counts folders and names a file, never a path', () => {
    const folders = entry('library.folders', { type: 'folders' })
    expect(settingValueText(folders, ['D:/roms', 'content://tree/x'], i18n)).toBe(
      'library.folders.count{"n":2}',
    )
    const bios = entry('bios.bgba', { type: 'file' })
    expect(settingValueText(bios, 'C:\\Users\\me\\gba_bios.bin', i18n)).toBe('gba_bios.bin')
    const image = entry('video.surroundImg', { type: 'file' })
    expect(settingValueText(image, '3fa9.png', i18n)).toBe(
      'settings.video.surroundImg.value.chosen',
    )
  })

  it('names a colour by its swatch', () => {
    const e = entry('general.accent', { type: 'colour', swatches: ['#faa40f'] })
    const known = { ...i18n, te: () => true }
    expect(settingValueText(e, '#faa40f', known)).toBe('settings.general.accent.swatch.faa40f')
    expect(settingValueText(e, '#123456', i18n)).toBe('#123456')
  })
})

describe('overrideRows', () => {
  const schema = {
    device: 'desktop',
    currentPhase: 1,
    pages: [],
    groups: [],
    sections: [],
    entries: [
      filter,
      entry('pad.remap', { type: 'bindings', table: 'remap' }),
      entry('later.thing' as SettingKey, { type: 'toggle' }, 2),
    ],
  } as unknown as SettingsSchema
  const override = (
    key: SettingKey,
    value: SettingValue,
    without: SettingValue,
    withoutLevel: GameOverride['withoutLevel'],
  ): GameOverride => ({ key, page: key.split('.')[0]!, value, without, withoutLevel })

  it('names each override with its value and what the game gets without it', () => {
    const rows = overrideRows(
      [override('video.filter', 'sharp', 'smooth', 'console')],
      schema,
      i18n,
      'Game Boy Advance',
    )
    expect(rows).toEqual([
      {
        key: 'video.filter',
        name: 'settings.video.filter.name',
        page: 'settings.pages.video.name',
        value: 'sharp',
        level: 'Game Boy Advance',
        origin:
          'details.settings.origin.console{"console":"Game Boy Advance","value":"settings.video.filter.option.smooth"}',
      },
    ])
  })

  it('names the level the value without it comes from: every game, or the default', () => {
    const [global, fallback] = overrideRows(
      [
        override('video.filter', 'sharp', 'smooth', 'global'),
        override('video.filter', 'sharp', 'smooth', 'default'),
      ],
      schema,
      i18n,
      'GBA',
    )
    expect(global?.level).toBe('settingsUi.scope.global')
    expect(global?.origin).toContain('details.settings.origin.global')
    expect(fallback?.level).toBe('details.settings.origin.defaultLevel')
    expect(fallback?.origin).toContain('details.settings.origin.default{')
  })

  it('never leaves the value without it empty: a default binding list is named as such', () => {
    const known = new Set(['settings.pad.remap.value.custom', 'settings.pad.remap.value.default'])
    const words: Translator = { ...i18n, te: key => known.has(key) }
    const [row] = overrideRows([override('pad.remap', 'x', 'y', 'default')], schema, words, 'GBA')
    expect(row?.value).toBe('settings.pad.remap.value.custom')
    expect(row?.origin).toContain('settings.pad.remap.value.default')
    // Set for every game: their own list, as custom as the game's.
    const [set] = overrideRows([override('pad.remap', 'x', 'y', 'global')], schema, words, 'GBA')
    expect(set?.origin).toContain('settings.pad.remap.value.custom')
  })

  it('leaves out keys the schema does not know or does not show yet', () => {
    const rows = overrideRows(
      [
        // Keys of another version of the catalogue: not in SettingKey on purpose.
        override('gone.key' as SettingKey, true, false, 'default'),
        override('later.thing' as SettingKey, true, false, 'default'),
      ],
      schema,
      i18n,
      'GBA',
    )
    expect(rows).toEqual([])
  })

  it('has nothing before the schema is loaded', () => {
    expect(
      overrideRows([override('video.filter', 'x', 'smooth', 'default')], null, i18n, 'GBA'),
    ).toEqual([])
  })
})

describe('pointerRow', () => {
  const pointer = {
    ...entry('pad.pointer', {
      type: 'choice',
      style: 'list',
      options: ['mouse', 'right_stick'],
      moreAtRuntime: false,
    }),
    default: 'mouse',
  }
  const words: Translator = { ...i18n, te: () => true }
  const schemaWith = (entries: SettingEntry[], currentPhase = 1): SettingsSchema => ({
    device: 'desktop',
    currentPhase,
    pages: [],
    groups: [],
    sections: [],
    entries,
  })

  it('names the game’s value, else the default before the page answers', () => {
    const schema = schemaWith([pointer])
    expect(pointerRow('right_stick', schema, words)).toEqual({
      name: 'settings.pad.pointer.name',
      value: 'settings.pad.pointer.option.right_stick',
    })
    expect(pointerRow(null, schema, words)?.value).toBe('settings.pad.pointer.option.mouse')
  })

  it('is not there where the schema does not show the setting', () => {
    expect(pointerRow('mouse', null, words)).toBeNull()
    expect(pointerRow('mouse', schemaWith([filter]), words)).toBeNull()
    expect(pointerRow('mouse', schemaWith([{ ...pointer, phase: 2 }]), words)).toBeNull()
  })
})
