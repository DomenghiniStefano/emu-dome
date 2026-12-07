// G12 «Tabella dei tasti»: where the table sits over the game, pure. The stored placement
// (`pad.ktplace`, `KeyTablePlacement`) is fractions of the window, so it follows a window that
// grows or shrinks; this module turns it into pixels, keeps the table inside the window and
// moves or resizes it for a drag. The component and the composable only carry it out.
// The input display (#242, `pad.idplace`) is moved and resized by the same code, with its own
// `BoxLimits`: a smaller minimum, and a fixed shape (`aspect`) its drawing keeps.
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

/** What a panel moved and resized like the key table may be made. */
export interface BoxLimits {
  minWidth: number
  minHeight: number
  /** The shape of what is under the title bar (width over height): the box keeps it, its height
   * always the title bar's `BAR_HEIGHT` plus the content's at that width. None: any shape. */
  aspect?: number
  /** The room above the content (default `BAR_HEIGHT`: the title bar; 0 for a box with none). */
  bar?: number
  /** Padding on all four sides of the content (default 0). */
  inset?: number
}

const barOf = (limits: BoxLimits) => limits.bar ?? BAR_HEIGHT
const insetOf = (limits: BoxLimits) => limits.inset ?? 0
/** The height of a fixed-shape box this wide: its bar, its padding and the content at the rest. */
export function heightAt(width: number, limits: BoxLimits): number {
  const inset = insetOf(limits)
  return barOf(limits) + 2 * inset + (width - 2 * inset) / (limits.aspect ?? 1)
}
/** The widest a fixed-shape box can be in `height`. */
function widthIn(height: number, limits: BoxLimits): number {
  const inset = insetOf(limits)
  return (height - barOf(limits) - 2 * inset) * (limits.aspect ?? 1) + 2 * inset
}

/** The key table's. */
export const KEY_TABLE_LIMITS: BoxLimits = { minWidth: MIN_WIDTH, minHeight: MIN_HEIGHT }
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
export function fitRect(
  r: Rect,
  area: Area,
  collapsed: boolean,
  limits: BoxLimits = KEY_TABLE_LIMITS,
): Rect {
  let width = clamp(r.width, Math.min(limits.minWidth, area.width), area.width)
  let height = clamp(r.height, Math.min(limits.minHeight, area.height), area.height)
  if (limits.aspect) {
    // The content's shape rules: as wide as asked, as high as the window lets it be.
    width = Math.min(width, widthIn(area.height, limits))
    height = heightAt(width, limits)
  }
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
export function toRect(
  p: KeyTablePlacement,
  area: Area,
  limits: BoxLimits = KEY_TABLE_LIMITS,
): Rect {
  return fitRect(
    {
      left: p.x * area.width,
      top: p.y * area.height,
      width: p.w * area.width,
      height: p.h * area.height,
    },
    area,
    p.collapsed,
    limits,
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
export function dragged(
  start: Rect,
  dx: number,
  dy: number,
  area: Area,
  collapsed: boolean,
  limits: BoxLimits = KEY_TABLE_LIMITS,
): Rect {
  return fitRect({ ...start, left: start.left + dx, top: start.top + dy }, area, collapsed, limits)
}

/** A corner of the box: north / south, west / east. */
export type Corner = 'nw' | 'ne' | 'sw' | 'se'
export const CORNERS: readonly Corner[] = ['nw', 'ne', 'sw', 'se']

/**
 * The box resized from `corner` by a drag of (`dx`, `dy`): the opposite corner stays where it
 * is. With a fixed shape the larger of the two moves leads, and the box never grows out of the
 * window.
 */
export function resized(
  start: Rect,
  dx: number,
  dy: number,
  area: Area,
  limits: BoxLimits = KEY_TABLE_LIMITS,
  corner: Corner = 'se',
): Rect {
  const west = corner === 'nw' || corner === 'sw'
  const north = corner === 'nw' || corner === 'ne'
  // How much the box grows: a drag away from the corner that stays.
  const growX = west ? -dx : dx
  const growY = north ? -dy : dy
  const right = start.left + start.width
  const bottom = start.top + start.height
  const roomX = west ? right : area.width - start.left
  const roomY = north ? bottom : area.height - start.top
  const aspect = limits.aspect
  const lead = aspect && Math.abs(growY * aspect) > Math.abs(growX) ? growY * aspect : growX
  const room = aspect ? widthIn(roomY, limits) : Infinity
  // The size first (the limits and the window decide it), then the edges that moved.
  const size = fitRect(
    {
      left: 0,
      top: 0,
      width: Math.min(aspect ? start.width + lead : start.width + growX, roomX, room),
      height: Math.min(start.height + growY, roomY),
    },
    area,
    false,
    limits,
  )
  return fitRect(
    {
      left: west ? right - size.width : start.left,
      top: north ? bottom - size.height : start.top,
      width: size.width,
      height: size.height,
    },
    area,
    false,
    limits,
  )
}

/** The least a panel's content is shrunk to fit: below it, what does not fit is cut. */
export const MIN_ZOOM = 0.3

/**
 * The zoom at which a panel's content fits its room, with no scrollbar: whole when it fits, else
 * shrunk by what overflows. `overflow(zoom)` draws the content at `zoom` and says its height over
 * the room's; the content reflows at each zoom (a narrower zoom holds more per line), so a few
 * rounds, never under `MIN_ZOOM`.
 */
export function fitZoom(overflow: (zoom: number) => number, rounds = 4): number {
  let zoom = 1
  for (let round = 0; round < rounds; round++) {
    const over = overflow(zoom)
    if (over <= 1) return zoom
    zoom = Math.max(MIN_ZOOM, zoom / over)
    if (zoom === MIN_ZOOM) break
  }
  // The last zoom tried, kept if it fits, else shrunk once more by what is still over.
  const over = overflow(zoom)
  return over <= 1 ? zoom : Math.max(MIN_ZOOM, zoom / over)
}

/**
 * The columns and the zoom a shrunk list is drawn at: shrunk, a list has more room across (a table
 * `width` wide at zoom 0.5 lays out as one twice as wide), so two columns may fit where one would
 * have to shrink further. `zoomFor(columns)` is `fitZoom` with that many columns; two only where
 * the table, at their zoom, is as wide as two columns need, the larger zoom wins, and at a tie the
 * columns of the table's own width.
 */
export function fitColumns(
  width: number,
  zoomFor: (columns: 1 | 2) => number,
): { columns: 1 | 2; zoom: number } {
  const one = zoomFor(1)
  const two = zoomFor(2)
  if (width / two < TWO_COLUMNS_FROM || one > two) return { columns: 1, zoom: one }
  if (two > one) return { columns: 2, zoom: two }
  return { columns: columnsFor(width), zoom: one }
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
