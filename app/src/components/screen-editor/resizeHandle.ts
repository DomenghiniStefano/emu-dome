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

/** The side of the handle's hit area that placement reserves (CSS px): the phone's touch minimum
 * (README: 44). The desktop's is smaller, and has room to spare in the same place. */
export const HANDLE_HIT = 44

/**
 * Where the handle's hit area stands: its top-left corner, in the area's pixels. Outside the
 * element's bottom-right corner; on a side with no room left for it (the element's edge at the
 * area's edge, or past it) it moves to the nearest inner place on that side, against the area's
 * edge or the element's own corner.
 */
export function handleAt(rect: Rect, area: Size, hit: number = HANDLE_HIT): Point {
  const place = (start: number, size: number, whole: number) => {
    const end = start + size
    return end + hit <= whole ? end : Math.min(end, whole) - hit
  }
  return { x: place(rect.x, rect.w, area.w), y: place(rect.y, rect.h, area.h) }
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
