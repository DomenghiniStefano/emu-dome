// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { SWIPE_REMOVE_PX, swipeOffset, swipeRemoves } from './swipe'

describe('swipe to delete', () => {
  it('a drag to the left past the threshold deletes; a shorter one springs back', () => {
    expect(swipeRemoves(-SWIPE_REMOVE_PX - 1, 4)).toBe(true)
    expect(swipeRemoves(-SWIPE_REMOVE_PX + 1, 4)).toBe(false)
  })

  it('never on a vertical scroll, never to the right', () => {
    expect(swipeRemoves(-120, 200)).toBe(false)
    expect(swipeRemoves(120, 0)).toBe(false)
  })

  it('the row follows only a sideways drag to the left', () => {
    expect(swipeOffset(-40, 5)).toBe(-40)
    expect(swipeOffset(-40, 60)).toBe(0)
    expect(swipeOffset(30, 0)).toBe(0)
  })
})
