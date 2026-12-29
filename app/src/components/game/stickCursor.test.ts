// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { cursorPlace } from './stickCursor'

describe('cursorPlace', () => {
  it('turns the shares of the window into percentages', () => {
    expect(cursorPlace({ x: 0.5, y: 0.25 })).toEqual({ left: '50%', top: '25%' })
    expect(cursorPlace({ x: 0, y: 1 })).toEqual({ left: '0%', top: '100%' })
  })

  it('keeps the ring inside the window and tames a number that is not one', () => {
    expect(cursorPlace({ x: -0.2, y: 1.7 })).toEqual({ left: '0%', top: '100%' })
    expect(cursorPlace({ x: Number.NaN, y: Number.POSITIVE_INFINITY })).toEqual({
      left: '50%',
      top: '50%',
    })
  })
})
