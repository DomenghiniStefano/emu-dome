// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  baseSize,
  clampCrop,
  CropMode,
  initialCrop,
  moveBy,
  panStep,
  placement,
  viewOf,
  withMode,
  withZoom,
  zoomPercent,
  zoomStep,
  ZOOM_MAX,
} from './coverCrop'

// A GBA screenshot (3:2), a DS screenshot (both screens stacked: 256 × 384, 2:3), a picture
// already 4:5, a tall phone photo.
const GBA = { width: 240, height: 160 }
const DS = { width: 256, height: 384 }
const PORTRAIT = { width: 720, height: 900 }
const TALL = { width: 1000, height: 3000 }

describe('coverCrop', () => {
  it('starts with the whole image centred in the 4:5 frame', () => {
    expect(viewOf(GBA, initialCrop(GBA))).toEqual({ x: 0, y: -70, width: 240, height: 300 })
    // The DS is narrower than 4:5: whole, its height fits and the sides are the backdrop.
    const ds = viewOf(DS, initialCrop(DS))
    expect(ds.x).toBeCloseTo(-25.6)
    expect(ds).toMatchObject({ y: 0, height: 384 })
    expect(ds.width).toBeCloseTo(307.2)
    // A 4:5 picture: whole and fill are the same picture.
    const whole = { x: 0, y: 0, width: 720, height: 900 }
    expect(viewOf(PORTRAIT, initialCrop(PORTRAIT))).toEqual(whole)
    expect(viewOf(PORTRAIT, initialCrop(PORTRAIT, CropMode.Fill))).toEqual(whole)
    expect(viewOf(TALL, initialCrop(TALL))).toEqual({
      x: -700,
      y: 0,
      width: 2400,
      height: 3000,
    })
  })

  it('fills the frame with the middle of the image', () => {
    const base = baseSize(GBA, CropMode.Fill)
    expect(base.width).toBe(128)
    expect(base.height).toBe(160)
    const v = viewOf(GBA, initialCrop(GBA, CropMode.Fill))
    expect(v.x).toBe(56)
    expect(v.y).toBe(0)
    expect(v.width / v.height).toBeCloseTo(4 / 5)
  })

  it('never lets a filled view leave the image', () => {
    let crop = initialCrop(GBA, CropMode.Fill)
    crop = moveBy(GBA, crop, 5, 5)
    const v = viewOf(GBA, crop)
    expect(v.x).toBeCloseTo(0)
    expect(v.y).toBeCloseTo(0)
    crop = moveBy(GBA, crop, -9, -9)
    const w = viewOf(GBA, crop)
    expect(w.x + w.width).toBeCloseTo(240)
    expect(w.y + w.height).toBeCloseTo(160)
  })

  it('keeps the centre of a whole view on the image', () => {
    const crop = moveBy(GBA, initialCrop(GBA), 10, -10)
    expect(crop.cx).toBe(0)
    expect(crop.cy).toBe(160)
  })

  it('moves the image the way of the drag and of the d-pad', () => {
    const start = withZoom(GBA, initialCrop(GBA), 2)
    // Dragging the image right shows more of its left: the view goes left.
    expect(moveBy(GBA, start, 0.1, 0).cx).toBeLessThan(start.cx)
    expect(panStep(GBA, start, 'right').cx).toBeLessThan(start.cx)
    expect(panStep(GBA, start, 'down').cy).toBeLessThan(start.cy)
    expect(panStep(GBA, start, 'up').cy).toBeGreaterThan(start.cy)
  })

  it('zooms in steps within its range and resets it with the mode', () => {
    let crop = initialCrop(GBA)
    crop = zoomStep(GBA, crop, -1)
    expect(crop.zoom).toBe(1)
    for (let i = 0; i < 3; i++) crop = zoomStep(GBA, crop, 1)
    expect(crop.zoom).toBe(1.3)
    expect(zoomPercent(crop.zoom)).toBe(130)
    expect(viewOf(GBA, crop).width).toBeCloseTo(240 / 1.3)
    expect(withZoom(GBA, crop, 99).zoom).toBe(ZOOM_MAX)
    const filled = withMode(GBA, crop, CropMode.Fill)
    expect(filled).toMatchObject({ mode: CropMode.Fill, zoom: 1 })
  })

  it('places the image in the frame in percent, as Rust draws it', () => {
    const v = viewOf(GBA, initialCrop(GBA))
    expect(placement(GBA, v)).toEqual({
      left: 0,
      top: (70 / 300) * 100,
      width: 100,
      height: (160 / 300) * 100,
    })
  })

  it('clamps a crop from outside', () => {
    const c = clampCrop(GBA, { mode: CropMode.Whole, zoom: 0, cx: -50, cy: 500 })
    expect(c).toEqual({ mode: CropMode.Whole, zoom: 1, cx: 0, cy: 160 })
  })
})
