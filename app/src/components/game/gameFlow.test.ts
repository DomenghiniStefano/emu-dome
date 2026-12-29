// The game flow's watchdogs (E11 hang, E12 slow): module-level state, reset by `gameStarted`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Stats } from '@/emu'
import { SLOW_MS, flow, gameStarted, sample, sceneDived, untilDived } from './gameFlow'

// What Rust sends in `GameInfo.stallMs`: a 2D core's limit, and one that compiles shaders on its
// emulation thread (`CoreProfile::stall_ms`). The values only stand for the two cases.
const STALL_MS = 5000
const LONG_STALL_MS = 30_000

const stats = (frames: number, over: Partial<Stats> = {}): Stats => ({
  running: true,
  emuFps: 60,
  targetFps: 60,
  measuredSpeed: null,
  rewindSeconds: 0,
  speed: { kind: 'factor', value: 1 },
  paused: false,
  frames,
  autoSavedAt: null,
  unsaved: true,
  ...over,
})
const slow = (frames: number) => stats(frames, { emuFps: 40 })

beforeEach(() => gameStarted(STALL_MS))

describe('E11: the core stops answering', () => {
  it('frames standing still for the core’s limit while running is a hang, not a moment before', () => {
    expect(sample(stats(10), true, 0)).toBeNull()
    expect(sample(stats(10), true, STALL_MS - 1)).toBeNull()
    expect(sample(stats(10), true, STALL_MS)).toBe('hang')
  })

  it('frames moving reset the clock', () => {
    sample(stats(10), true, 0)
    sample(stats(11), true, STALL_MS - 1)
    expect(sample(stats(11), true, STALL_MS + 100)).toBeNull()
    expect(sample(stats(11), true, 2 * STALL_MS - 1)).toBe('hang')
  })

  it('paused, a menu open or the core not running is never a hang, and restarts the clock', () => {
    sample(stats(10), true, 0)
    expect(sample(stats(10), false, STALL_MS * 3)).toBeNull()
    expect(sample(stats(10, { running: false }), true, STALL_MS * 4)).toBeNull()
    // Running again: the still frames count from the last paused sample.
    expect(sample(stats(10), true, STALL_MS * 4 + STALL_MS - 1)).toBeNull()
    expect(sample(stats(10), true, STALL_MS * 5)).toBe('hang')
  })

  it('the core paused by Rust is never a hang, whatever paused it (a toolbar panel, the background)', () => {
    // The interface thinks the game runs (a toolbar panel's pause is not in its `running`), Rust
    // says the core is paused: the frames stand still on purpose.
    sample(stats(10), true, 0)
    expect(sample(stats(10, { paused: true }), true, STALL_MS * 4)).toBeNull()
    // Resumed: the clock starts from the last paused sample.
    expect(sample(stats(10), true, STALL_MS * 4 + STALL_MS - 1)).toBeNull()
    expect(sample(stats(10), true, STALL_MS * 5)).toBe('hang')
  })

  it('a slow core’s frame longer than a 2D core’s limit is no hang, a longer stand-still is', () => {
    gameStarted(LONG_STALL_MS)
    sample(stats(10), true, 0)
    // Shaders compiling: well past the short limit, frames still.
    expect(sample(stats(10), true, STALL_MS * 2)).toBeNull()
    expect(sample(stats(10), true, LONG_STALL_MS - 1)).toBeNull()
    // The frame ends: the clock starts again.
    expect(sample(stats(11), true, LONG_STALL_MS + 1)).toBeNull()
    expect(sample(stats(11), true, 2 * LONG_STALL_MS)).toBeNull()
    expect(sample(stats(11), true, 2 * LONG_STALL_MS + 1)).toBe('hang')
  })

  it('the limit is the one of the game that started last', () => {
    gameStarted(LONG_STALL_MS)
    gameStarted(STALL_MS)
    sample(stats(10), true, 0)
    expect(sample(stats(10), true, STALL_MS)).toBe('hang')
  })
})

