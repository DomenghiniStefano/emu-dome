// The touch controls' layouts (Trello #29, C05): where each control sits, per console and
// orientation. A layout is each control's centre as fractions of the game area (the window), its
// size and opacity in per cent and what it does under the finger (`TouchLayout`, generated from
// emudome_core::touch, which also says which controls a console has and the size / opacity
// limits: `TouchSetup`). The defaults are written here, anchored to the window's edges in CSS
// pixels so the clusters keep their shape on every phone, and turned into fractions for the area
// they are drawn in. Moving, resizing, snapping to the 8 px grid and the band a portrait layout
// keeps for itself are here too, pure. A control's own box (its size at 100%) is the design
// system's (`--pk-dpad`, `--pk-face`…, tokens/density.css): the screens measure it and pass it in.
//
// DS and 3DS on a phone (owner, 2026-11-22): the two screens large and apart, composed by Rust
// (`screens.cycle` `auto`, emudome_core::screens). Upright the top screen under the camera, the
// strip between the screens holding L, the menu and R, the touch screen on the band of the d-pad,
// A B X Y, Select and Start; on its side the screens side by side at the top, the controls over
// the strip below and the screens' lower outer corners. The layout tells Rust its part with
// `reservedInset`: the band and the strip upright, the camera's edge on its side.
//
// Compact (owner, 2026-11-22): the boxes are small (spacing.css `pad-*`: d-pad 116, face buttons
// 48 in a 128 diamond, Select / Start 60 × 32, L / R 84 × 36 in a 36 strip), so on a 360 × 780
// phone the two DS screens are edge to edge, 360 × 270 each, and on every phone one band layout
// fits: Select and Start in a column between the d-pad and the face buttons.
import type {
  ConsoleId,
  CustomScreen,
  TouchControl,
  TouchControlId,
  TouchLayout,
  TouchOrientation,
  TouchSetup,
} from '@/emu'
import { NO_INSET, type InsetPx } from '@/components/game/inset'
import { dragSize } from '@/components/screen-editor/resizeHandle'

/** The window's edges the system keeps (the camera's notch), CSS pixels. */
export interface SafeEdges {
  top: number
  right: number
  left: number
}

/** The area the fractions are of, in CSS pixels, and its safe edges (none when not given). */
export interface Area {
  width: number
  height: number
  safe?: SafeEdges
}

const NO_SAFE: SafeEdges = Object.freeze({ top: 0, right: 0, left: 0 })
const safeOf = (area: Area): SafeEdges => area.safe ?? NO_SAFE

/** A control's own box at 100%, CSS pixels. */
export interface Box {
  w: number
  h: number
}

/** The editor's snapping grid (owner's card: 8 px). */
export const GRID_PX = 8
/** The smallest a touch target gets, CSS pixels (README: 44). */
export const TOUCH_MIN_PX = 44
/** A size step of the editor (per cent). */
export const SIZE_STEP = 5
/** The size and opacity a new control starts with. */
export const DEFAULT_SIZE = 100
export const DEFAULT_OPACITY = 100

/** Where a default control sits: an anchor of the area (0, ½ or 1 of each side, or across the
 * middle of the strip between a DS's screens upright, `STRIP`) and the offset of its centre from
 * it, in CSS pixels. */
type Anchor = readonly [ax: 0 | 0.5 | 1, ay: 0 | 0.5 | 1 | typeof STRIP, dx: number, dy: number]
type Placement = Partial<Record<TouchControlId, Anchor>>
/** A default, and for a two-screen console upright the band at the bottom it keeps (its
 * controls' highest top and a grid step, CSS px): the strip's middle is halfway between the top
 * of the window's safe part and the band (Rust puts the screens against both, `Align::Apart`). */
interface Defaults {
  place: Placement
  band?: number
}

/** The anchor in the middle of the strip between the two screens, upright. */
const STRIP = 'strip'
/** The strip between the two screens upright (L, menu and R: as tall as their boxes,
 * spacing.css `pad-strip`), and the line between them on its side: `Inset::between`, CSS px. */
export const STRIP_PX = 36
export const SIDE_GAP_PX = GRID_PX
/** On its side, the least the screens keep from each edge of the window (the camera's edge
 * keeps its notch when larger). */
export const SIDE_EDGE_PX = 2 * GRID_PX

