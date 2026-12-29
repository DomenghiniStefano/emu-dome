// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import type { ClosingProgress } from '@/emu'
import { flow } from '@/components/game/gameFlow'
import type { Toasts } from '@/composables/useToasts'
import { useClosing } from './useClosing'

const bridge = vi.hoisted(() => ({
  listener: null as null | ((p: ClosingProgress) => void),
  closeWait: vi.fn(),
  closeAnyway: vi.fn(),
}))
vi.mock('@/emu', () => ({
  emu: {
    onClosing: (cb: (p: ClosingProgress) => void) => {
      bridge.listener = cb
      return Promise.resolve(() => {})
    },
    closeWait: bridge.closeWait,
    closeAnyway: bridge.closeAnyway,
  },
}))

async function setup() {
  const toasts = { notify: vi.fn(), fail: vi.fn(), failWith: vi.fn() }
  const closing = effectScope().run(() => useClosing(toasts as unknown as Toasts))!
  await closing.listen()
  const send = (p: ClosingProgress) => bridge.listener?.(p)
  return { closing, toasts, send }
}

beforeEach(() => {
  vi.clearAllMocks()
  bridge.listener = null
  flow.ending = false
})

describe('useClosing', () => {
  it('follows the close and expects the core to stop while it runs', async () => {
    const { closing, send } = await setup()
    send({ phase: 'saving', purpose: 'quit', error: null })
    expect(closing.view.value).toEqual({ quitting: true, ask: null, answering: null })
    expect(flow.ending).toBe(true)
    send({ phase: 'saved', purpose: 'quit', error: null })
    expect(closing.view.value.quitting).toBe(true)
    send({ phase: 'closed', purpose: 'game', error: null })
    expect(closing.view.value).toEqual({ quitting: false, ask: null, answering: null })
    expect(flow.ending).toBe(false)
  })

  it('gives G14’s scene the phase; «closed» keeps the one before (nothing saved after a failure)', async () => {
    const { send } = await setup()
    flow.closePhase = null
    send({ phase: 'saving', purpose: 'game', error: null })
    expect(flow.closePhase).toBe('saving')
    send({ phase: 'failed', purpose: 'game', error: null })
    expect(flow.closePhase).toBe('failed')
    send({ phase: 'closed', purpose: 'game', error: null })
    expect(flow.closePhase).toBe('failed')
  })

  it('«Aspetta» keeps the scene waiting, never back to its first step; the next close starts afresh', async () => {
    const { send } = await setup()
    flow.closePhase = null
    send({ phase: 'saving', purpose: 'quit', error: null })
    send({ phase: 'timeout', purpose: 'quit', error: null })
    // «Aspetta»: Rust says saving again.
    send({ phase: 'saving', purpose: 'quit', error: null })
    expect(flow.closePhase).toBe('timeout')
    send({ phase: 'saved', purpose: 'quit', error: null })
    expect(flow.closePhase).toBe('saved')
    send({ phase: 'closed', purpose: 'quit', error: null })
    // Another close, the phase left from the last one ignored.
    flow.closePhase = 'timeout'
    send({ phase: 'saving', purpose: 'quit', error: null })
    expect(flow.closePhase).toBe('saving')
  })

  it('marks when the party starts, once per close (a quit arriving says saved again)', async () => {
    const { send } = await setup()
    send({ phase: 'saving', purpose: 'game', error: null })
    expect(flow.savedAt).toBeNull()
    send({ phase: 'saved', purpose: 'game', error: null })
    const at = flow.savedAt
    expect(at).not.toBeNull()
    vi.spyOn(Date, 'now').mockReturnValue((at ?? 0) + 500)
    send({ phase: 'saved', purpose: 'quit', error: null })
    expect(flow.savedAt).toBe(at)
    vi.restoreAllMocks()
  })

  it('sends the choice back', async () => {
    const { closing } = await setup()
    await closing.wait()
    await closing.closeAnyway()
    expect(bridge.closeWait).toHaveBeenCalledOnce()
    expect(bridge.closeAnyway).toHaveBeenCalledOnce()
  })

  it('shows a choice that did not reach the backend', async () => {
    const { closing, toasts } = await setup()
    const error = { code: 'noGame' }
    bridge.closeAnyway.mockRejectedValueOnce(error)
    await closing.closeAnyway()
    expect(toasts.failWith).toHaveBeenCalledWith(error)
  })
})
