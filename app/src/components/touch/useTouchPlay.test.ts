// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useTouchPlay } from './useTouchPlay'

const bridge = vi.hoisted(() => ({
  input: vi.fn<(button: string, pressed: boolean) => Promise<void>>(() => Promise.resolve()),
  haptic: vi.fn<(strength: number) => Promise<void>>(() => Promise.resolve()),
  stick: vi.fn<(control: string, x: number, y: number) => Promise<void>>(() => Promise.resolve()),
}))
vi.mock('@/emu', () => ({
  emu: { input: bridge.input, touch: { haptic: bridge.haptic, stick: bridge.stick } },
}))

/** The `emu.input` calls so far, as `up:true` / `up:false`, and cleared. */
function sent(): string[] {
  const calls = bridge.input.mock.calls.map(([b, on]) => `${b}:${on}`)
  bridge.input.mockClear()
  return calls
}

describe('the drawn d-pad and sticks playing', () => {
  beforeEach(() => {
    bridge.input.mockClear()
    bridge.haptic.mockClear()
    bridge.stick.mockClear()
  })

  it('presses the new directions, lets go of the old ones, and feels only a new press', () => {
    const play = useTouchPlay(() => 40)
    play.setDirs(['right', 'down'])
    expect(sent()).toEqual(['right:true', 'down:true'])
    expect(bridge.haptic).toHaveBeenCalledTimes(1)
    play.setDirs(['down'])
    expect(sent()).toEqual(['right:false'])
    expect(bridge.haptic).toHaveBeenCalledTimes(1)
    play.setDirs([])
    expect(sent()).toEqual(['down:false'])
  })

  it('lets go of the directions when the controls go away', () => {
    const play = useTouchPlay(() => 0)
    play.setDirs(['up', 'left'])
    sent()
    play.releaseAll()
    expect(sent().sort()).toEqual(['left:false', 'up:false'])
    play.setDirs(['left'])
    expect(sent()).toEqual(['left:true'])
  })

  it('moves the stick and centres it when everything goes', () => {
    const play = useTouchPlay(() => 0)
    play.stick('circlePad', 0.5, -1)
    expect(bridge.stick).toHaveBeenLastCalledWith('circlePad', 0.5, -1)
    play.releaseAll()
    expect(bridge.stick).toHaveBeenLastCalledWith('circlePad', 0, 0)
  })

  it('centres each stick still moved when everything goes, and only those', () => {
    const play = useTouchPlay(() => 0)
    play.stick('circlePad', 0.5, 0)
    play.stick('cStick', 0, 1)
    play.stick('circlePad', 0, 0)
    bridge.stick.mockClear()
    play.releaseAll()
    expect(bridge.stick.mock.calls).toEqual([['cStick', 0, 0]])
  })
})
