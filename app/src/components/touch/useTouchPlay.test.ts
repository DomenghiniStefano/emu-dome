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

describe('the touchpad beside the drawn d-pad', () => {
  beforeEach(() => {
    bridge.input.mockClear()
    bridge.haptic.mockClear()
    bridge.stick.mockClear()
  })

  it('presses and lets go of the directions the touchpad gives, with no vibration', () => {
    const play = useTouchPlay(() => 40)
    play.setPadDirs(['right', 'down'])
    expect(sent()).toEqual(['right:true', 'down:true'])
    play.setPadDirs(['down'])
    expect(sent()).toEqual(['right:false'])
    play.setPadDirs([])
    expect(sent()).toEqual(['down:false'])
    expect(bridge.haptic).not.toHaveBeenCalled()
  })

  it('keeps a direction the other finger still holds', () => {
    const play = useTouchPlay(() => 0)
    play.setDirs(['up'])
    play.setPadDirs(['up', 'left'])
    // `up` is already pressed by the d-pad: only `left` is new.
    expect(sent()).toEqual(['up:true', 'left:true'])
    play.setDirs([])
    expect(sent()).toEqual([])
    play.setPadDirs([])
    expect(sent().sort()).toEqual(['left:false', 'up:false'])
  })

  it('feels a d-pad press but not one the touchpad already holds', () => {
    const play = useTouchPlay(() => 40)
    play.setPadDirs(['up'])
    play.setDirs(['up'])
    expect(bridge.haptic).not.toHaveBeenCalled()
    play.setDirs(['up', 'right'])
    expect(bridge.haptic).toHaveBeenCalledTimes(1)
  })

  it('lets go of both when the controls go away', () => {
    const play = useTouchPlay(() => 0)
    play.setDirs(['up'])
    play.setPadDirs(['left'])
    sent()
    play.releaseAll()
    expect(sent().sort()).toEqual(['left:false', 'up:false'])
    play.setPadDirs(['left'])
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