/** The consoles that share a default layout. */
type Family = 'gb' | 'gba' | 'nds' | '3ds'
const FAMILY: Record<ConsoleId, Family> = {
  gb: 'gb',
  gbc: 'gb',
  gba: 'gba',
  nds: 'nds',
  '3ds': '3ds',
}

/** Four face buttons around a centre (the DS / 3DS diamond, 128 across with the 48 buttons): A
 * right, B below, X above, Y left. */
function diamond(ax: 0 | 1, ay: 0 | 1, cx: number, cy: number, arm = 40): Placement {
  return {
    a: [ax, ay, cx + arm, cy],
    b: [ax, ay, cx, cy + arm],
    x: [ax, ay, cx, cy - arm],
    y: [ax, ay, cx - arm, cy],
  }
}

// Landscape: the game in the middle, the controls in the columns on either side, Select / Start /
// menu included (#29: nothing over the picture; the game is fitted between the columns,
// `reservedInset`). Portrait: the controls in a band at the bottom, the game right above it.
// The two-screen consoles: `DUAL` (upright) and `DUAL_LANDSCAPE`.
/** GB / GBC and GBA's A and B: A up and to the right of B, 64 apart. */
const AB: Placement = {
  a: [1, 1, -56, -130],
  b: [1, 1, -112, -98],
}
const AB_SIDE: Placement = {
  a: [1, 1, -56, -140],
  b: [1, 1, -112, -100],
}

const DEFAULTS: Record<'gb' | 'gba', Record<TouchOrientation, Placement>> = {
  gb: {
    // The columns 148 px wide on the left (the d-pad), 144 on the right (B).
    landscape: {
      dpad: [0, 1, 82, -100],
      ...AB_SIDE,
      select: [0, 0, 50, 34],
      start: [1, 0, -50, 34],
      menu: [1, 0, -120, 34],
    },
    // The band 176 px tall: the d-pad's top and a grid step; the menu between the clusters.
    portrait: {
      dpad: [0, 1, 82, -110],
      ...AB,
      select: [0.5, 1, -36, -30],
      start: [0.5, 1, 36, -30],
      menu: [0.5, 1, 0, -120],
    },
  },
  gba: {
    landscape: {
      l: [0, 0, 50, 34],
      r: [1, 0, -50, 34],
      dpad: [0, 1, 82, -100],
      ...AB_SIDE,
      select: [0, 0, 50, 84],
      start: [1, 0, -50, 84],
      menu: [1, 0, -50, 128],
    },
    // L over the d-pad and R over the face buttons: the band 220 px tall.
    portrait: {
      l: [0, 1, 50, -194],
      r: [1, 1, -50, -194],
      dpad: [0, 1, 82, -110],
      ...AB,
      select: [0.5, 1, -36, -30],
      start: [0.5, 1, 36, -30],
      menu: [0.5, 1, 0, -120],
    },
  },
}

/** The strip's L, menu and R, upright: L and R 8 px from the edges. */
const STRIP_ROW: Placement = {
  l: [0, STRIP, 50, 0],
  menu: [0.5, STRIP, 0, 0],
  r: [1, STRIP, -50, 0],
}
/** Upright: Select over Start in the column between the d-pad (its right edge 140 px in) and the
 * face buttons (their left edge 146 px from the right), at the d-pad's middle, 2 px apart. */
const SELECT_START_COLUMN: Placement = {
  select: [0.5, 1, 0, -112],
  start: [0.5, 1, 0, -78],
}

/** The two-screen consoles upright, the same on every phone. DS: the band 166 px, the d-pad and
 * the 128 diamond side by side (their tops 158 px from the bottom); on a 360 × 780 phone with its
 * 38 px camera edge the two screens are 360 × 270, edge to edge, the strip 36 between them. */
const DUAL: Record<'nds' | '3ds', Defaults> = {
  nds: {
    band: 158 + GRID_PX,
    place: {
      ...STRIP_ROW,
      dpad: [0, 1, 82, -94],
      ...diamond(1, 1, -82, -94),
      ...SELECT_START_COLUMN,
    },
  },
  // The Circle Pad over the d-pad, as on the console, the diamond beside them: the band 272 px,
  // the top screen full width from 360 × 780 (camera edge 38) or 360 × 740.
  '3ds': {
    band: 264 + GRID_PX,
    place: {
      ...STRIP_ROW,
      circlePad: [0, 1, 82, -212],
      dpad: [0, 1, 82, -94],
      ...diamond(1, 1, -82, -150),
      ...SELECT_START_COLUMN,
    },
  },
}

