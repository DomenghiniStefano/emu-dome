import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope, ref } from 'vue'
import { isMouseMove, useMouseTilt } from './useMouseTilt'

const bridge = vi.hoisted(() => ({ mouseMove: vi.fn(() => Promise.resolve()) }))
vi.mock('@/emu', () => ({ emu: { touch: { mouseMove: bridge.mouseMove } } }))

function move(pointerType: string, movementX: number, movementY: number) {
  const e = new Event('pointermove') as Event & Record<string, unknown>
  Object.assign(e, { pointerType, movementX, movementY })
  window.dispatchEvent(e)
}

describe('useMouseTilt', () => {
  afterEach(() => {
    bridge.mouseMove.mockClear()
    vi.useRealTimers()
  })

  it('only a mouse tilts', () => {
    expect(isMouseMove({ pointerType: 'mouse' })).toBe(true)
    expect(isMouseMove({ pointerType: 'touch' })).toBe(false)
    expect(isMouseMove({ pointerType: 'pen' })).toBe(false)
  })

  it('sends the deltas of a frame as one call, and nothing while off', async () => {
    vi.useFakeTimers()
    const active = ref(false)
    const scope = effectScope()
    scope.run(() => useMouseTilt(() => active.value))
    move('mouse', 5, 5)
    await vi.advanceTimersByTimeAsync(40)
    expect(bridge.mouseMove).not.toHaveBeenCalled()

    active.value = true
    await Promise.resolve()
    move('mouse', 3, -2)
    move('touch', 100, 100)
    move('mouse', 4, 1)
    await vi.advanceTimersByTimeAsync(40)
    expect(bridge.mouseMove).toHaveBeenCalledTimes(1)
    expect(bridge.mouseMove).toHaveBeenCalledWith(7, -1, window.innerWidth, window.innerHeight)

    active.value = false
    await Promise.resolve()
    move('mouse', 1, 1)
    await vi.advanceTimersByTimeAsync(40)
    expect(bridge.mouseMove).toHaveBeenCalledTimes(1)
    scope.stop()
  })
})
