// The touchpad (Trello #244), pure: a free part of the screen that moves the game like a stick.
// The finger lands anywhere in it and that point becomes the centre; dragging away from the
// centre leans the stick that way, farther is stronger, up to `TOUCHPAD_RADIUS_PX`. The consoles
// with digital input only (GB, GBC, GBA, NDS) read it as an 8-direction d-pad, the 3DS as the
// analog Circle Pad. Lifting the finger lets everything go.
// Where the pad is comes from the game's own placements (`emu.screens.placements`, composed by
// Rust): upright, the room a GB / GBC / GBA layout leaves above (and below) the game; on a DS the
// bottom screen, when the game asks for it. The geometry decides nothing about the game itself.
import type { Button, ConsoleId, ScreenId, ScreenPlacement } from '@/emu'
import type { Rect } from './touchLayout'

/** How far the finger travels from where it landed for a full lean, CSS pixels: half of the
 * Circle Pad's box (spacing.css `pad-stick`, 104), the ring drawn under the finger. */
export const TOUCHPAD_RADIUS_PX = 52
/** Under this distance from where it landed the finger leans nothing (a resting thumb). */
export const TOUCHPAD_DEADZONE_PX = 10
/** A free part of the screen shorter than this is no pad (a sliver of room above or below the
 * game): a thumb needs about the Circle Pad's box. */
export const TOUCHPAD_MIN_PX = 56
/** Past a sector's edge by this many degrees before the d-pad turns to the next one, so a finger
 * on the line between two directions does not flicker. */
export const SECTOR_HOLD_DEG = 8

export interface Point {
  x: number
  y: number
}

/** The lean, each -1..1 (y downwards), inside the unit circle, 3 decimals. */
export type Lean = readonly [x: number, y: number]
export const NO_LEAN: Lean = [0, 0]

const round3 = (v: number) => Math.round(v * 1000) / 1000 || 0

/**
 * The stick's value for a finger now at `now` that landed at `land`: nothing in the dead zone,
 * then growing evenly from the dead zone's edge to a full lean at `TOUCHPAD_RADIUS_PX`, in the
 * direction of the finger. Held to the unit circle.
 */
export function relativeStick(land: Point, now: Point): Lean {
  const dx = now.x - land.x
  const dy = now.y - land.y
  const r = Math.hypot(dx, dy)
  if (!Number.isFinite(r) || r <= TOUCHPAD_DEADZONE_PX) return NO_LEAN
  const strength = Math.min(
    1,
    (r - TOUCHPAD_DEADZONE_PX) / (TOUCHPAD_RADIUS_PX - TOUCHPAD_DEADZONE_PX),
  )
  return [round3((dx / r) * strength), round3((dy / r) * strength)]
}

/** The eight directions, clockwise from the right on a screen (y downwards). */
const SECTORS: readonly (readonly Button[])[] = [
  ['right'],
  ['right', 'down'],
  ['down'],
  ['left', 'down'],
  ['left'],
  ['left', 'up'],
  ['up'],
  ['right', 'up'],
]
const SECTOR = (Math.PI * 2) / SECTORS.length

/** The sector (0..7, 0 the right, clockwise) of a lean, or null at rest. `prev` is the sector it
 * was in: it is kept until the finger is `SECTOR_HOLD_DEG` past the edge. */
export function sectorOf(lean: Lean, prev: number | null = null): number | null {
  const [x, y] = lean
  if (x === 0 && y === 0) return null
  const angle = Math.atan2(y, x)
  if (prev !== null) {
    const centre = prev * SECTOR
    const off = Math.abs(Math.atan2(Math.sin(angle - centre), Math.cos(angle - centre)))
    if (off <= SECTOR / 2 + (SECTOR_HOLD_DEG * Math.PI) / 180) return prev
  }
  return ((Math.round(angle / SECTOR) % SECTORS.length) + SECTORS.length) % SECTORS.length
}

/** The d-pad buttons of a sector (none at rest). */
export const sectorButtons = (sector: number | null): Button[] =>
  sector === null ? [] : [...(SECTORS[sector] ?? [])]

/** What one finger on the pad gives the game: the d-pad's buttons or the stick, never both. */
export interface PadOutput {
  dirs: Button[]
  stick: Lean
}
export const PAD_AT_REST: PadOutput = { dirs: [], stick: NO_LEAN }

