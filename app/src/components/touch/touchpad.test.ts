import { describe, expect, it } from 'vitest'
import type { ScreenId, ScreenPlacement } from '@/emu'
import {
  createPadGesture,
  freeAreas,
  NO_LEAN,
  padMode,
  padRegions,
  rectContains,
  relativeStick,
  screenRect,
  sectorButtons,
  sectorOf,
  TOUCHPAD_DEADZONE_PX,
  TOUCHPAD_MIN_PX,
  TOUCHPAD_RADIUS_PX,
  type PadArea,
} from './touchpad'

const land = { x: 100, y: 100 }
const at = (dx: number, dy: number) => ({ x: land.x + dx, y: land.y + dy })

describe('the relative stick', () => {
  it('leans nothing in the dead zone, whatever the direction', () => {
    expect(relativeStick(land, land)).toEqual(NO_LEAN)
    expect(relativeStick(land, at(TOUCHPAD_DEADZONE_PX, 0))).toEqual(NO_LEAN)
    expect(relativeStick(land, at(-3, 4))).toEqual(NO_LEAN)
    expect(relativeStick(land, { x: Number.NaN, y: 0 })).toEqual(NO_LEAN)
  })

  it('grows evenly from the dead zone to a full lean at the radius, then stops', () => {
    const half = (TOUCHPAD_DEADZONE_PX + TOUCHPAD_RADIUS_PX) / 2
    expect(relativeStick(land, at(half, 0))).toEqual([0.5, 0])
    expect(relativeStick(land, at(TOUCHPAD_RADIUS_PX, 0))).toEqual([1, 0])
    expect(relativeStick(land, at(0, 400))).toEqual([0, 1])
    expect(relativeStick(land, at(-400, 0))).toEqual([-1, 0])
  })

  it('keeps the finger direction and stays inside the unit circle', () => {
    const [x, y] = relativeStick(land, at(300, 400))
    expect(x).toBeCloseTo(0.6, 3)
    expect(y).toBeCloseTo(0.8, 3)
    expect(Math.hypot(x, y)).toBeLessThanOrEqual(1)
  })
})

describe('the 8 directions', () => {
  const sectorAt = (deg: number, prev: number | null = null) => {
    const a = (deg * Math.PI) / 180
    return sectorOf([Math.cos(a), Math.sin(a)], prev)
  }

  it('is none at rest', () => {
    expect(sectorOf(NO_LEAN)).toBeNull()
    expect(sectorButtons(null)).toEqual([])
  })

  it('reads the angle on a screen (y downwards), clockwise from the right', () => {
    expect(sectorButtons(sectorAt(0))).toEqual(['right'])
    expect(sectorButtons(sectorAt(45))).toEqual(['right', 'down'])
    expect(sectorButtons(sectorAt(90))).toEqual(['down'])
    expect(sectorButtons(sectorAt(135))).toEqual(['left', 'down'])
    expect(sectorButtons(sectorAt(180))).toEqual(['left'])
    expect(sectorButtons(sectorAt(-135))).toEqual(['left', 'up'])
    expect(sectorButtons(sectorAt(-90))).toEqual(['up'])
    expect(sectorButtons(sectorAt(-45))).toEqual(['right', 'up'])
  })

  it('gives each direction 45 degrees, centred on it', () => {
    expect(sectorAt(22)).toBe(0)
    expect(sectorAt(23)).toBe(1)
    expect(sectorAt(-22)).toBe(0)
    expect(sectorAt(-23)).toBe(7)
    expect(sectorAt(179)).toBe(4)
    expect(sectorAt(-179)).toBe(4)
  })

  it('holds the sector a few degrees past its edge, then turns', () => {
    expect(sectorAt(26, 0)).toBe(0)
    expect(sectorAt(29, 0)).toBe(0)
    expect(sectorAt(32, 0)).toBe(1)
    expect(sectorAt(-29, 0)).toBe(0)
    // Across the half turn too.
    expect(sectorAt(-175, 4)).toBe(4)
  })

  it('never returns a sector outside 0..7', () => {
    for (let d = -360; d <= 360; d += 7) {
      const s = sectorAt(d)
      expect(s).toBeGreaterThanOrEqual(0)
      expect(s).toBeLessThan(8)
    }
  })
})

