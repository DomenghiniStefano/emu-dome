// Alignment help for the touch editor (Trello #415): while a control is dragged, an edge or the
// centre of its box within `SNAP_PX` of an edge or centre of another control, of a game screen
// or of the middle of the area pulls it onto that line. Pure. The two axes snap on their own and
// nothing is ever held: past the threshold the control is where the finger puts it. The lines
// used are returned so a design can draw guides later.
import type { Rect } from './touchLayout'

/** How close (CSS px) a line of the dragged box must come to a target's line to snap to it. */
export const SNAP_PX = 6

/** The id a snap line gives the middle of the area. */
export const AREA_TARGET = 'area'

/** Something to align with: a control or a screen by its id. */
export interface SnapTarget {
  id: string
  rect: Rect
}

/** A line the box snapped to. `axis` `x`: a vertical line at `at` px from the left (the box
 * moved sideways to it); `y`: a horizontal line at `at` px from the top. `targets` are the ids
 * of every target that has a line there (`AREA_TARGET` for the area's middle). `from` / `to` are
 * the extent of the line along the other axis (px): from the outermost edge of the snapped box to
 * the outermost edge of those targets, the whole area when the middle of the area is one. */
export interface SnapLine {
  axis: 'x' | 'y'
  at: number
  targets: string[]
  from: number
  to: number
}

export interface Snap {
  /** How far the box moves to meet the lines (px); 0 on an axis with no line. */
  dx: number
  dy: number
  lines: SnapLine[]
}

const EPS = 0.01

/** The three lines of one axis of a box: its start, its middle, its end. */
const linesOf = (a: number, b: number): number[] => [a, (a + b) / 2, b]

interface Pick {
  delta: number
  /** Where the line is (px). */
  at: number
  /** The distance between the two boxes' centres: the nearer target wins a tie. */
  away: number
}

function snapAxis(
  start: number,
  end: number,
  targets: readonly SnapTarget[],
  axis: 'x' | 'y',
  area: number,
): { delta: number; line: SnapLine } | null {
  const mine = linesOf(start, end)
  const centre = (start + end) / 2
  const span = (t: SnapTarget): [number, number] =>
    axis === 'x' ? [t.rect.left, t.rect.right] : [t.rect.top, t.rect.bottom]
  let best: Pick | null = null
  const consider = (delta: number, at: number, away: number) => {
    const d = Math.abs(delta)
    if (d > SNAP_PX) return
    const b = best
    if (
      !b ||
      d < Math.abs(b.delta) - EPS ||
      (Math.abs(d - Math.abs(b.delta)) <= EPS && away < b.away)
    )
      best = { delta, at, away }
  }
  for (const t of targets) {
    const [a, b] = span(t)
    const away = Math.abs((a + b) / 2 - centre)
    for (const l of linesOf(a, b)) for (const m of mine) consider(l - m, l, away)
  }
  // The middle of the area: only the box's middle meets it (an edge on it is a layout of its own).
  consider(area / 2 - centre, area / 2, Number.MAX_SAFE_INTEGER)
  const chosen = best as Pick | null
  if (!chosen) return null
  const used = targets
    .filter(t => linesOf(...span(t)).some(l => Math.abs(l - chosen.at) < EPS))
    .map(t => t.id)
  if (Math.abs(chosen.at - area / 2) < EPS) used.push(AREA_TARGET)
  return { delta: chosen.delta, line: { axis, at: chosen.at, targets: used, from: 0, to: 0 } }
}

/** `line` with its extent along the other axis: the dragged box and the targets that share it. */
function withExtent(
  line: SnapLine,
  box: Rect,
  targets: readonly SnapTarget[],
  area: { width: number; height: number },
): SnapLine {
  const along = (r: Rect): [number, number] =>
    line.axis === 'x' ? [r.top, r.bottom] : [r.left, r.right]
  let [from, to] = along(box)
  for (const id of line.targets) {
    if (id === AREA_TARGET) {
      from = 0
      to = line.axis === 'x' ? area.height : area.width
      break
    }
    const t = targets.find(o => o.id === id)
    if (!t) continue
    const [a, b] = along(t.rect)
    from = Math.min(from, a)
    to = Math.max(to, b)
  }
  return { ...line, from, to }
}

/**
 * Where `rect` (the dragged box, as the finger holds it) is pulled to: per axis the nearest line
 * of `targets` (or the area's middle) within `SNAP_PX`; on a tie the target nearer to the box.
 * `area` is the window's size, whose middle lines are targets too.
 */
export function snapMove(
  rect: Rect,
  targets: readonly SnapTarget[],
  area: { width: number; height: number },
): Snap {
  const x = snapAxis(rect.left, rect.right, targets, 'x', area.width)
  const y = snapAxis(rect.top, rect.bottom, targets, 'y', area.height)
  const dx = x?.delta ?? 0
  const dy = y?.delta ?? 0
  // The box where it ends up: the lines reach from it to the targets on them.
  const final: Rect = {
    left: rect.left + dx,
    top: rect.top + dy,
    right: rect.right + dx,
    bottom: rect.bottom + dy,
  }
  const lines = [x?.line, y?.line]
    .filter((l): l is SnapLine => l !== undefined)
    .map(l => withExtent(l, final, targets, area))
  return { dx, dy, lines }
}
