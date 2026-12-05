// G12 «Tabella dei tasti»: where the table sits over the game, pure. The stored placement
// (`pad.ktplace`, `KeyTablePlacement`) is fractions of the window, so it follows a window that
// grows or shrinks; this module turns it into pixels, keeps the table inside the window and
// moves or resizes it for a drag. The component and the composable only carry it out.
import type { KeyTablePlacement } from '@/generated/KeyTablePlacement'

/** The window's size, CSS px. */
export interface Area {
  width: number
  height: number
}

/** A box over the window, CSS px. */
export interface Rect {
  left: number
  top: number
  width: number
  height: number
}

/** The narrowest and the lowest the table can be made. */
export const MIN_WIDTH = 280
export const MIN_HEIGHT = 120
/** The room the title bar needs: what shows of a collapsed table, and the most it may hang out. */
export const BAR_HEIGHT = 32
/** The first placement: this wide at most, this high at most, this far from the top. */
const FIRST_WIDTH = 560
const FIRST_HEIGHT = 320
const FIRST_TOP = 12
/** From this width the groups sit side by side. */
export const TWO_COLUMNS_FROM = 520

const clamp = (v: number, low: number, high: number) =>
  Math.min(Math.max(v, low), Math.max(low, high))
const round = (v: number) => Math.round(v * 10000) / 10000

/**
 * `r` kept inside `area`: at least the minimum size (never more than the window), the whole box
 * in the window, or, collapsed, its title bar.
 */
export function fitRect(r: Rect, area: Area, collapsed: boolean): Rect {
  const width = clamp(r.width, Math.min(MIN_WIDTH, area.width), area.width)
  const height = clamp(r.height, Math.min(MIN_HEIGHT, area.height), area.height)
  const shown = collapsed ? Math.min(BAR_HEIGHT, height) : height
  return {
    left: clamp(r.left, 0, area.width - width),
    top: clamp(r.top, 0, area.height - shown),
    width,
    height,
  }
}

/** The first time: open, at the top and in the middle. */
export function firstPlacement(area: Area): KeyTablePlacement {
  const width = Math.min(FIRST_WIDTH, area.width - 2 * FIRST_TOP)
  const height = Math.min(FIRST_HEIGHT, area.height * 0.6)
  const rect = fitRect(
    { left: (area.width - width) / 2, top: FIRST_TOP, width, height },
    area,
    false,
  )
  return toPlacement(rect, area, false)
}

/** A stored placement as a box in `area`, kept inside it. */
export function toRect(p: KeyTablePlacement, area: Area): Rect {
  return fitRect(
    {
      left: p.x * area.width,
      top: p.y * area.height,
      width: p.w * area.width,
      height: p.h * area.height,
    },
    area,
    p.collapsed,
  )
}

/** A box as the stored placement: fractions of `area`. */
export function toPlacement(r: Rect, area: Area, collapsed: boolean): KeyTablePlacement {
  return {
    x: round(r.left / area.width),
    y: round(r.top / area.height),
    w: round(r.width / area.width),
    h: round(r.height / area.height),
    collapsed,
  }
}

/** The box moved by a drag of (`dx`, `dy`) from where it started, kept inside the window. */
export function dragged(start: Rect, dx: number, dy: number, area: Area, collapsed: boolean): Rect {
  return fitRect({ ...start, left: start.left + dx, top: start.top + dy }, area, collapsed)
}

/** The box resized from its bottom-right corner by (`dx`, `dy`): its top-left stays where it is. */
export function resized(start: Rect, dx: number, dy: number, area: Area): Rect {
  return fitRect(
    {
      ...start,
      width: Math.min(start.width + dx, area.width - start.left),
      height: Math.min(start.height + dy, area.height - start.top),
    },
    area,
    false,
  )
}

/** How many columns of groups a table this wide has. */
export const columnsFor = (width: number): 1 | 2 => (width >= TWO_COLUMNS_FROM ? 2 : 1)

/** A stored value (`pad.ktplace`'s text) as a placement; null for none or one that is not one. */
export function parsePlacement(text: unknown): KeyTablePlacement | null {
  if (typeof text !== 'string' || text === '') return null
  try {
    const v: unknown = JSON.parse(text)
    if (typeof v !== 'object' || v === null) return null
    const p = v as Record<string, unknown>
    const fraction = (n: unknown): n is number => typeof n === 'number' && n >= 0 && n <= 1
    if (
      !fraction(p.x) ||
      !fraction(p.y) ||
      !fraction(p.w) ||
      !fraction(p.h) ||
      typeof p.collapsed !== 'boolean'
    )
      return null
    return { x: p.x, y: p.y, w: p.w, h: p.h, collapsed: p.collapsed }
  } catch {
    return null
  }
}
