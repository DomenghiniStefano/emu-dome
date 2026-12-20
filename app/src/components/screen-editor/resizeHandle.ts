// The round resize handle of the two layout editors (C09 screens, C06 controls and screens), pure:
// where it stands outside the picked element's bottom-right corner, and the size a drag of it
// gives. Both editors use these two functions; what they do with the size (a screen's fractions,
// a control's per-cent size) is each one's.

export interface Point {
  x: number
  y: number
}
export interface Size {
  w: number
  h: number
}
/** A rectangle in the editor's area, CSS pixels. */
export interface Rect extends Point, Size {}

/** The side of the handle's hit area that placement reserves (CSS px): the phone's touch target
 * (`size-target-touch`, 48). The desktop's is smaller, and has room to spare in the same place. */
export const HANDLE_HIT = 48

/**
 * Where the handle's hit area stands: its top-left corner, in the area's pixels. Outside the
 * element's bottom-right corner; on a side with no room left for it (the element's edge at the
 * area's edge, or past it) it moves to the nearest inner place on that side, against the area's
 * edge or the element's own corner. `keepOut` is a rectangle the handle must not stand under (the
 * editor's open panel): then the first of the other places at that corner that is clear of it.
 */
export function handleAt(
  rect: Rect,
  area: Size,
  hit: number = HANDLE_HIT,
  keepOut: Rect | null = null,
): Point {
  const outside = (start: number, size: number, whole: number) => {
    const end = start + size
    return end + hit <= whole ? end : Math.min(end, whole) - hit
  }
  const inner = (start: number, size: number, whole: number) => Math.min(start + size, whole) - hit
  const preferred = {
    x: outside(rect.x, rect.w, area.w),
    y: outside(rect.y, rect.h, area.h),
  }
  if (!keepOut || !meets(preferred, hit, keepOut)) return preferred
  // Under something (the editor's panel): the other places at the corner, the inner one last.
  const xs = [preferred.x, inner(rect.x, rect.w, area.w)]
  const ys = [preferred.y, inner(rect.y, rect.h, area.h)]
  for (const x of xs) {
    for (const y of ys) {
      if (!meets({ x, y }, hit, keepOut)) return { x, y }
    }
  }
  // The corner itself is under the panel: slide along the bottom edge clear of it, or down the
  // right edge, as long as the handle stays on the element.
  const clearX = Math.min(...xs, keepOut.x - hit)
  const clearY = keepOut.y + keepOut.h
  const slides = [
    { x: clearX, y: preferred.y },
    { x: preferred.x, y: clearY },
  ]
  for (const at of slides) {
    const on = at.x >= rect.x && at.y >= rect.y && at.x + hit <= area.w && at.y + hit <= area.h
    if (on && !meets(at, hit, keepOut)) return at
  }
  return preferred
}

/** Where the element's bottom-right corner (clamped to the area) falls inside the handle's hit
 * area at `at`, from its top-left: the place of the handle's 12 px square, which marks the corner
 * wherever `handleAt` put the hit area (outside the corner, or moved inside at the area's edge). */
export const cornerIn = (rect: Rect, area: Size, at: Point): Point => ({
  x: Math.min(rect.x + rect.w, area.w) - at.x,
  y: Math.min(rect.y + rect.h, area.h) - at.y,
})

/** A `hit` square at `at` overlaps `r`. */
function meets(at: Point, hit: number, r: Rect): boolean {
  return at.x < r.x + r.w && at.x + hit > r.x && at.y < r.y + r.h && at.y + hit > r.y
}

export interface DragLimits {
  /** The smallest and the largest the element gets. */
  min: Size
  max: Size
  /** The element keeps its width over height. */
  keepAspect: boolean
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi))

/**
 * The size a drag of the handle gives: `start` is the element's size when the finger went down,
 * `delta` how far the finger has travelled since. The element's top-left stays where it is (the
 * caller keeps it), so the corner follows the finger. Keeping the aspect, one scale serves both
 * sides: the one the finger asks for along the axis it moved most (relative to the side), a pull
 * right or down growing it and a push left or up shrinking it, kept inside the limits; free, each
 * side goes its own way.
 */
export function dragSize(start: Size, delta: Point, limits: DragLimits): Size {
  const { min, max } = limits
  if (!limits.keepAspect || start.w <= 0 || start.h <= 0) {
    return {
      w: clamp(start.w + delta.x, min.w, max.w),
      h: clamp(start.h + delta.y, min.h, max.h),
    }
  }
  const across = 1 + delta.x / start.w
  const down = 1 + delta.y / start.h
  const scale = Math.abs(across - 1) >= Math.abs(down - 1) ? across : down
  const least = Math.max(min.w / start.w, min.h / start.h)
  const most = Math.min(max.w / start.w, max.h / start.h)
  const s = clamp(scale, least, most)
  return { w: start.w * s, h: start.h * s }
}
