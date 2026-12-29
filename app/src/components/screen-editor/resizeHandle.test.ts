// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { cornerIn, dragSize, handleAt, HANDLE_HIT } from './resizeHandle'

const AREA = { w: 800, h: 600 }

describe('handleAt', () => {
  it('stands outside the bottom-right corner when there is room', () => {
    expect(handleAt({ x: 100, y: 100, w: 200, h: 150 }, AREA)).toEqual({ x: 300, y: 250 })
  })

  it('moves in against the right edge when the element reaches it', () => {
    const at = handleAt({ x: 400, y: 100, w: 400, h: 150 }, AREA)
    expect(at).toEqual({ x: 800 - HANDLE_HIT, y: 250 })
  })

  it('moves in against the bottom edge when the element reaches it', () => {
    const at = handleAt({ x: 100, y: 300, w: 200, h: 300 }, AREA)
    expect(at).toEqual({ x: 300, y: 600 - HANDLE_HIT })
  })

  it('takes the nearest inner corner when both sides are tight', () => {
    expect(handleAt({ x: 0, y: 0, w: 800, h: 600 }, AREA)).toEqual({
      x: 800 - HANDLE_HIT,
      y: 600 - HANDLE_HIT,
    })
  })

  it('keeps inside the area for an element past its edge', () => {
    const at = handleAt({ x: 700, y: 500, w: 300, h: 300 }, AREA)
    expect(at).toEqual({ x: 800 - HANDLE_HIT, y: 600 - HANDLE_HIT })
  })

  it('goes outside when it just fits', () => {
    expect(handleAt({ x: 0, y: 0, w: 800 - HANDLE_HIT, h: 100 }, AREA).x).toBe(800 - HANDLE_HIT)
  })
})

describe('cornerIn', () => {
  it("puts the square at the hit area's top-left while the handle is outside the corner", () => {
    const rect = { x: 100, y: 100, w: 200, h: 150 }
    expect(cornerIn(rect, AREA, handleAt(rect, AREA))).toEqual({ x: 0, y: 0 })
  })

  // Review 20: a control at the window's edge moves the hit area inside; the square stays on
  // the control's corner, at the hit area's far side.
  it("keeps the square on the element's corner when the handle moved inside at the edge", () => {
    const rect = { x: 400, y: 300, w: 400, h: 300 }
    expect(cornerIn(rect, AREA, handleAt(rect, AREA))).toEqual({ x: HANDLE_HIT, y: HANDLE_HIT })
  })
})

describe('handleAt under a panel', () => {
  const panel = { x: 500, y: 0, w: 300, h: 400 }

  it('stays outside when the panel is clear of it', () => {
    expect(handleAt({ x: 100, y: 100, w: 200, h: 150 }, AREA, HANDLE_HIT, panel)).toEqual({
      x: 300,
      y: 250,
    })
  })

  it('slides clear of the panel along the bottom edge when its corner is under it', () => {
    const at = handleAt({ x: 100, y: 100, w: 700, h: 200 }, AREA, HANDLE_HIT, panel)
    expect(at).toEqual({ x: panel.x - HANDLE_HIT, y: 300 })
  })

  it('slides down the right edge when the panel reaches too far left', () => {
    const wide = { x: 50, y: 0, w: 750, h: 320 }
    const at = handleAt({ x: 100, y: 100, w: 700, h: 200 }, AREA, HANDLE_HIT, wide)
    expect(at).toEqual({ x: 800 - HANDLE_HIT, y: 320 })
  })

  it('goes inside against the panel-free side when the screen reaches the window edge', () => {
    const at = handleAt({ x: 0, y: 0, w: 800, h: 600 }, AREA, HANDLE_HIT, panel)
    expect(at).toEqual({ x: 800 - HANDLE_HIT, y: 600 - HANDLE_HIT })
  })
})

describe('dragSize', () => {
  const start = { w: 200, h: 100 }
  const limits = { min: { w: 40, h: 20 }, max: { w: 600, h: 300 }, keepAspect: true }

  it('grows when pulled right and down, keeping the aspect', () => {
    const s = dragSize(start, { x: 100, y: 50 }, limits)
    expect(s.w).toBeCloseTo(300)
    expect(s.h).toBeCloseTo(150)
    expect(s.w / s.h).toBeCloseTo(2)
  })

  it('shrinks when pushed left and up', () => {
    const s = dragSize(start, { x: -100, y: -50 }, limits)
    expect(s.w).toBeCloseTo(100)
    expect(s.h).toBeCloseTo(50)
  })

  it('follows the axis the finger moved most', () => {
    const sideways = dragSize(start, { x: 50, y: 0 }, limits)
    expect(sideways.w).toBeCloseTo(250)
    expect(sideways.w / sideways.h).toBeCloseTo(2)
    const down = dragSize(start, { x: 0, y: 50 }, limits)
    expect(down.h).toBeCloseTo(150)
    expect(down.w).toBeCloseTo(300)
  })

  it('stops at the largest size', () => {
    expect(dragSize(start, { x: 5000, y: 5000 }, limits)).toEqual({ w: 600, h: 300 })
  })

  it('stops at the smallest size', () => {
    const s = dragSize(start, { x: -5000, y: -5000 }, limits)
    expect(s.w).toBeCloseTo(40)
    expect(s.h).toBeCloseTo(20)
  })

  it('stops at the tighter of the two limits', () => {
    const s = dragSize(start, { x: 5000, y: 0 }, { ...limits, max: { w: 600, h: 200 } })
    expect(s.h).toBeCloseTo(200)
    expect(s.w).toBeCloseTo(400)
  })

  it('moves each side on its own when the aspect is free', () => {
    const s = dragSize(start, { x: 30, y: -20 }, { ...limits, keepAspect: false })
    expect(s).toEqual({ w: 230, h: 80 })
  })

  it('clamps each side on its own when the aspect is free', () => {
    const s = dragSize(start, { x: 5000, y: -5000 }, { ...limits, keepAspect: false })
    expect(s).toEqual({ w: 600, h: 20 })
  })

  it('changes nothing for no travel', () => {
    expect(dragSize(start, { x: 0, y: 0 }, limits)).toEqual(start)
  })
})