/** How the console reads the pad: the 3DS has an analog stick, the others a d-pad. */
export type PadMode = 'dpad' | 'stick'
export const padMode = (console: ConsoleId): PadMode => (console === '3ds' ? 'stick' : 'dpad')

/** The finger on the pad, from landing to lift. One finger at a time: a second is not the pad's. */
export interface PadGesture {
  /** The pad's finger, or null. */
  readonly pointer: number | null
  /** Where it landed, the ring's centre; null with no finger. */
  readonly landing: Point | null
  /** The lean now (also in d-pad mode: the knob drawn under the finger). */
  readonly lean: Lean
  /** A finger landed at `at`. False if the pad already has one. */
  begin(pointer: number, at: Point): boolean
  /** The finger moved: what the game gets now, null if it is not the pad's finger. */
  move(pointer: number, at: Point): PadOutput | null
  /** The finger lifted or was cancelled: everything let go (null if it is not the pad's finger). */
  end(pointer: number): PadOutput | null
}

export function createPadGesture(mode: PadMode): PadGesture {
  let pointer: number | null = null
  let landing: Point | null = null
  let lean: Lean = NO_LEAN
  let sector: number | null = null

  const output = (): PadOutput => {
    if (mode === 'stick') return { dirs: [], stick: lean }
    sector = sectorOf(lean, sector)
    return { dirs: sectorButtons(sector), stick: NO_LEAN }
  }

  return {
    get pointer() {
      return pointer
    },
    get landing() {
      return landing
    },
    get lean() {
      return lean
    },
    begin(id, at) {
      if (pointer !== null) return false
      pointer = id
      landing = at
      lean = NO_LEAN
      sector = null
      return true
    },
    move(id, at) {
      if (id !== pointer || !landing) return null
      lean = relativeStick(landing, at)
      return output()
    },
    end(id) {
      if (id !== pointer) return null
      pointer = null
      landing = null
      lean = NO_LEAN
      sector = null
      return PAD_AT_REST
    },
  }
}

// ---- Where the pad is ----

/** The size of the window the placements are in, and what the layout keeps for itself. */
export interface PadArea {
  width: number
  height: number
  /** The window's safe top (the camera's notch), CSS px. */
  safeTop: number
  /** The band at the bottom the touch controls keep (`reservedBottom`), CSS px. */
  bottom: number
}

/** The rectangle of the screen `id` in CSS pixels, from the placements Rust composed in `scale`
 * units per CSS pixel (the renderer's unit); null when it has none. */
export function screenRect(
  placements: readonly ScreenPlacement[],
  id: ScreenId,
  scale: number,
): Rect | null {
  const p = placements.find(x => x.id === id)
  if (!p || !(scale > 0)) return null
  const { x, y, w, h } = p.dst
  return { left: x / scale, top: y / scale, right: (x + w) / scale, bottom: (y + h) / scale }
}

/**
 * The room a one-screen game leaves in a portrait window, full width: above it from the safe top,
 * below it down to the controls' band. A part under `TOUCHPAD_MIN_PX` tall is left out.
 */
export function freeAreas(area: PadArea, game: Rect): Rect[] {
  const above: Rect = { left: 0, top: area.safeTop, right: area.width, bottom: game.top }
  const below: Rect = {
    left: 0,
    top: game.bottom,
    right: area.width,
    bottom: area.height - area.bottom,
  }
  return [above, below].filter(r => r.bottom - r.top >= TOUCHPAD_MIN_PX)
}

/** What the open game turns on for the pad. */
export interface PadChoices {
  /** `touch.tfree`: the free room of a GB / GBC / GBA game upright. */
  free: boolean
  /** `touch.tbpad`: a DS game's bottom screen. */
  bottomScreen: boolean
}

/**
 * The parts of the screen that are the pad now, CSS pixels (none: no pad). Two-screen consoles
 * offer the bottom screen only, as the game's choice; the others the free room upright only,
 * with a layout of their own or the default (the controls themselves take a touch first, being
 * above the pad).
 */
export function padRegions(
  dualScreen: boolean,
  placements: readonly ScreenPlacement[],
  scale: number,
  area: PadArea,
  choices: PadChoices,
): Rect[] {
  if (dualScreen) {
    const bottom = choices.bottomScreen ? screenRect(placements, 'bottom', scale) : null
    return bottom ? [bottom] : []
  }
  if (!choices.free || area.height <= area.width) return []
  const game = screenRect(placements, 'main', scale)
  return game ? freeAreas(area, game) : []
}

export const rectContains = (r: Rect, p: Point) =>
  p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom
