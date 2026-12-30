// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { SettingEntry, SettingRow, SettingsSchema } from '@/emu'
import { nativeAvailable, videoMode } from '@/lib/videoMode'
import {
  cardPreview,
  chosenFileName,
  chosenList,
  hasRuntimeOptions,
  offeredOptions,
  onlyHere,
  optionUnavailable,
  rowState,
  rowValue,
  runtimeOptions,
  SURROUND_PREVIEWS,
  swatchKey,
} from './settingRowModel'

// The bridge reads Tauri's globals when it loads; these functions never call it.
vi.mock('@/emu', () => ({ emu: {} }))

const entry = (over: Partial<SettingEntry> = {}): SettingEntry => ({
  key: 'video.fps',
  page: 'video',
  kind: { type: 'toggle' },
  default: false,
  levels: ['default', 'global', 'console', 'game', 'session'],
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
const schema: SettingsSchema = {
  device: 'desktop',
  currentPhase: 1,
  pages: ['video'],
  groups: [],
  sections: [],
  entries: [],
}
const row = (source: SettingRow['source'], value: SettingRow['value'] = true): SettingRow => ({
  key: 'video.fps',
  value,
  source,
  changed: source !== 'default',
})

describe('onlyHere', () => {
  const phone: SettingsSchema = { ...schema, device: 'phone' }
  it('badges a per-device row with this device', () => {
    expect(onlyHere(entry({ perDevice: true }), phone)).toBe('phone')
    expect(onlyHere(entry({ perDevice: false }), phone)).toBeNull()
  })

  it('never badges a row this device does not have (library.watch on a phone)', () => {
    const desktopOnly = entry({ perDevice: true, platform: 'desktop' })
    expect(onlyHere(desktopOnly, phone)).toBeNull()
    expect(onlyHere(desktopOnly, schema)).toBe('desktop')
  })
})

describe('rowState', () => {
  it('marks a value set at the level edited as changed here, resetting to «Tutti i giochi»', () => {
    const s = rowState(entry(), row('console'), schema, 'console', true)
    expect(s).toMatchObject({ changedHere: true, inheritedFrom: null, fallback: 'global' })
  })

  it('a list of folders is marked changed but never reset; every other kind can be', () => {
    const folders = entry({ key: 'library.folders', kind: { type: 'folders' }, default: [] })
    expect(rowState(folders, row('global', ['A']), schema, 'global', false)).toMatchObject({
      changedHere: true,
      noReset: true,
    })
    expect(rowState(entry(), row('global'), schema, 'global', false).noReset).toBe(false)
  })

  it('resets to the default at «Tutti i giochi»', () => {
    expect(rowState(entry(), row('global'), schema, 'global', true).fallback).toBeNull()
  })

  it('names the level an inherited value comes from, only with a scope bar', () => {
    expect(rowState(entry(), row('global'), schema, 'console', true).inheritedFrom).toBe('global')
    expect(rowState(entry(), row('global'), schema, 'console', false).inheritedFrom).toBeNull()
    // A default value at a console or game level is «Come in «Tutti i giochi»» (r11 livelli).
    expect(rowState(entry(), row('default'), schema, 'console', true).inheritedFrom).toBe('global')
    expect(rowState(entry(), row('default'), schema, 'game', true).inheritedFrom).toBe('global')
    expect(rowState(entry(), row('default'), schema, 'global', true).inheritedFrom).toBeNull()
  })

  it('locks a row its level does not accept, and never shows it changed', () => {
    const globalOnly = entry({ levels: ['default', 'global'] })
    const s = rowState(globalOnly, row('console'), schema, 'console', true)
    expect(s).toMatchObject({
      reason: 'settingsUi.lockedGlobal',
      disabled: true,
      changedHere: false,
    })
  })

  it('locks a row on a console whose emulator has no equivalent, and only there', () => {
    const frameskip = entry({ key: 'perf.frameskip', unsupportedConsoles: ['nds', '3ds'] })
    const at = (console: 'gba' | 'nds' | null) =>
      rowState(frameskip, row('global'), schema, 'console', true, console)
    expect(at('nds')).toMatchObject({ reason: 'settingsUi.lockedConsole', disabled: true })
    expect(at('gba').reason).toBeNull()
    expect(at(null).reason).toBeNull()
  })

  it('says the row is about other consoles, not that the emulator lacks it', () => {
    const screens = entry({ key: 'screens.cycle', consoles: ['nds', '3ds'] })
    expect(rowState(screens, row('global'), schema, 'console', true, 'gba').reason).toBe(
      'settingsUi.lockedOtherConsole',
    )
  })

  it('disables a row with no backend yet without a lock reason', () => {
    // `wired: false` comes from the catalogue (Rust): every action, and values nothing reads.
    const action = entry({
      key: 'about.log',
      kind: { type: 'action', style: 'button' },
      wired: false,
    })
    const unread = entry({ key: 'video.fps', wired: false })
    for (const e of [action, unread])
      expect(rowState(e, undefined, schema, 'global', false)).toMatchObject({
        reason: null,
        notYet: true,
        disabled: true,
      })
    expect(rowState(entry(), undefined, schema, 'global', false).notYet).toBe(false)
  })
})

describe('row values', () => {
  it('falls back to the default without a stored row', () => {
    expect(rowValue(entry({ default: true }), undefined)).toBe(true)
    expect(rowValue(entry(), row('global', false))).toBe(false)
  })

  it('shows the video method in use where Accelerated is missing (#472)', () => {
    const path = entry({ key: 'video.path', default: 'accelerated' })
    nativeAvailable.value = true
    expect(rowValue(path, row('global', 'accelerated'))).toBe('accelerated')
    nativeAvailable.value = false
    videoMode.value = 'webview'
    expect(rowValue(path, row('global', 'accelerated'))).toBe('compatible')
  })

  it('reads a list, anything else as none chosen', () => {
    expect(chosenList(['a', 'b'])).toEqual(['a', 'b'])
    expect(chosenList('a')).toEqual([])
    expect(chosenList(null)).toEqual([])
  })
})

describe('card previews and swatches', () => {
  it('draws the background cards as a11-009: Nero the letterbox, the others the cover’s colours', () => {
    expect(cardPreview('video.surround', 'black', 3)).toBe('var(--letterbox)')
    expect(cardPreview('video.surround', 'cover', 0)).toBe(
      'linear-gradient(135deg, var(--cover-1), var(--cover-3))',
    )
    expect(cardPreview('video.surround', 'builtin', 1)).toBe(
      'linear-gradient(135deg, var(--cover-3), var(--cover-2))',
    )
    expect(cardPreview('video.surround', 'image', 2)).toBe(
      'linear-gradient(135deg, var(--cover-2), var(--cover-1))',
    )
    // No colour of their own: every preview a token or the cover's colours.
    for (const bg of Object.values(SURROUND_PREVIEWS)) expect(bg).not.toMatch(/#|rgb|hsl/)
  })

  it('draws the chosen image over the preview of «La tua immagine», the preview alone without one', () => {
    const tile = cardPreview('video.surround', 'image', 4, 'http://emu.localhost/thumb.jpg')
    expect(tile).toContain('url("http://emu.localhost/thumb.jpg")')
    expect(tile).toContain(SURROUND_PREVIEWS.image)
    expect(cardPreview('video.surround', 'image', 4)).toBe(SURROUND_PREVIEWS.image)
    expect(cardPreview('video.surround', 'black', 0, 'http://emu.localhost/thumb.jpg')).toBe(
      SURROUND_PREVIEWS.black,
    )
  })

  it('draws each preset in the cover’s colours, no two alike', () => {
    const ids = ['faithful', 'performance', 'quality', 'battery']
    const drawn = ids.map((id, i) => cardPreview('presets.preset', id, i))
    expect(drawn.every(bg => bg.includes('var(--cover-'))).toBe(true)
    expect(new Set(drawn).size).toBe(ids.length)
  })

  it('gives other cards two of the cover’s colours by position, round the list', () => {
    expect(cardPreview('fx.fxpick', 'crt', 0)).toBe(cardPreview('fx.fxpick', 'lcd', 6))
    expect(cardPreview('fx.fxpick', 'crt', 0)).not.toBe(cardPreview('fx.fxpick', 'crt', 1))
    expect(cardPreview('fx.fxpick', 'crt', 4)).toContain('var(--cover-')
  })

  it('names a swatch by its hex without the #', () => {
    expect(swatchKey('general.accent', '#705de3')).toBe('settings.general.accent.swatch.705de3')
  })
})

describe('chosenFileName', () => {
  it('keeps the last part of a path, with either separator', () => {
    expect(chosenFileName('C:\\fx\\crt.slangp')).toBe('crt.slangp')
    expect(chosenFileName('/home/me/fx/lcd.slangp')).toBe('lcd.slangp')
    expect(chosenFileName('')).toBe('')
    expect(chosenFileName(null)).toBe('')
    expect(chosenFileName(true)).toBe('')
  })
})

describe('offeredOptions', () => {
  it('drops the options of another device, and has none for a row that is not a choice', () => {
    const choice = entry({
      kind: {
        type: 'choice',
        style: 'cards',
        options: ['black', 'blur', 'image'],
        moreAtRuntime: false,
      },
      hiddenOptions: ['blur'],
    })
    expect(offeredOptions(choice)).toEqual(['black', 'image'])
    expect(offeredOptions(entry({ kind: { type: 'multi', options: ['a', 'b'] } }))).toEqual([
      'a',
      'b',
    ])
    expect(offeredOptions(entry())).toEqual([])
  })
})

describe('runtimeOptions', () => {
  it('adds the devices found after the fixed options, each once', () => {
    const out = entry({
      key: 'audio.out',
      kind: { type: 'choice', style: 'list', options: ['system'], moreAtRuntime: true },
    })
    expect(hasRuntimeOptions(out)).toBe(true)
    expect(hasRuntimeOptions(entry())).toBe(false)
    expect(
      runtimeOptions(['system'], ['Speakers', '', 'system', 'Headphones', 'Speakers']),
    ).toEqual(['Speakers', 'Headphones'])
  })
})

describe('optionUnavailable', () => {
  const pointer = entry({
    key: 'pad.pointer',
    kind: {
      type: 'choice',
      style: 'list',
      options: ['mouse', 'right_stick'],
      moreAtRuntime: false,
    },
    unavailableOptions: [{ option: 'right_stick', consoles: ['3ds'] }],
  })

  it('locks the option for the console that cannot use it, and only there', () => {
    expect(optionUnavailable(pointer, 'right_stick', '3ds')).toBe(true)
    expect(optionUnavailable(pointer, 'right_stick', 'nds')).toBe(false)
    expect(optionUnavailable(pointer, 'mouse', '3ds')).toBe(false)
  })

  it('leaves every option open without a console, and on a row with no such option', () => {
    expect(optionUnavailable(pointer, 'right_stick', null)).toBe(false)
    expect(optionUnavailable(entry(), 'right_stick', '3ds')).toBe(false)
  })
})