describe('a finger on the pad', () => {
  it('is the d-pad on the consoles with digital input and the stick on the 3DS', () => {
    expect(padMode('gb')).toBe('dpad')
    expect(padMode('gbc')).toBe('dpad')
    expect(padMode('gba')).toBe('dpad')
    expect(padMode('nds')).toBe('dpad')
    expect(padMode('3ds')).toBe('stick')
  })

  it('presses the d-pad as the finger leans and lets go on the lift', () => {
    const g = createPadGesture('dpad')
    expect(g.begin(1, land)).toBe(true)
    expect(g.landing).toEqual(land)
    expect(g.move(1, at(5, 0))).toEqual({ dirs: [], stick: NO_LEAN })
    expect(g.move(1, at(40, 0))?.dirs).toEqual(['right'])
    expect(g.move(1, at(40, 40))?.dirs).toEqual(['right', 'down'])
    expect(g.move(1, at(0, -40))?.dirs).toEqual(['up'])
    expect(g.end(1)).toEqual({ dirs: [], stick: NO_LEAN })
    expect(g.pointer).toBeNull()
    expect(g.landing).toBeNull()
  })

  it('moves the analog stick on the 3DS and presses no button', () => {
    const g = createPadGesture('stick')
    g.begin(7, land)
    const out = g.move(7, at(TOUCHPAD_RADIUS_PX, 0))
    expect(out).toEqual({ dirs: [], stick: [1, 0] })
    expect(g.lean).toEqual([1, 0])
    expect(g.end(7)?.stick).toEqual(NO_LEAN)
  })

  it('centres on where the finger landed each time', () => {
    const g = createPadGesture('dpad')
    g.begin(1, land)
    g.move(1, at(40, 0))
    g.end(1)
    g.begin(2, { x: 10, y: 10 })
    expect(g.move(2, { x: 12, y: 10 })?.dirs).toEqual([])
    expect(g.move(2, { x: 50, y: 10 })?.dirs).toEqual(['right'])
  })

  it('takes one finger at a time and ignores the others', () => {
    const g = createPadGesture('dpad')
    expect(g.begin(1, land)).toBe(true)
    expect(g.begin(2, at(200, 0))).toBe(false)
    expect(g.move(2, at(40, 0))).toBeNull()
    expect(g.end(2)).toBeNull()
    expect(g.pointer).toBe(1)
    expect(g.move(1, at(40, 0))?.dirs).toEqual(['right'])
  })
})

// ---- Where the pad is ----

/** A 360 x 780 phone upright, the safe top 38, the band 220 tall, a GBA game 240 tall against it. */
const AREA: PadArea = { width: 360, height: 780, safeTop: 38, bottom: 220 }
const GAME = { left: 0, top: 320, right: 360, bottom: 560 }

function placement(id: ScreenId, x: number, y: number, w: number, h: number): ScreenPlacement {
  return { id, src: { x: 0, y: 0, w: 1, h: 1 }, dst: { x, y, w, h }, rotation: 'none' }
}

describe('the free room', () => {
  it('is the room above the game from the safe top, and none below when the game is against the band', () => {
    expect(freeAreas(AREA, GAME)).toEqual([{ left: 0, top: 38, right: 360, bottom: 320 }])
  })

  it('is the room below too when the game leaves some above the band', () => {
    const game = { left: 0, top: 200, right: 360, bottom: 440 }
    expect(freeAreas(AREA, game)).toEqual([
      { left: 0, top: 38, right: 360, bottom: 200 },
      { left: 0, top: 440, right: 360, bottom: 560 },
    ])
  })

  it('leaves out a sliver', () => {
    const game = { left: 0, top: 38 + TOUCHPAD_MIN_PX - 1, right: 360, bottom: 560 }
    expect(freeAreas(AREA, game)).toEqual([])
    expect(freeAreas(AREA, { ...game, top: 38 + TOUCHPAD_MIN_PX })).toHaveLength(1)
  })
})

describe('a screen of the placements', () => {
  const placements = [placement('top', 0, 0, 1080, 810), placement('bottom', 0, 900, 1080, 810)]

  it('is its rectangle in CSS pixels, whatever the renderer unit', () => {
    expect(screenRect(placements, 'bottom', 3)).toEqual({
      left: 0,
      top: 300,
      right: 360,
      bottom: 570,
    })
    expect(screenRect(placements, 'bottom', 1)?.bottom).toBe(1710)
  })

  it('is none when the game has no such screen or the unit is nonsense', () => {
    expect(screenRect(placements, 'main', 3)).toBeNull()
    expect(screenRect(placements, 'top', 0)).toBeNull()
  })
})

describe('the parts that are the pad', () => {
  const gba = [placement('main', 0, 320, 360, 240)]
  const nds = [placement('top', 0, 38, 360, 270), placement('bottom', 0, 340, 360, 270)]
  const off = { free: false, bottomScreen: false }

  it('is the free room of a one-screen game upright, when it is on', () => {
    expect(padRegions(false, gba, 1, AREA, { ...off, free: true })).toEqual([
      { left: 0, top: 38, right: 360, bottom: 320 },
    ])
    expect(padRegions(false, gba, 1, AREA, off)).toEqual([])
  })

  it('is nothing on its side, where the controls fill the columns', () => {
    const side: PadArea = { width: 780, height: 360, safeTop: 0, bottom: 0 }
    expect(padRegions(false, gba, 1, side, { ...off, free: true })).toEqual([])
  })

  it('is nothing before the game has a placement', () => {
    expect(padRegions(false, [], 1, AREA, { ...off, free: true })).toEqual([])
  })

  it('is the bottom screen of a two-screen game when it asks, and only then', () => {
    expect(padRegions(true, nds, 1, AREA, { ...off, bottomScreen: true })).toEqual([
      { left: 0, top: 340, right: 360, bottom: 610 },
    ])
    expect(padRegions(true, nds, 1, AREA, off)).toEqual([])
  })

  it('never offers the free room to a two-screen game, nor the bottom screen to a one-screen one', () => {
    const both = { free: true, bottomScreen: true }
    expect(padRegions(true, [placement('main', 0, 0, 1, 1)], 1, AREA, both)).toEqual([])
    expect(padRegions(false, nds, 1, AREA, both)).toEqual([])
  })

  it('tells a point inside a part from one outside it', () => {
    const r = { left: 0, top: 38, right: 360, bottom: 320 }
    expect(rectContains(r, { x: 10, y: 100 })).toBe(true)
    expect(rectContains(r, { x: 10, y: 320 })).toBe(false)
    expect(rectContains(r, { x: 360, y: 100 })).toBe(false)
  })
})
