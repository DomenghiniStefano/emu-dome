// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { AREA_TARGET, SNAP_PX, snapMove, type SnapTarget } from './snapAlign'
import type { Rect } from './touchLayout'

const box = (left: number, top: number, w: number, h: number): Rect => ({
  left,
  top,
  right: left + w,
  bottom: top + h,
})
const target = (id: string, r: Rect): SnapTarget => ({ id, rect: r })

// A phone upright and on its side (the test phone, 360 x 780).
const UPRIGHT = { width: 360, height: 780 }
const SIDE = { width: 780, height: 360 }

describe('snapMove', () => {
  it('snaps edge to edge, each axis on its own', () => {
    const t = target('a', box(100, 600, 48, 48))
    // Left edge 3 px off the target's left; top 40 px away: only x snaps.
    const s = snapMove(box(103, 500, 48, 48), [t], UPRIGHT)
    expect(s.dx).toBe(-3)
    expect(s.dy).toBe(0)
    expect(s.lines).toEqual([{ axis: 'x', at: 100, targets: ['a'], from: 500, to: 648 }])
  })

  it('snaps an edge to the other side of a neighbour (right to left)', () => {
    const t = target('a', box(200, 100, 48, 48))
    const s = snapMove(box(146, 300, 48, 48), [t], UPRIGHT) // right = 194, target left = 200
    expect(s.dx).toBe(6)
  })

  it('snaps centre to centre', () => {
    const t = target('dpad', box(40, 600, 116, 116))
    const s = snapMove(box(80, 500, 48, 48), [t], UPRIGHT) // centres: 104 vs 98, far off in y
    expect(s.dx).toBe(-6)
    expect(s.dy).toBe(0)
    expect(s.lines[0]).toEqual({ axis: 'x', at: 98, targets: ['dpad'], from: 500, to: 716 })
  })

  it('stays free past the threshold', () => {
    const t = target('a', box(100, 600, 48, 48))
    const s = snapMove(box(100 + SNAP_PX + 1, 500, 48, 48), [t], UPRIGHT)
    expect(s).toEqual({ dx: 0, dy: 0, lines: [] })
  })

  it('snaps to a game screen and to the middle of the area', () => {
    const screen = target('top', box(0, 0, 360, 270))
    // Control 48 wide centred at 183 (3 right of the middle), 4 px under the screen's bottom.
    const s = snapMove(box(159, 274, 48, 48), [screen], UPRIGHT)
    expect(s.dx).toBe(-3)
    expect(s.dy).toBe(-4)
    expect(s.lines).toContainEqual({ axis: 'y', at: 270, targets: ['top'], from: 0, to: 360 })
    const x = s.lines.find(l => l.axis === 'x')
    // The screen's own centre line is the area's middle too: both are named.
    expect(x?.at).toBe(180)
    expect(x?.targets).toEqual(['top', AREA_TARGET])
    expect([x?.from, x?.to]).toEqual([0, 780]) // the area's middle spans the whole area
  })

  it('snaps to the area middle on its side (no targets: any console)', () => {
    const s = snapMove(box(366, 150, 48, 48), [], SIDE) // centre 390 = middle; y centre 174
    expect(s.dx).toBe(0)
    expect(s.dy).toBe(6)
    expect(s.lines).toEqual([
      { axis: 'x', at: 390, targets: [AREA_TARGET], from: 0, to: 360 },
      { axis: 'y', at: 180, targets: [AREA_TARGET], from: 0, to: 780 },
    ])
  })

  it('spans from the box to the outermost target on the line', () => {
    const a = target('a', box(100, 100, 48, 40))
    const b = target('b', box(100, 400, 48, 60))
    const s = snapMove(box(102, 250, 48, 48), [a, b], UPRIGHT)
    expect(s.lines).toEqual([{ axis: 'x', at: 100, targets: ['a', 'b'], from: 100, to: 460 }])
    // A box beyond the targets: the line runs out to it.
    const o = snapMove(box(102, 600, 48, 48), [a, b], UPRIGHT)
    expect(o.lines[0]).toMatchObject({ from: 100, to: 648 })
  })

  it('picks the nearest candidate', () => {
    const near = target('near', box(104, 0, 30, 20))
    const far = target('far', box(101, 100, 21, 20))
    const s = snapMove(box(100, 300, 48, 48), [far, near], UPRIGHT)
    expect(s.dx).toBe(1) // far's left is 1 away, near's 4
    expect(s.lines[0]?.targets).toEqual(['far'])
  })

  it('breaks a tie towards the nearer control', () => {
    const upper = target('upper', box(97, 0, 60, 20))
    const lower = target('lower', box(103, 300, 60, 20))
    const s = snapMove(box(100, 500, 48, 48), [lower, upper], UPRIGHT)
    expect(Math.abs(s.dx)).toBe(3)
    expect(s.lines[0]?.targets).toEqual(['upper'])
  })

  it('snaps while crossing a line and lets go after', () => {
    const t = target('a', box(100, 600, 48, 48))
    const at = (left: number) => snapMove(box(left, 500, 48, 48), [t], UPRIGHT).dx
    expect(at(90)).toBe(0) // 10 off: free
    expect(at(95)).toBe(5) // within 6: pulled
    expect(at(100)).toBe(0)
    expect(at(104)).toBe(-4)
    expect(at(107)).toBe(0) // past 6: free again
  })

  it('does nothing with no targets away from the middle', () => {
    expect(snapMove(box(10, 10, 48, 48), [], UPRIGHT)).toEqual({ dx: 0, dy: 0, lines: [] })
  })
})
