import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import type { GameInfo, Stats } from '@/emu'
import { CLOSE_DONE_MS } from '@/design-system/components/game-open'
import { SLOW_MS, flow, gameStarted } from './gameFlow'
import { createGameState } from './gameState'
import { useGameEnding } from './useGameEnding'

const bridge = vi.hoisted(() => ({
  stats: vi.fn(),
  closeGame: vi.fn(),
  saveState: vi.fn(),
  listSlots: vi.fn(),
  currentSlot: vi.fn(),
}))
vi.mock('@/emu', () => ({
  LAST_SLOT: 10,
  isAutoSlot: (s: number) => [0, 102, 103, 104, 105].includes(s),
  emu: {
    stats: bridge.stats,
    closeGame: bridge.closeGame,
    saveState: bridge.saveState,
    listSlots: bridge.listSlots,
    controls: { currentSlot: bridge.currentSlot },
  },
}))

const AUTO_AT = new Date(2026, 0, 5, 14, 5).getTime()
// What Rust's `GameInfo.stallMs` says of a 2D core, and of a core that compiles shaders.
const HANG_MS = 5000
const LONG_HANG_MS = 30_000

const stats = (frames: number, over: Partial<Stats> = {}) =>
  ({
    running: true,
    emuFps: 60,
    targetFps: 60,
    measuredSpeed: null,
    rewindSeconds: 0,
    speed: null,
    paused: false,
    frames,
    ...over,
  }) as Stats

function setup(autosaveOnExit = false) {
  const state = createGameState()
  state.game.value = { title: 'MINISH', consoleId: 'gba', autosaveOnExit } as GameInfo
  let ending!: ReturnType<typeof useGameEnding>
  const wrapper = mount(
    defineComponent({
      setup() {
        ending = useGameEnding(state)
        ending.watchStats()
        return () => h('div')
      },
    }),
  )
  return { state, wrapper, ending }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  // An auto quick save from 14:05 on some day; the question names it.
  bridge.listSlots.mockResolvedValue([{ slot: 0, savedAt: AUTO_AT, thumbUrl: null }])
  bridge.currentSlot.mockResolvedValue(1)
  gameStarted(HANG_MS)
  Object.assign(flow, {
    crashed: null,
    slow: null,
    closing: null,
    closeAsk: null,
    ending: false,
    resumeAsk: false,
  })
})
afterEach(() => vi.useRealTimers())

