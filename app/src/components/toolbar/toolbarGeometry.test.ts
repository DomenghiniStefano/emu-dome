import { describe, expect, it } from 'vitest'
import {
  HOVER_STRIP_PX,
  barShown,
  inStrip,
  isEdge,
  isVertical,
  nearestEdge,
  revealStep,
  wordsFit,
} from './toolbarGeometry'

const WINDOW = { width: 1280, height: 800 }

describe('nearestEdge', () => {
  it('picks the edge the pointer is closest to', () => {
    expect(nearestEdge({ x: 640, y: 30 }, WINDOW)).toBe('top')
    expect(nearestEdge({ x: 640, y: 770 }, WINDOW)).toBe('bottom')
    expect(nearestEdge({ x: 40, y: 400 }, WINDOW)).toBe('left')
    expect(nearestEdge({ x: 1250, y: 400 }, WINDOW)).toBe('right')
  })
  it('goes by distance, not by the half of the window', () => {
    // Nearer the left edge (100) than the top (300).
    expect(nearestEdge({ x: 100, y: 300 }, WINDOW)).toBe('left')
    expect(nearestEdge({ x: 300, y: 100 }, WINDOW)).toBe('top')
  })
  it('breaks a tie towards the top, then the bottom, then the left', () => {
    expect(nearestEdge({ x: 400, y: 400 }, WINDOW)).toBe('top')
    expect(nearestEdge({ x: 640, y: 400 }, { width: 1280, height: 800 })).toBe('top')
    expect(nearestEdge({ x: 100, y: 100 }, { width: 200, height: 200 })).toBe('top')
    expect(nearestEdge({ x: 100, y: 150 }, { width: 200, height: 200 })).toBe('bottom')
  })
})

describe('inStrip', () => {
  it('is the thin strip on the bar’s own edge only', () => {
    expect(inStrip({ x: 500, y: 0 }, WINDOW, 'top')).toBe(true)
    expect(inStrip({ x: 500, y: HOVER_STRIP_PX }, WINDOW, 'top')).toBe(true)
    expect(inStrip({ x: 500, y: HOVER_STRIP_PX + 1 }, WINDOW, 'top')).toBe(false)
    expect(inStrip({ x: 500, y: 0 }, WINDOW, 'bottom')).toBe(false)
    expect(inStrip({ x: 500, y: 799 }, WINDOW, 'bottom')).toBe(true)
    expect(inStrip({ x: 0, y: 300 }, WINDOW, 'left')).toBe(true)
    expect(inStrip({ x: 1279, y: 300 }, WINDOW, 'right')).toBe(true)
    expect(inStrip({ x: 1279, y: 300 }, WINDOW, 'left')).toBe(false)
  })
})

describe('barShown and revealStep', () => {
  it('always and never ignore the pointer, hover follows it', () => {
    expect(barShown('always', false)).toBe(true)
    expect(barShown('never', true)).toBe(false)
    expect(barShown('hover', true)).toBe(true)
    expect(barShown('hover', false)).toBe(false)
  })
  it('shows near the edge or over the bar, keeps while held, else hides later', () => {
    expect(revealStep(true, false, false)).toBe('show')
    expect(revealStep(false, true, false)).toBe('show')
    expect(revealStep(false, false, true)).toBe('keep')
    expect(revealStep(false, false, false)).toBe('hide-later')
  })
})

describe('layout', () => {
  it('knows the vertical edges and the edge names', () => {
    expect(isVertical('left') && isVertical('right')).toBe(true)
    expect(isVertical('top') || isVertical('bottom')).toBe(false)
    expect(isEdge('top')).toBe(true)
    expect(isEdge('middle')).toBe(false)
  })
  it('gives words to a wide window, icons to a narrow one and to a vertical bar', () => {
    expect(wordsFit('top', { width: 1920, height: 1080 }, 12)).toBe(true)
    expect(wordsFit('top', WINDOW, 13)).toBe(false)
    expect(wordsFit('left', { width: 1920, height: 1080 }, 2)).toBe(false)
  })
})
