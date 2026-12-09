// The in-game toolbar (#245): the pure decisions. Which window edge it sits on and the one nearest a
// drag, the thin strip along an edge that brings it up, when it shows in each mode, and whether its
// tools have room for their words. Pointer positions are the window's own px (what `clientX` and
// `innerWidth` give, the zoom of the page left out); the toolbar's CSS places it by edge, so no
// geometry here is in the zoomed page's px.

export const EDGES = ['top', 'bottom', 'left', 'right'] as const
export type Edge = (typeof EDGES)[number]
export const DEFAULT_EDGE: Edge = 'top'

export const MODES = ['always', 'hover', 'never'] as const
export type Mode = (typeof MODES)[number]
export const DEFAULT_MODE: Mode = 'hover'

/** The strip along the window's edge where the pointer brings the bar up, in px. */
export const HOVER_STRIP_PX = 6
/** The bar goes away this long after the pointer left both the strip and the bar. */
export const HIDE_AFTER_MS = 2000
/** And is shown this long when a game starts, so the user learns it is there. */
export const SHOW_AT_START_MS = 2000
/** What a tool with its words and its key needs, on average, along a horizontal bar. */
export const WORDS_TOOL_PX = 100

export interface Size {
  width: number
  height: number
}
export interface Point {
  x: number
  y: number
}

export const isEdge = (v: unknown): v is Edge => EDGES.includes(v as Edge)
export const isMode = (v: unknown): v is Mode => MODES.includes(v as Mode)

/** The bar runs up and down along the left and the right edge. */
export const isVertical = (edge: Edge) => edge === 'left' || edge === 'right'

/** The edge nearest a point of the window: where a drag lets go (a tie goes top, bottom, left). */
export function nearestEdge(p: Point, window: Size): Edge {
  const distance: Record<Edge, number> = {
    top: p.y,
    bottom: window.height - p.y,
    left: p.x,
    right: window.width - p.x,
  }
  return EDGES.reduce((best, e) => (distance[e] < distance[best] ? e : best), EDGES[0])
}

/** The pointer is within the strip on the bar's edge (it sits on the window's border). */
export function inStrip(p: Point, window: Size, edge: Edge, strip = HOVER_STRIP_PX): boolean {
  switch (edge) {
    case 'top':
      return p.y <= strip
    case 'bottom':
      return p.y >= window.height - strip
    case 'left':
      return p.x <= strip
    case 'right':
      return p.x >= window.width - strip
  }
}

/** Whether the bar is on screen: `always` and `never` decide alone, `hover` follows `revealed`. */
export function barShown(mode: Mode, revealed: boolean): boolean {
  if (mode === 'always') return true
  if (mode === 'never') return false
  return revealed
}

/**
 * What the bar does after the pointer moved: it is brought up by the strip or by being over the
 * bar, it is let go (hidden after `HIDE_AFTER_MS`) when neither holds and nothing keeps it (a
 * drag, the menu or a panel open).
 */
export type Reveal = 'show' | 'hide-later' | 'keep'
export function revealStep(near: boolean, overBar: boolean, held: boolean): Reveal {
  if (near || overBar) return 'show'
  return held ? 'keep' : 'hide-later'
}

/** The tools have room for their words (else the icons alone, with their words in a tooltip). */
export function wordsFit(edge: Edge, window: Size, tools: number): boolean {
  if (isVertical(edge)) return false
  return tools * WORDS_TOOL_PX <= window.width
}