describe('the stats poll', () => {
  it('asks once at a time: a slow answer is not overtaken by the next tick', async () => {
    let answer!: (s: Stats) => void
    bridge.stats.mockImplementationOnce(() => new Promise<Stats>(r => (answer = r)))
    const { state, wrapper } = setup()
    await vi.advanceTimersByTimeAsync(1600)
    expect(bridge.stats).toHaveBeenCalledOnce()
    answer(stats(10))
    bridge.stats.mockResolvedValue(stats(20))
    await vi.advanceTimersByTimeAsync(500)
    expect(bridge.stats).toHaveBeenCalledTimes(2)
    expect(state.stats.value?.frames).toBe(20)
    wrapper.unmount()
  })

  it('drops an answer for a game that is no longer open', async () => {
    let answer!: (s: Stats) => void
    bridge.stats.mockImplementationOnce(() => new Promise<Stats>(r => (answer = r)))
    const { state, wrapper } = setup()
    await vi.advanceTimersByTimeAsync(500)
    state.game.value = { title: 'KIRBY' } as GameInfo
    answer(stats(10))
    await vi.advanceTimersByTimeAsync(0)
    expect(state.stats.value).toBeNull()
    wrapper.unmount()
  })

  it('a failed read is logged and the next tick asks again', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    bridge.stats.mockRejectedValueOnce(new Error('ipc')).mockResolvedValue(stats(5))
    const { state, wrapper } = setup()
    await vi.advanceTimersByTimeAsync(1000)
    expect(warn).toHaveBeenCalledOnce()
    expect(state.stats.value?.frames).toBe(5)
    warn.mockRestore()
    wrapper.unmount()
  })

  it('frames standing still while the game runs open E11, once, and close the menu', async () => {
    bridge.stats.mockResolvedValue(stats(7))
    const { state, wrapper } = setup()
    await vi.advanceTimersByTimeAsync(HANG_MS + 1000)
    expect(flow.crashed?.console).toBe('gba')
    const first = flow.crashed
    state.menuOpen.value = false
    await vi.advanceTimersByTimeAsync(HANG_MS * 2)
    expect(flow.crashed).toBe(first)
    wrapper.unmount()
  })

  it('a core with a longer limit stands still past the short one without E11 (#248)', async () => {
    gameStarted(LONG_HANG_MS)
    bridge.stats.mockResolvedValue(stats(7))
    const { wrapper } = setup()
    await vi.advanceTimersByTimeAsync(HANG_MS * 3)
    expect(flow.crashed).toBeNull()
    await vi.advanceTimersByTimeAsync(LONG_HANG_MS)
    expect(flow.crashed?.console).toBe('gba')
    wrapper.unmount()
  })

  it('a paused game or an open menu is never a hang', async () => {
    bridge.stats.mockResolvedValue(stats(7))
    const { state, wrapper } = setup()
    state.paused.value = true
    await vi.advanceTimersByTimeAsync(HANG_MS * 2)
    state.paused.value = false
    state.menuOpen.value = true
    await vi.advanceTimersByTimeAsync(HANG_MS * 2)
    expect(flow.crashed).toBeNull()
    wrapper.unmount()
  })

  it('a slow game at 1× opens E12 with what was measured', async () => {
    let f = 0
    bridge.stats.mockImplementation(() =>
      Promise.resolve(stats(f++, { emuFps: 40, speed: { kind: 'factor', value: 1 } })),
    )
    const { wrapper } = setup()
    await vi.advanceTimersByTimeAsync(SLOW_MS + 1000)
    expect(flow.slow).toEqual({ fps: 40, target: 60 })
    wrapper.unmount()
  })

  it('E12 goes by itself once the game is back at speed', async () => {
    let f = 0
    let fps = 40
    bridge.stats.mockImplementation(() =>
      Promise.resolve(stats(f++, { emuFps: fps, speed: { kind: 'factor', value: 1 } })),
    )
    const { wrapper } = setup()
    await vi.advanceTimersByTimeAsync(SLOW_MS + 1000)
    expect(flow.slow).not.toBeNull()
    fps = 60
    await vi.advanceTimersByTimeAsync(SLOW_MS / 2)
    expect(flow.slow).not.toBeNull()
    await vi.advanceTimersByTimeAsync(SLOW_MS)
    expect(flow.slow).toBeNull()
    wrapper.unmount()
  })
})