/** The two-screen consoles on their side: over the strip under the screens and their lower outer
 * corners, L and R small in the lower corners. DS: the d-pad beside L, the face buttons beside R,
 * Select and Start at the bottom middle with the menu above them. 3DS: the Circle Pad takes the
 * d-pad's place, the d-pad goes over L, and Select, Start and the menu stand in one column. */
const DUAL_LANDSCAPE: Record<'nds' | '3ds', Placement> = {
  nds: {
    l: [0, 1, 50, -26],
    r: [1, 1, -50, -26],
    dpad: [0, 1, 160, -70],
    ...diamond(1, 1, -166, -74),
    select: [0.5, 1, -36, -26],
    start: [0.5, 1, 36, -26],
    menu: [0.5, 1, 0, -70],
  },
  '3ds': {
    l: [0, 1, 50, -26],
    r: [1, 1, -50, -26],
    dpad: [0, 1, 66, -110],
    circlePad: [0, 1, 186, -62],
    ...diamond(1, 1, -166, -74),
    start: [0.5, 1, 0, -26],
    select: [0.5, 1, 0, -62],
    menu: [0.5, 1, 0, -102],
  },
}

/** Whether `console` has two screens (its default keeps them apart on a phone). */
export const isDualScreen = (console: ConsoleId): boolean =>
  FAMILY[console] === 'nds' || FAMILY[console] === '3ds'

/** The default of `console` held `orientation`. */
function defaultsOf(console: ConsoleId, orientation: TouchOrientation): Defaults {
  const family = FAMILY[console]
  if (family === 'nds' || family === '3ds') {
    if (orientation === 'landscape') return { place: DUAL_LANDSCAPE[family] }
    return DUAL[family]
  }
  return { place: DEFAULTS[family][orientation] }
}

/** The band a two-screen console's default keeps upright, CSS px (0 for the others and on the
 * side): what `reservedBottom` measures on it with the design system's boxes. */
export const defaultBand = (console: ConsoleId, orientation: TouchOrientation) =>
  defaultsOf(console, orientation).band ?? 0

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)
/** Fractions are stored with 4 decimals (`Layouts::to_items`). */
const round4 = (v: number) => Math.round(v * 10_000) / 10_000

/** A control of `id` at the centre (`cx`, `cy`) px of `area`, with the standard look. */
function placed(id: TouchControlId, cx: number, cy: number, area: Area): TouchControl {
  return {
    id,
    x: round4(clamp(cx / area.width, 0, 1)),
    y: round4(clamp(cy / area.height, 0, 1)),
    size: DEFAULT_SIZE,
    opacity: DEFAULT_OPACITY,
    behaviour: 'tap',
  }
}

/** Where `id` sits by default on `console` held `orientation` (null: no default place). */
function defaultPlace(
  console: ConsoleId,
  orientation: TouchOrientation,
  id: TouchControlId,
  area: Area,
): TouchControl | null {
  const { place, band = 0 } = defaultsOf(console, orientation)
  const anchor = place[id]
  if (!anchor) return null
  const [ax, ay, dx, dy] = anchor
  const y = ay === STRIP ? (safeOf(area).top + area.height - band) / 2 : ay * area.height
  return placed(id, ax * area.width + dx, y + dy, area)
}

/** The default layout of `console` held `orientation` in `area`: the controls `available` (the
 * console's, `TouchSetup.available`) in their order. */
export function defaultLayout(
  console: ConsoleId,
  orientation: TouchOrientation,
  area: Area,
  available: readonly TouchControlId[],
): TouchLayout {
  return {
    controls: available.flatMap(id => defaultPlace(console, orientation, id, area) ?? []),
    screens: [],
  }
}

/** `touch.tport` / `touch.tland`: the default layout, or the user's own. */
export type LayoutChoice = 'default' | 'custom'

/** A setting's value as a layout choice: anything unknown is the default. */
export const layoutChoice = (value: unknown): LayoutChoice =>
  value === 'custom' ? 'custom' : 'default'

