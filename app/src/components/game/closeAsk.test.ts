import { describe, expect, it } from 'vitest'
import type { SlotInfo, Stats } from '@/emu'
import { asksBeforeClose, CloseAnswer, exitSaveOf, resumePoint, writesAutoSave } from './closeAsk'

const stats = (over: Partial<Stats>) =>
  ({
    running: true,
    emuFps: 60,
    targetFps: 60,
    measuredSpeed: null,
    rewindSeconds: 0,
    speed: null,
    paused: true,
    frames: 10,
    autoSavedAt: null,
    unsaved: false,
    ...over,
  }) as Stats

describe('asksBeforeClose', () => {
  it('asks only when the game moved since the last quick save or load', () => {
    expect(asksBeforeClose(stats({ unsaved: true }))).toBe(true)
    expect(asksBeforeClose(stats({ unsaved: false }))).toBe(false)
  })

  it('never asks with no game running', () => {
    expect(asksBeforeClose(stats({ running: false, unsaved: true }))).toBe(false)
  })

  it('asks when the stats could not be read', () => {
    expect(asksBeforeClose(null)).toBe(true)
  })
})

describe('exitSaveOf', () => {
  it('«Salva e chiudi» writes the auto quick save, «Chiudi senza salvare» leaves it, «Annulla» closes nothing', () => {
    expect(exitSaveOf(CloseAnswer.Save)).toBe('write')
    expect(exitSaveOf(CloseAnswer.Discard)).toBe('skip')
    expect(exitSaveOf(CloseAnswer.Cancel)).toBeNull()
  })
})

describe('writesAutoSave', () => {
  it('follows saves.autoexit only when the close does not decide', () => {
    expect(writesAutoSave('setting', true)).toBe(true)
    expect(writesAutoSave('setting', false)).toBe(false)
    expect(writesAutoSave('write', false)).toBe(true)
    expect(writesAutoSave('write', true)).toBe(true)
    expect(writesAutoSave('skip', true)).toBe(false)
    expect(writesAutoSave('skip', false)).toBe(false)
  })
})

describe('resumePoint', () => {
  const slot = (n: number, savedAt: number | null): SlotInfo => ({
    slot: n,
    savedAt,
    thumbUrl: null,
  })

  it('is the auto quick save’s time, whatever the numbered slots hold', () => {
    expect(resumePoint([slot(0, 5000), slot(1, 9000)], 0)).toEqual({ at: 5000 })
  })

  it('is none when the auto slot is empty or not listed', () => {
    expect(resumePoint([slot(0, null), slot(1, 9000)], 0)).toBe('none')
    expect(resumePoint([slot(1, 9000)], 0)).toBe('none')
    expect(resumePoint([], 0)).toBe('none')
  })

  it('is unknown when the slots could not be read', () => {
    expect(resumePoint(null, 0)).toBe('unknown')
  })
})