describe('the game ending', () => {
  it('G14: the closing shows while the core saves, at least 400 ms, then the game is gone', async () => {
    let done!: () => void
    bridge.closeGame.mockImplementation(() => new Promise<void>(r => (done = r)))
    const { state, ending, wrapper } = setup(true)
    state.menuOpen.value = true
    const closing = ending.close()
    expect(flow.closing).toEqual({ title: 'MINISH', saved: 'auto', game: null })
    expect(bridge.closeGame).toHaveBeenCalledWith('setting')
    expect(state.menuOpen.value).toBe(false)
    // The core's `stopped` while closing on purpose is expected: not E11.
    ending.stopped()
    expect(flow.crashed).toBeNull()
    done()
    await vi.advanceTimersByTimeAsync(399)
    expect(state.game.value).not.toBeNull()
    await vi.advanceTimersByTimeAsync(1)
    await closing
    expect(flow.closing).toBeNull()
    expect(state.game.value).toBeNull()
    wrapper.unmount()
  })

  it('after «Salvato» G14 stays for its whole party, though Rust ends the close sooner', async () => {
    let done!: () => void
    bridge.closeGame.mockImplementation(() => new Promise<void>(r => (done = r)))
    const { state, ending, wrapper } = setup(true)
    const closing = ending.close()
    await vi.advanceTimersByTimeAsync(1000)
    // useClosing's part: `saved` arrives, the party starts.
    flow.closePhase = 'saved'
    flow.savedAt = Date.now()
    await vi.advanceTimersByTimeAsync(600)
    done()
    await vi.advanceTimersByTimeAsync(CLOSE_DONE_MS - 600 - 1)
    expect(flow.closing).not.toBeNull()
    await vi.advanceTimersByTimeAsync(1)
    await closing
    expect(flow.closing).toBeNull()
    expect(state.game.value).toBeNull()
    wrapper.unmount()
  })

  it('«Torna alla libreria» writes nothing, so the closing does not wait to be read', async () => {
    bridge.closeGame.mockResolvedValue(undefined)
    const { state, ending, wrapper } = setup(true)
    const closing = ending.close('nothing')
    expect(flow.closing).toEqual({ title: 'MINISH', saved: 'nothing', game: null })
    expect(bridge.closeGame).toHaveBeenCalledWith('nothing')
    await vi.advanceTimersByTimeAsync(0)
    await closing
    expect(flow.closing).toBeNull()
    expect(state.game.value).toBeNull()
    wrapper.unmount()
  })

  it('a failed close is reported and still goes back to the shell', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    bridge.closeGame.mockRejectedValue(new Error('ipc'))
    const { state, ending, wrapper } = setup()
    const closing = ending.close()
    await vi.advanceTimersByTimeAsync(400)
    await closing
    expect(error).toHaveBeenCalledWith(new Error('ipc'))
    expect(state.game.value).toBeNull()
    error.mockRestore()
    wrapper.unmount()
  })

  it('nothing unsaved: «Chiudi il gioco» closes without asking', async () => {
    bridge.stats.mockResolvedValue(stats(10, { unsaved: false }))
    bridge.closeGame.mockResolvedValue(undefined)
    const { state, ending, wrapper } = setup()
    const closing = ending.requestClose()
    await vi.advanceTimersByTimeAsync(400)
    expect(await closing).toBe(true)
    expect(flow.closeAsk).toBeNull()
    expect(bridge.closeGame).toHaveBeenCalledOnce()
    expect(state.game.value).toBeNull()
    wrapper.unmount()
  })

  it('progress not saved: asks first, naming the newest save it resumes from; «Annulla» keeps the game open', async () => {
    bridge.stats.mockResolvedValue(stats(10, { unsaved: true }))
    const { state, ending, wrapper } = setup()
    const closing = ending.requestClose()
    await vi.advanceTimersByTimeAsync(0)
    expect(flow.closeAsk).toEqual({
      resume: { at: AUTO_AT, auto: true },
      quick: { slot: 1, taken: false },
    })
    // Every slot, automatic and the user's: the newest is where the next open resumes.
    expect(bridge.listSlots).toHaveBeenCalledWith(10)
    // A second press while asked does nothing.
    expect(await ending.requestClose()).toBe(false)
    ending.answerClose('cancel')
    expect(await closing).toBe(false)
    expect(flow.closeAsk).toBeNull()
    expect(bridge.closeGame).not.toHaveBeenCalled()
    expect(bridge.saveState).not.toHaveBeenCalled()
    expect(state.game.value).not.toBeNull()
    wrapper.unmount()
  })

  it('with no save the question says so; with a list that fails it says it does not know', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    bridge.stats.mockResolvedValue(stats(10, { unsaved: true }))
    bridge.listSlots.mockResolvedValueOnce([{ slot: 0, savedAt: null, thumbUrl: null }])
    const { ending, wrapper } = setup()
    const none = ending.requestClose()
    await vi.advanceTimersByTimeAsync(0)
    expect(flow.closeAsk).toEqual({ resume: 'none', quick: { slot: 1, taken: false } })
    ending.answerClose('cancel')
    await none

    bridge.listSlots.mockRejectedValueOnce(new Error('ipc'))
    const unknown = ending.requestClose()
    await vi.advanceTimersByTimeAsync(0)
    expect(flow.closeAsk).toEqual({ resume: 'unknown', quick: null })
    expect(error).toHaveBeenCalledWith(new Error('ipc'))
    ending.answerClose('cancel')
    await unknown
    error.mockRestore()
    wrapper.unmount()
  })

  it('«Chiudi senza salvare» closes writing no state', async () => {
    bridge.stats.mockResolvedValue(stats(10, { unsaved: true }))
    bridge.closeGame.mockResolvedValue(undefined)
    const { state, ending, wrapper } = setup()
    const closing = ending.requestClose()
    await vi.advanceTimersByTimeAsync(0)
    ending.answerClose('discard')
    await vi.advanceTimersByTimeAsync(0)
    // G14 lists no state: none is written.
    expect(flow.closing).toEqual({ title: 'MINISH', saved: null, game: null })
    await vi.advanceTimersByTimeAsync(400)
    expect(await closing).toBe(true)
    expect(bridge.closeGame).toHaveBeenCalledOnce()
    expect(bridge.closeGame).toHaveBeenCalledWith('skip')
    expect(bridge.saveState).not.toHaveBeenCalled()
    expect(state.game.value).toBeNull()
    wrapper.unmount()
  })

  it("«Salva e chiudi» closes writing the quick slot, in Rust's close", async () => {
    bridge.stats.mockResolvedValue(stats(10, { unsaved: true }))
    bridge.closeGame.mockResolvedValue(undefined)
    const { state, ending, wrapper } = setup(false)
    state.comboSlot.value = 3
    const closing = ending.requestClose()
    await vi.advanceTimersByTimeAsync(0)
    ending.answerClose('save')
    await vi.advanceTimersByTimeAsync(0)
    // Rust's close writes it, with the in-game save: no quick save asked for first.
    expect(bridge.saveState).not.toHaveBeenCalled()
    expect(flow.closing).toEqual({ title: 'MINISH', saved: 'quick', game: null })
    await vi.advanceTimersByTimeAsync(400)
    expect(await closing).toBe(true)
    expect(bridge.closeGame).toHaveBeenCalledOnce()
    expect(bridge.closeGame).toHaveBeenCalledWith('quickSlot')
    expect(state.game.value).toBeNull()
    wrapper.unmount()
  })

  it('with saves.autoexit on there is no question: the close saves', async () => {
    bridge.stats.mockResolvedValue(stats(10, { unsaved: true }))
    bridge.closeGame.mockResolvedValue(undefined)
    const { ending, wrapper } = setup(true)
    const closing = ending.requestClose()
    await vi.advanceTimersByTimeAsync(400)
    expect(await closing).toBe(true)
    expect(flow.closeAsk).toBeNull()
    expect(bridge.closeGame).toHaveBeenCalledWith('setting')
    wrapper.unmount()
  })

  it('with nothing to ask, the close follows saves.autoexit', async () => {
    bridge.stats.mockResolvedValue(stats(10, { unsaved: false }))
    bridge.closeGame.mockResolvedValue(undefined)
    const { ending, wrapper } = setup(false)
    const closing = ending.requestClose()
    await vi.advanceTimersByTimeAsync(400)
    expect(await closing).toBe(true)
    expect(bridge.closeGame).toHaveBeenCalledWith('setting')
    expect(bridge.listSlots).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('the game gone while asked (the window closed) drops the question', async () => {
    bridge.stats.mockResolvedValue(stats(10, { unsaved: true }))
    const { ending, wrapper } = setup()
    const closing = ending.requestClose()
    await vi.advanceTimersByTimeAsync(0)
    ending.end()
    expect(await closing).toBe(false)
    expect(flow.closeAsk).toBeNull()
    expect(bridge.closeGame).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('the core stopping by itself is E11; during the close flow (#86) it is not', () => {
    const { ending, wrapper } = setup()
    flow.ending = true
    ending.stopped()
    expect(flow.crashed).toBeNull()
    flow.ending = false
    ending.stopped()
    expect(flow.crashed?.console).toBe('gba')
    wrapper.unmount()
  })
})