/** The orientation of an area: portrait when taller than wide. */
export const orientationOf = (area: Area): TouchOrientation =>
  area.height > area.width ? 'portrait' : 'landscape'

/** The layout drawn: the user's own when chosen and saved (only the controls the console has),
 * else the default. */
export function activeLayout(
  console: ConsoleId,
  setup: TouchSetup,
  orientation: TouchOrientation,
  choice: LayoutChoice,
  area: Area,
): TouchLayout {
  const saved = setup[orientation].controls.filter(c => setup.available.includes(c.id))
  if (choice === 'custom' && saved.length > 0)
    return { controls: saved, screens: setup[orientation].screens }
  return defaultLayout(console, orientation, area, setup.available)
}

// ---- Geometry ----

/** A control's rectangle in `area` at its size, CSS pixels. */
export interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

export function rectOf(c: TouchControl, area: Area, box: Box): Rect {
  const w = (box.w * c.size) / 100
  const h = (box.h * c.size) / 100
  const cx = c.x * area.width
  const cy = c.y * area.height
  return { left: cx - w / 2, top: cy - h / 2, right: cx + w / 2, bottom: cy + h / 2 }
}

/** What each control draws inside its touch box at 100% (CSS px), as the inset from the box's
 * sides: the shapes the old PadShape.vue drew (shoulder 26 tall in 36, pill 20 in 32, menu square
 * 30 × 26 in 36); face buttons, d-pad and sticks fill their box. Symmetric, so the centre is the
 * box's. Stale since the touch controls became the design system's PadKey, which fills its box:
 * the touch editor's (Trello «Ridisegno 20») to empty. */
const DRAWN_INSET: Partial<Record<TouchControlId, { x: number; y: number }>> = {
  l: { x: 0, y: 5 },
  r: { x: 0, y: 5 },
  zl: { x: 0, y: 5 },
  zr: { x: 0, y: 5 },
  start: { x: 0, y: 6 },
  select: { x: 0, y: 6 },
  menu: { x: 3, y: 5 },
}

/** The rectangle a control is drawn in (its visible shape), inside `rectOf`'s touch box: what the
 * editor's alignment lines follow. Same centre as the touch box. */
export function visibleRect(c: TouchControl, area: Area, box: Box): Rect {
  const inset = DRAWN_INSET[c.id]
  if (!inset) return rectOf(c, area, box)
  return rectOf(c, area, { w: box.w - 2 * inset.x, h: box.h - 2 * inset.y })
}

export const overlaps = (a: Rect, b: Rect) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/** The smallest size (per cent) that keeps `box` at least 44 px on its shorter side, on the
 * size grid and within the limits. A box drawn smaller than that by design (the compact L / R,
 * Select / Start and the menu, owner 2026-11-22) never shrinks below its own size. */
export function minSize(box: Box, limits: Pick<TouchSetup, 'sizeMin' | 'sizeMax'>): number {
  const short = Math.min(box.w, box.h)
  const least = Math.min(TOUCH_MIN_PX, short)
  const touch = short > 0 ? Math.ceil(((least / short) * 100) / SIZE_STEP) * SIZE_STEP : 0
  return clamp(Math.max(limits.sizeMin, touch), limits.sizeMin, limits.sizeMax)
}

/** Which axes `moveTo` puts on the grid. */
export type GridAxes = boolean | { x: boolean; y: boolean }

/** `c` with its centre at (`cx`, `cy`) px, snapped to the grid when `snap` (per axis with
 * `{ x, y }`: an axis the alignment help already placed stays where it is), its box kept inside
 * the area. */
export function moveTo(
  c: TouchControl,
  cx: number,
  cy: number,
  area: Area,
  box: Box,
  snap: GridAxes,
): TouchControl {
  const w = (box.w * c.size) / 100
  const h = (box.h * c.size) / 100
  const on = (v: number, yes: boolean) => (yes ? Math.round(v / GRID_PX) * GRID_PX : v)
  const gx = typeof snap === 'boolean' ? snap : snap.x
  const gy = typeof snap === 'boolean' ? snap : snap.y
  const x = clamp(
    on(cx, gx),
    Math.min(w / 2, area.width / 2),
    Math.max(area.width - w / 2, area.width / 2),
  )
  const y = clamp(
    on(cy, gy),
    Math.min(h / 2, area.height / 2),
    Math.max(area.height - h / 2, area.height / 2),
  )
  return { ...c, x: round4(x / area.width), y: round4(y / area.height) }
}

