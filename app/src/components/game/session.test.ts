// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { GameInfo, Stats } from '@/emu'
import { FF_DEFAULT } from '@/lib/speeds'
import {
  crashReport,
  gameSettingsFrom,
  hudSpeed,
  pageBackground,
  shownSpeed,
  speedShown,
} from './session'

describe('pageBackground', () => {
  it('is transparent over the native video, the ground in the webview', () => {
    expect(pageBackground('native')).toBe('transparent')
    expect(pageBackground('webview')).toBe('var(--bg)')
  })
})

describe('hudSpeed', () => {
  const four = { kind: 'factor', value: 4 } as const
  const at = (speed: typeof four | { kind: 'max' }, measuredSpeed: number | null) => ({
    speed,
    measuredSpeed,
  })
  it('names the speed asked while the game keeps up, or before it is measured', () => {
    expect(hudSpeed(four, at(four, 3.9))).toEqual(four)
    expect(hudSpeed(four, at(four, 3.4))).toEqual(four)
    expect(hudSpeed(four, at(four, null))).toEqual(four)
    expect(hudSpeed(four, null)).toEqual(four)
  })
  it('names the speed reached, to a tenth, when the game stays well under it', () => {
    expect(hudSpeed(four, at(four, 1.0833))).toEqual({ kind: 'factor', value: 1.1 })
    expect(hudSpeed(four, at(four, 3.3))).toEqual({ kind: 'factor', value: 3.3 })
  })
  it('never reads a rate measured at another speed', () => {
    expect(hudSpeed(four, at({ kind: 'factor', value: 1 } as never, 1))).toEqual(four)
    expect(hudSpeed(four, at({ kind: 'max' }, 1))).toEqual(four)
  })
  it('leaves Max as it is', () => {
    expect(hudSpeed({ kind: 'max' }, at({ kind: 'max' }, 1.2))).toEqual({ kind: 'max' })
  })
})

describe('speedShown', () => {
  it('hides the chip at 1×', () => {
    expect(speedShown(false, { kind: 'factor', value: 1 })).toBe(false)
  })
  it('shows it at any other speed or while fast forward is held', () => {
    expect(speedShown(false, { kind: 'factor', value: 2 })).toBe(true)
    expect(speedShown(false, { kind: 'max' })).toBe(true)
    expect(speedShown(true, { kind: 'factor', value: 1 })).toBe(true)
  })
})

describe('shownSpeed', () => {
  const one = { kind: 'factor', value: 1 } as const
  const four = { kind: 'factor', value: 4 } as const
  it('says nothing at 1×', () => {
    expect(shownSpeed(false, one, four, null)).toBeNull()
  })
  it('names the speed set, or fast forward’s while held, as the game reaches it', () => {
    expect(shownSpeed(false, four, one, null)).toEqual(four)
    expect(shownSpeed(true, one, four, null)).toEqual(four)
    expect(shownSpeed(true, one, four, { speed: four, measuredSpeed: 1.1 })).toEqual({
      kind: 'factor',
      value: 1.1,
    })
  })
})

describe('gameSettingsFrom', () => {
  it('falls back to the defaults', () => {
    expect(gameSettingsFrom([])).toEqual({
      ffSpeed: FF_DEFAULT,
      rewind: false,
      undoAllowed: true,
      colourBlind: 'none',
      smoothing: 'light',
      fpsCounter: false,
      mouseTilt: false,
    })
  })
  it('reads the rows', () => {
    const s = gameSettingsFrom([
      { key: 'speed.ffval', value: 'max' },
      { key: 'saves.undo', value: false },
      { key: 'speed.rew', value: true },
      { key: 'a11y.cblind', value: 'deutan' },
      { key: 'video.filter', value: 'soft' },
      { key: 'video.fps', value: true },
      { key: 'pad.gyro', value: 'mouse' },
    ])
    expect(s.fpsCounter).toBe(true)
    expect(s.mouseTilt).toBe(true)
    expect(s.ffSpeed).toEqual({ kind: 'max' })
    expect(s.undoAllowed).toBe(false)
    expect(s.rewind).toBe(true)
    expect(s.colourBlind).toBe('deutan')
    expect(s.smoothing).toBe('soft')
  })
})

describe('crashReport', () => {
  const game: GameInfo = {
    id: 'gba:0a',
    title: 'Pocket Quest',
    console: 'Game Boy Advance',
    consoleId: 'gba',
    core: 'mgba',
    resumable: false,
    newestSave: null,
    newestSaveKind: null,
    autosaveOnExit: true,
    quickSlot: 1,
    stateLoadBlock: null,
    speed: { kind: 'factor', value: 1 },
    stallMs: 5000,
  }
  const now = new Date(Date.UTC(2026, 10, 18, 12, 0, 0))
  it('names the game, the frames and the time', () => {
    const stats: Stats = {
      running: true,
      emuFps: 59.73,
      targetFps: 60,
      measuredSpeed: null,
      rewindSeconds: 0,
      speed: null,
      paused: false,
      frames: 1200,
      autoSavedAt: 1000,
      unsaved: true,
    }
    expect(crashReport(game, stats, now)).toEqual({
      console: 'gba',
      at: 1000,
      detail: 'Pocket Quest · mgba\nframes 1200 · 59.7 / 60 FPS\n2026-11-18T12:00:00.000Z',
    })
  })
  it('works before the first stats', () => {
    expect(crashReport(game, null, now).detail).toBe(
      'Pocket Quest · mgba\nframes 0 · 0 / 0 FPS\n2026-11-18T12:00:00.000Z',
    )
  })
})