describe('E12: slower than normal', () => {
  it('under 90% of the target for SLOW_MS at 1× is slow, once per game', () => {
    let f = 0
    expect(sample(slow(f++), true, 0)).toBeNull()
    expect(sample(slow(f++), true, SLOW_MS - 1)).toBeNull()
    expect(sample(slow(f++), true, SLOW_MS)).toBe('slow')
    expect(sample(slow(f++), true, SLOW_MS * 3)).toBeNull()
    // A new game may say it again.
    gameStarted(STALL_MS)
    expect(sample(slow(f++), true, SLOW_MS * 4)).toBeNull()
    expect(sample(slow(f), true, SLOW_MS * 5)).toBe('slow')
  })

  it('back at speed for SLOW_MS is recovered; a moment back is not, and a new episode is slow again', () => {
    let f = 0
    sample(slow(f++), true, 0)
    expect(sample(slow(f++), true, SLOW_MS)).toBe('slow')
    // A blink at speed, then slow again: still the same episode.
    expect(sample(stats(f++), true, SLOW_MS + 1000)).toBeNull()
    expect(sample(slow(f++), true, SLOW_MS + 2000)).toBeNull()
    expect(sample(stats(f++), true, SLOW_MS + 3000)).toBeNull()
    expect(sample(stats(f++), true, 2 * SLOW_MS + 2999)).toBeNull()
    expect(sample(stats(f++), true, 2 * SLOW_MS + 3000)).toBe('recovered')
    expect(sample(stats(f++), true, 4 * SLOW_MS)).toBeNull()
    // Slow again: a new episode.
    sample(slow(f++), true, 5 * SLOW_MS)
    expect(sample(slow(f), true, 6 * SLOW_MS)).toBe('slow')
  })

  it('a pause does not count towards the recovery', () => {
    let f = 0
    sample(slow(f++), true, 0)
    expect(sample(slow(f++), true, SLOW_MS)).toBe('slow')
    sample(stats(f++), true, SLOW_MS + 1)
    expect(sample(stats(f++), false, 3 * SLOW_MS)).toBeNull()
    sample(stats(f++), true, 3 * SLOW_MS + 1)
    expect(sample(stats(f++), true, 4 * SLOW_MS)).toBeNull()
    expect(sample(stats(f), true, 4 * SLOW_MS + 1)).toBe('recovered')
  })

  it('a moment back at speed starts the count again', () => {
    let f = 0
    sample(slow(f++), true, 0)
    sample(stats(f++), true, SLOW_MS - 1)
    expect(sample(slow(f++), true, SLOW_MS)).toBeNull()
    expect(sample(slow(f), true, 2 * SLOW_MS)).toBe('slow')
  })

  it('fast forward, slow motion and Max are never slow', () => {
    let f = 0
    for (const speed of [
      { kind: 'factor', value: 2 },
      { kind: 'factor', value: 0.5 },
      { kind: 'max' },
    ] as const) {
      gameStarted(STALL_MS)
      sample(stats(f++, { emuFps: 10, speed }), true, 0)
      expect(sample(stats(f++, { emuFps: 10, speed }), true, SLOW_MS * 2)).toBeNull()
    }
  })

  it('exactly 90% is not slow, and an unknown target never is', () => {
    let f = 0
    sample(stats(f++, { emuFps: 54 }), true, 0)
    expect(sample(stats(f++, { emuFps: 54 }), true, SLOW_MS * 2)).toBeNull()
    gameStarted(STALL_MS)
    sample(stats(f++, { emuFps: 10, targetFps: 0 }), true, 0)
    expect(sample(stats(f, { emuFps: 10, targetFps: 0 }), true, SLOW_MS * 2)).toBeNull()
  })
})

describe('gameStarted', () => {
  it('clears the previous game’s E11 / E12 dialogs', () => {
    flow.crashed = { console: 'gba', at: null, detail: '' }
    flow.slow = { fps: 40, target: 60 }
    gameStarted(STALL_MS)
    expect(flow.crashed).toBeNull()
    expect(flow.slow).toBeNull()
  })
})

describe('the opening scene’s dive', () => {
  afterEach(() => vi.useRealTimers())

  it('ends when the scene says so, or after its longest, never earlier', async () => {
    vi.useFakeTimers()
    let ended = false
    void untilDived().then(() => (ended = true))
    sceneDived()
    await vi.advanceTimersByTimeAsync(0)
    expect(ended).toBe(true)

    // A scene that never reports: the game shows all the same, at the limit.
    ended = false
    void untilDived().then(() => (ended = true))
    await vi.advanceTimersByTimeAsync(3999)
    expect(ended).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(ended).toBe(true)
  })
})