/** `c` moved by one grid step (the d-pad and the arrows in the editor). */
export function nudge(
  c: TouchControl,
  dx: -1 | 0 | 1,
  dy: -1 | 0 | 1,
  area: Area,
  box: Box,
): TouchControl {
  return moveTo(
    c,
    c.x * area.width + dx * GRID_PX,
    c.y * area.height + dy * GRID_PX,
    area,
    box,
    true,
  )
}

/** `c` at `size` per cent (on the size grid, at least the touch minimum, within the limits),
 * kept inside the area. */
export function resizeTo(
  c: TouchControl,
  size: number,
  area: Area,
  box: Box,
  limits: Pick<TouchSetup, 'sizeMin' | 'sizeMax'>,
): TouchControl {
  const stepped = Math.round(size / SIZE_STEP) * SIZE_STEP
  const next = { ...c, size: clamp(stepped, minSize(box, limits), limits.sizeMax) }
  return moveTo(next, c.x * area.width, c.y * area.height, area, box, false)
}

/**
 * `c` after its resize handle was dragged by (`dx`, `dy`) px: the size `dragSize` gives (the
 * handle's one rule, shared with the screens' editor; controls scale uniformly) inside the same
 * limits the pinch and the slider use, on the size steps; the control's top-left corner stays
 * where it was, so the handle's corner follows the finger.
 */
export function resizeFromHandle(
  c: TouchControl,
  dx: number,
  dy: number,
  area: Area,
  box: Box,
  limits: Pick<TouchSetup, 'sizeMin' | 'sizeMax'>,
): TouchControl {
  const start = { w: (box.w * c.size) / 100, h: (box.h * c.size) / 100 }
  if (start.w <= 0 || start.h <= 0) return c
  const left = c.x * area.width - start.w / 2
  const top = c.y * area.height - start.h / 2
  // The top-left stays put, so the control grows only as far as the window's edges allow: no room
  // left, no growth (a control already past an edge keeps its size and does not grow further).
  const fit = Math.min(((area.width - left) * 100) / box.w, ((area.height - top) * 100) / box.h)
  const room = Math.max(c.size, Math.min(limits.sizeMax, Math.floor(fit / SIZE_STEP) * SIZE_STEP))
  const fitted = { sizeMin: limits.sizeMin, sizeMax: room }
  const least = minSize(box, limits)
  const size = dragSize(
    start,
    { x: dx, y: dy },
    {
      min: { w: (box.w * least) / 100, h: (box.h * least) / 100 },
      max: { w: (box.w * room) / 100, h: (box.h * room) / 100 },
      keepAspect: true,
    },
  )
  const grown = resizeTo(c, (c.size * size.w) / start.w, area, box, fitted)
  return moveTo(
    grown,
    left + (box.w * grown.size) / 200,
    top + (box.h * grown.size) / 200,
    area,
    box,
    false,
  )
}

/** The size a pinch gives: the size it started at times how far the fingers spread. */
export const pinchSize = (start: number, startDistance: number, distance: number) =>
  startDistance > 0 ? (start * distance) / startDistance : start

/** `c`'s opacity, within the limits (per cent). */
export function withOpacity(
  c: TouchControl,
  opacity: number,
  limits: Pick<TouchSetup, 'opacityMin' | 'opacityMax'>,
): TouchControl {
  return { ...c, opacity: clamp(Math.round(opacity), limits.opacityMin, limits.opacityMax) }
}

// ---- Editing a layout ----

/** `layout` with `c` in place of the control of the same id. */
export function replace(layout: TouchLayout, c: TouchControl): TouchLayout {
  return { ...layout, controls: layout.controls.map(x => (x.id === c.id ? c : x)) }
}

/** `layout` without `id` (the menu stays: every layout keeps it). */
export function remove(layout: TouchLayout, id: TouchControlId): TouchLayout {
  if (id === 'menu') return layout
  return { ...layout, controls: layout.controls.filter(c => c.id !== id) }
}

/** The controls of the console that `layout` does not show, in the console's order. */
export const missing = (layout: TouchLayout, available: readonly TouchControlId[]) =>
  available.filter(id => !layout.controls.some(c => c.id === id))

