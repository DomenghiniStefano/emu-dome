// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { SettingEntry, SettingKind } from '@/emu'
import { MAX_IN_PLACE, stepOption, stepsInPlace, toggled, tvStep } from './tvStep'

// The bridge reads Tauri's globals when it loads; these functions never call it.
vi.mock('@/emu', () => ({ emu: {} }))

const entry = (kind: SettingKind, over: Partial<SettingEntry> = {}): SettingEntry => ({
  key: 'video.fps',
  page: 'video',
  kind,
  default: null,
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
const list = (n: number, moreAtRuntime = false): SettingKind => ({
  type: 'choice',
  style: 'list',
  options: Array.from({ length: n }, (_, i) => `o${i}`),
  moreAtRuntime,
})

describe('tvStep', () => {
  it('flips a switch', () => {
    expect(tvStep(entry({ type: 'toggle' }), true, 1)).toBe(false)
    expect(tvStep(entry({ type: 'toggle' }), null, -1)).toBe(true)
  })
  it('steps a short list round its ends', () => {
    expect(tvStep(entry(list(3)), 'o2', 1)).toBe('o0')
    expect(tvStep(entry(list(3)), 'o0', -1)).toBe('o2')
  })
  it('leaves a long list, one that grows at run time and the radios to the row', () => {
    expect(tvStep(entry(list(MAX_IN_PLACE + 1)), 'o0', 1)).toBeNull()
    expect(tvStep(entry(list(3, true)), 'o0', 1)).toBeNull()
    const segments: SettingKind = {
      type: 'choice',
      style: 'segments',
      options: ['a', 'b'],
      moreAtRuntime: false,
    }
    expect(tvStep(entry(segments), 'a', 1)).toBeNull()
    expect(
      tvStep(
        entry({ type: 'slider', min: 0, max: 10, step: 1, unit: 'percent', values: [] }),
        5,
        1,
      ),
    ).toBeNull()
  })
  it("skips an option the console's games cannot use, as the list disables it", () => {
    const e = entry(list(3), {
      unavailableOptions: [{ option: 'o1', consoles: ['3ds'] }],
    })
    expect(tvStep(e, 'o0', 1, '3ds')).toBe('o2')
    expect(tvStep(e, 'o2', -1, '3ds')).toBe('o0')
    // At «Tutti i giochi» (no console) the option is fine.
    expect(tvStep(e, 'o0', 1)).toBe('o1')
  })
  it('counts only the options this device offers', () => {
    const e = entry(list(MAX_IN_PLACE + 1), { hiddenOptions: ['o0'] })
    expect(tvStep(e, 'o1', -1)).toBe('o5')
  })
})

describe('stepOption', () => {
  const opts = (...ids: string[]) => ids.map(id => ({ id, notYet: id.startsWith('x') }))

  it('skips the options not pickable yet', () => {
    expect(stepOption(opts('a', 'x1', 'b'), 'a', 1)).toBe('b')
    expect(stepOption(opts('a', 'x1', 'b'), 'a', -1)).toBe('b')
  })
  it('null when nothing else can be picked', () => {
    expect(stepOption(opts('a'), 'a', 1)).toBeNull()
    expect(stepOption(opts('a', 'x1'), 'a', 1)).toBeNull()
    expect(stepOption([], 'a', 1)).toBeNull()
  })
  it('from a value not listed, ▶ picks the first and ◀ the last', () => {
    expect(stepOption(opts('a', 'b'), '', 1)).toBe('a')
    expect(stepOption(opts('a', 'b'), '', -1)).toBe('b')
  })
  it('toggled', () => {
    expect(toggled(true)).toBe(false)
    expect(toggled(null)).toBe(true)
  })
})

describe('stepsInPlace', () => {
  const styled = (style: 'segments' | 'cards'): SettingKind => ({
    type: 'choice',
    style,
    options: ['a', 'b', 'c'],
    moreAtRuntime: false,
  })
  it('a switch, a slider, the colours, segments and a short list change with ◀ ▶', () => {
    expect(stepsInPlace(entry({ type: 'toggle' }))).toBe(true)
    expect(
      stepsInPlace(
        entry({ type: 'slider', min: 0, max: 100, step: 5, unit: 'percent', values: [] }),
      ),
    ).toBe(true)
    expect(stepsInPlace(entry({ type: 'colour', swatches: ['#fff'] }))).toBe(true)
    expect(stepsInPlace(entry(styled('segments')))).toBe(true)
    expect(stepsInPlace(entry(list(3)))).toBe(true)
  })
  it('choice cards, presets, buttons, files and long lists only move', () => {
    expect(stepsInPlace(entry(styled('cards')))).toBe(false)
    expect(stepsInPlace(entry({ type: 'apply', options: ['a'] }))).toBe(false)
    expect(stepsInPlace(entry({ type: 'action', style: 'button' }))).toBe(false)
    expect(stepsInPlace(entry({ type: 'file' }))).toBe(false)
    expect(stepsInPlace(entry(list(MAX_IN_PLACE + 1)))).toBe(false)
    expect(stepsInPlace(entry(list(3, true)))).toBe(false)
  })
})
