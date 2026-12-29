// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { SlotInfo, Stats } from '@/emu'
import {
  asksBeforeClose,
  CloseAnswer,
  exitSaveOf,
  quickSlotOf,
  resumePoint,
  savedOnClose,
} from './closeAsk'

vi.mock('@/emu', () => ({ isAutoSlot: (s: number) => [0, 102, 103, 104, 105].includes(s) }))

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
    expect(asksBeforeClose(stats({ unsaved: true }), false)).toBe(true)
    expect(asksBeforeClose(stats({ unsaved: false }), false)).toBe(false)
  })

  it('never asks with no game running', () => {
    expect(asksBeforeClose(stats({ running: false, unsaved: true }), false)).toBe(false)
  })

  it('asks when the stats could not be read', () => {
    expect(asksBeforeClose(null, false)).toBe(true)
  })

  it('never asks with saves.autoexit on: the close saves', () => {
    expect(asksBeforeClose(stats({ unsaved: true }), true)).toBe(false)
    expect(asksBeforeClose(null, true)).toBe(false)
  })
})

describe('exitSaveOf', () => {
  it('«Salva e chiudi» writes the quick slot, «Chiudi senza salvare» nothing, «Annulla» closes nothing', () => {
    expect(exitSaveOf(CloseAnswer.Save)).toBe('quickSlot')
    expect(exitSaveOf(CloseAnswer.Discard)).toBe('skip')
    expect(exitSaveOf(CloseAnswer.Cancel)).toBeNull()
  })
})

describe('savedOnClose', () => {
  it('is an automatic save only as saves.autoexit says, the quick slot for «Salva e chiudi»', () => {
    expect(savedOnClose('setting', true)).toBe('auto')
    expect(savedOnClose('setting', false)).toBeNull()
    expect(savedOnClose('quickSlot', false)).toBe('quick')
    expect(savedOnClose('quickSlot', true)).toBe('quick')
    expect(savedOnClose('skip', true)).toBeNull()
    expect(savedOnClose('skip', false)).toBeNull()
  })

  it('no automatic save while Rust holds the game (the resume question, the opening scene)', () => {
    expect(savedOnClose('setting', true, true)).toBeNull()
    expect(savedOnClose('quickSlot', true, true)).toBe('quick')
  })

  it('writes nothing at all, the in-game save included, for the way out of the resume question', () => {
    expect(savedOnClose('nothing', true)).toBe('nothing')
    expect(savedOnClose('nothing', false)).toBe('nothing')
  })
})

describe('resumePoint', () => {
  const slot = (n: number, savedAt: number | null): SlotInfo => ({
    slot: n,
    savedAt,
    thumbUrl: null,
  })

  it('is the newest save’s time, and whether it is an automatic one', () => {
    expect(resumePoint([slot(0, 5000), slot(1, 9000)])).toEqual({ at: 9000, auto: false })
    expect(resumePoint([slot(0, 5000), slot(103, 7000), slot(1, null)])).toEqual({
      at: 7000,
      auto: true,
    })
  })

  it('names the quick slot and whether it holds a save', () => {
    const slots = [slot(0, 5000), slot(1, 9000), slot(2, null)]
    expect(quickSlotOf(slots, 1)).toEqual({ slot: 1, taken: true })
    expect(quickSlotOf(slots, 2)).toEqual({ slot: 2, taken: false })
    expect(quickSlotOf(slots, null)).toBeNull()
    expect(quickSlotOf(null, 1)).toBeNull()
  })

  it('is none when no slot holds a save', () => {
    expect(resumePoint([slot(0, null), slot(1, null)])).toBe('none')
    expect(resumePoint([])).toBe('none')
  })

  it('is unknown when the slots could not be read', () => {
    expect(resumePoint(null)).toBe('unknown')
  })
})