/** `layout` with `id` back: at its default place, else where it keeps the game's room
 * (`freePlace`). `boxOf` gives the boxes of the controls already there. */
export function add(
  layout: TouchLayout,
  id: TouchControlId,
  console: ConsoleId,
  orientation: TouchOrientation,
  area: Area,
  boxOf: (id: TouchControlId) => Box,
): TouchLayout {
  if (layout.controls.some(c => c.id === id)) return layout
  const c =
    defaultPlace(console, orientation, id, area) ??
    freePlace(layout, id, console, orientation, area, boxOf)
  return { ...layout, controls: [...layout.controls, c] }
}

/**
 * Where a control with no default place (the 3DS's ZL, ZR and C-stick) is added: in the middle
 * across, and upright in the middle of the band the layout keeps, so the band, and the game or
 * the two screens above it, stay as they are (#399: in the middle of the window it grew the band
 * up to it). Its own box is not measured before it is drawn, so it goes by the band's middle, not
 * its top. With no band, or on the side (where the middle is no column's), in the middle of the
 * area.
 */
function freePlace(
  layout: TouchLayout,
  id: TouchControlId,
  console: ConsoleId,
  orientation: TouchOrientation,
  area: Area,
  boxOf: (id: TouchControlId) => Box,
): TouchControl {
  const from = isDualScreen(console) ? DUAL_BAND_FROM : BAND_FROM
  const top = orientation === 'portrait' ? bandTop(layout, area, boxOf, from) : null
  if (top === null) return placed(id, area.width / 2, area.height / 2, area)
  const midY = (top + area.height) / 2
  const box = FREE_BOX[id] ?? boxOf(id)
  const probe = placed(id, area.width / 2, midY, area)
  const others = layout.controls.map(c => rectOf(c, area, boxOf(c.id)))
  const halfW = box.w / 2
  const halfH = box.h / 2
  let best = { cx: area.width / 2, cy: midY, overlap: Infinity, dist: Infinity }
  // Spots on the grid whose box stays inside the band: not above its top (the band would grow and
  // the game above it shrink) and not past the area. The least covered one wins, the one nearest
  // the band's middle on a tie.
  for (
    let cy = Math.ceil((top + halfH) / GRID_PX) * GRID_PX;
    cy + halfH <= area.height - 1;
    cy += GRID_PX
  )
    for (
      let cx = Math.ceil(halfW / GRID_PX) * GRID_PX;
      cx + halfW <= area.width - 1;
      cx += GRID_PX
    ) {
      const r = rectOf({ ...probe, x: cx / area.width, y: cy / area.height }, area, box)
      const overlap = others.reduce((sum, o) => sum + overlapArea(r, o), 0)
      const dist = Math.hypot(cx - area.width / 2, cy - midY)
      if (overlap < best.overlap || (overlap === best.overlap && dist < best.dist))
        best = { cx, cy, overlap, dist }
    }
  return placed(id, best.cx, best.cy, area)
}

/** The boxes of the controls that have no default place (the 3DS's ZL, ZR and C-stick), at 100%:
 * the design system's (`--pk-sh-w` x `--pk-sh-h`, `--pk-stick`), since a control not
 * drawn yet is measured as a placeholder. */
const FREE_BOX: Partial<Record<TouchControlId, Box>> = {
  zl: { w: 84, h: 36 },
  zr: { w: 84, h: 36 },
  cStick: { w: 104, h: 104 },
}

/** The area two rectangles share, CSS px squared. */
const overlapArea = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))

/** Upright, the controls whose centre is below this share of the height are the bottom band's;
 * those above it (one the user put at the top) are not counted. Under a half so a band's highest
 * control (GBA's L and R, 194 px from the bottom) still counts on a short phone. */
const BAND_FROM = 0.4
/** The same for a two-screen console: L, the menu and R in the strip between the screens stand
 * above the middle (0.42 of the height on a 360 × 780 phone) and are not the band's. */
const DUAL_BAND_FROM = 0.5

/**
 * How much of the bottom of a portrait area the layout keeps for itself, CSS pixels: from the
 * top of the highest control of the band (`BAND_FROM`, and a grid step of air) to the bottom. The
 * game is drawn right above it (`reservedInset`). 0 in landscape or with no control there.
 */
