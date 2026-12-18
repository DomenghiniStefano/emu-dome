import { describe, expect, it, vi } from 'vitest'
import { gameRect } from './useGameRect'

vi.mock('@/emu', () => ({ emu: {} }))

const at = (x: number, y: number, w: number, h: number) => ({ dst: { x, y, w, h } })

describe('gameRect', () => {
  it('nothing placed yet: no rectangle', () => {
    expect(gameRect([], 1, 1)).toBeNull()
  })
  it('one screen, in device pixels and a zoomed layer: CSS px of the layer', () => {
    expect(gameRect([at(80, 0, 2400, 1600)], 2, 1)).toEqual({
      left: 40,
      top: 0,
      width: 1200,
      height: 800,
    })
    expect(gameRect([at(80, 0, 2400, 1600)], 2, 1.25)).toEqual({
      left: 32,
      top: 0,
      width: 960,
      height: 640,
    })
  })
  it('two screens apart: the box around both', () => {
    expect(gameRect([at(0, 42, 393, 295), at(0, 376, 393, 295)], 1, 1)).toEqual({
      left: 0,
      top: 42,
      width: 393,
      height: 629,
    })
  })
})