export function reservedBottom(
  layout: TouchLayout,
  area: Area,
  boxOf: (id: TouchControlId) => Box,
  from = BAND_FROM,
): number {
  if (orientationOf(area) !== 'portrait') return 0
  const top = bandTop(layout, area, boxOf, from)
  if (top === null) return 0
  return Math.max(0, Math.round(area.height - top + GRID_PX))
}

/** The top of the highest control of the band (its centre at `from` of the height or below),
 * CSS px; null with none. */
function bandTop(
  layout: TouchLayout,
  area: Area,
  boxOf: (id: TouchControlId) => Box,
  from: number,
): number | null {
  const tops = layout.controls.filter(c => c.y >= from).map(c => rectOf(c, area, boxOf(c.id)).top)
  return tops.length === 0 ? null : Math.min(...tops)
}

/**
 * How much of each side of a landscape area the layout keeps for itself, CSS pixels: on the left
 * up to the right edge of the controls wholly in the left half, on the right from the left edge
 * of those wholly in the right half (and a grid step of air). A control across the middle is not
 * counted (a layout of the user's that puts one over the game keeps it there). 0 in portrait.
 */
export function reservedSides(
  layout: TouchLayout,
  area: Area,
  boxOf: (id: TouchControlId) => Box,
): { left: number; right: number } {
  if (orientationOf(area) !== 'landscape') return { left: 0, right: 0 }
  const middle = area.width / 2
  const rects = layout.controls.map(c => rectOf(c, area, boxOf(c.id)))
  const lefts = rects.filter(r => r.right <= middle).map(r => r.right)
  const rights = rects.filter(r => r.left >= middle).map(r => r.left)
  return {
    left: lefts.length ? Math.round(Math.max(...lefts) + GRID_PX) : 0,
    right: rights.length ? Math.round(area.width - Math.min(...rights) + GRID_PX) : 0,
  }
}

/**
 * The edges the layout keeps clear of the game (the video inset, `session.setInset`): upright the
 * band at the bottom, the game against it so no empty band separates the two; on the side the two
 * columns, the game centred between them.
 *
 * A two-screen console (`dualScreen`) keeps its screens apart and large instead: upright the
 * window's safe top, the band (`DUAL_BAND_FROM`) and the strip between the screens, the screens
 * against both ends (`apart`); on its side only the camera's edge and `SIDE_EDGE_PX` on each
 * side, the screens at the top with `SIDE_GAP_PX` between them and the controls over the rest.
 */
export function reservedInset(
  layout: TouchLayout,
  area: Area,
  boxOf: (id: TouchControlId) => Box,
  dualScreen = false,
): InsetPx {
  const safe = safeOf(area)
  if (dualScreen && orientationOf(area) === 'portrait') {
    return {
      left: safe.left,
      top: safe.top,
      right: safe.right,
      bottom: reservedBottom(layout, area, boxOf, DUAL_BAND_FROM),
      align: 'apart',
      between: STRIP_PX,
    }
  }
  if (dualScreen) {
    return {
      left: Math.max(safe.left, SIDE_EDGE_PX),
      top: safe.top,
      right: Math.max(safe.right, SIDE_EDGE_PX),
      bottom: 0,
      align: 'top',
      between: SIDE_GAP_PX,
    }
  }
  if (orientationOf(area) === 'portrait') {
    const bottom = reservedBottom(layout, area, boxOf)
    return bottom > 0 ? { ...NO_INSET, bottom, align: 'bottom' } : NO_INSET
  }
  const { left, right } = reservedSides(layout, area, boxOf)
  return left > 0 || right > 0 ? { ...NO_INSET, left, right } : NO_INSET
}

/** The placement of the screens sent to the game: the layout's own while its controls are in use,
 * none (the game's own layout) while they are hidden. */
export const playPlacement = (layout: TouchLayout, controlsInUse: boolean): CustomScreen[] =>
  controlsInUse ? layout.screens : []

/** The edges the controls keep clear of the game: none while hidden, and none while a placement
 * is in use (Rust composes it over the whole window). */
export const playInset = (layout: TouchLayout, shown: boolean, reserved: () => InsetPx): InsetPx =>
  shown && layout.screens.length === 0 ? reserved() : NO_INSET
