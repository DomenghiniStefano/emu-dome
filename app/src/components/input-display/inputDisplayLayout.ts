// The input display's drawing, pure (#242): where each of a console's buttons sits in one
// drawing, in its own units (a viewBox), and which of them are lit. Which buttons a console has is
// Rust's (`console-buttons.json`, generated); this file only places them. InputDisplay.vue draws
// what is here, scaled to its box.
import type { Button, ConsoleId, StickPosition } from '@/emu'
import consoleButtons from '@/generated/console-buttons.json'
import type { MessageKey } from '@/i18n/typed'

const BUTTONS = consoleButtons as Readonly<Record<ConsoleId, readonly Button[]>>

/** A round face button (A B X Y), centred at (`x`, `y`). */
export interface FacePart {
  kind: 'face'
  button: Button
  x: number
  y: number
  label: MessageKey
}
/** A shoulder button (L R ZL ZR), centred at (`x`, `y`); `side` its outer side. */
export interface ShoulderPart {
  kind: 'shoulder'
  button: Button
  side: 'left' | 'right'
  x: number
  y: number
  label: MessageKey
}
/** Select or Start. */
export interface PillPart {
  kind: 'pill'
  button: Button
  x: number
  y: number
  label: MessageKey
}
/** The d-pad cross, centred at (`x`, `y`), `size` across. */
export interface DpadPart {
  kind: 'dpad'
  x: number
  y: number
  size: number
}
/** An analog stick (the 3DS's Circle Pad and C-stick) as a knob in a ring. */
export interface StickPart {
  kind: 'stick'
  stick: 'left' | 'right'
  x: number
  y: number
}

export type Part = FacePart | ShoulderPart | PillPart | DpadPart | StickPart

export interface DisplayLayout {
  /** The drawing's units: its viewBox is `0 0 width height`. */
  width: number
  height: number
  parts: Part[]
}

/** Sizes in the drawing's units, shared by every console so a button is as large everywhere. */
export const FACE_RADIUS = 15
export const SHOULDER_SCALE = 0.78
export const PILL = { width: 42, height: 14 } as const
export const STICK_RADIUS = 24
export const KNOB_RADIUS = 9
const DPAD_SIZE = 84

const MARGIN = 14
const DIRECTIONS: readonly Button[] = ['up', 'down', 'left', 'right']

/** The buttons whose letters the touch controls already have (`touch.a`…): the labels are theirs. */
type Lettered = 'a' | 'b' | 'x' | 'y' | 'start' | 'select'

const face = (button: Lettered, x: number, y: number): FacePart => ({
  kind: 'face',
  button,
  x,
  y,
  label: `touch.${button}`,
})
const pill = (button: Lettered, x: number, y: number): PillPart => ({
  kind: 'pill',
  button,
  x,
  y,
  label: `touch.${button}`,
})
const shoulders = (
  left: Button,
  right: Button,
  width: number,
  y: number,
  labels: readonly [MessageKey, MessageKey],
): ShoulderPart[] => {
  const half = (84 * SHOULDER_SCALE) / 2
  return [
    { kind: 'shoulder', button: left, side: 'left', x: MARGIN + half, y, label: labels[0] },
    {
      kind: 'shoulder',
      button: right,
      side: 'right',
      x: width - MARGIN - half,
      y,
      label: labels[1],
    },
  ]
}
/** X over Y beside A over B: the DS and 3DS diamond around (`x`, `y`). */
const diamond = (x: number, y: number): FacePart[] => {
  const d = FACE_RADIUS + 10
  return [face('x', x, y - d), face('y', x - d, y), face('a', x + d, y), face('b', x, y + d)]
}

const GB: DisplayLayout = {
  width: 292,
  height: 112,
  parts: [
    { kind: 'dpad', x: 56, y: 56, size: DPAD_SIZE },
    face('b', 218, 66),
    face('a', 262, 50),
    pill('select', 131, 92),
    pill('start', 177, 92),
  ],
}

const GBA: DisplayLayout = {
  width: 340,
  height: 140,
  parts: [
    ...shoulders('l', 'r', 340, 17, ['touch.l', 'touch.r']),
    { kind: 'dpad', x: 56, y: 84, size: DPAD_SIZE },
    face('b', 248, 88),
    face('a', 292, 72),
    pill('select', 148, 116),
    pill('start', 194, 116),
  ],
}

const NDS: DisplayLayout = {
  width: 350,
  height: 148,
  parts: [
    ...shoulders('l', 'r', 350, 17, ['touch.l', 'touch.r']),
    { kind: 'dpad', x: 56, y: 86, size: DPAD_SIZE },
    ...diamond(298, 88),
    pill('select', 153, 118),
    pill('start', 199, 118),
  ],
}

const N3DS: DisplayLayout = {
  width: 350,
  height: 200,
  parts: [
    ...shoulders('l2', 'r2', 350, 13, ['inputDisplay.zl', 'inputDisplay.zr']),
    ...shoulders('l', 'r', 350, 38, ['touch.l', 'touch.r']),
    { kind: 'stick', stick: 'left', x: 53, y: 88 },
    { kind: 'dpad', x: 56, y: 150, size: 72 },
    ...diamond(298, 90),
    { kind: 'stick', stick: 'right', x: 298, y: 158 },
    pill('select', 153, 176),
    pill('start', 199, 176),
  ],
}

const LAYOUTS: Readonly<Record<ConsoleId, DisplayLayout>> = {
  gb: GB,
  gbc: GB,
  gba: GBA,
  nds: NDS,
  '3ds': N3DS,
}

/** The drawing of a console's buttons. */
export const layoutFor = (console: ConsoleId): DisplayLayout => LAYOUTS[console]

/** The buttons a layout draws: its own, and the four directions of its d-pad. */
export function drawnButtons(layout: DisplayLayout): Button[] {
  return layout.parts.flatMap(p => {
    switch (p.kind) {
      case 'face':
      case 'shoulder':
      case 'pill':
        return [p.button]
      case 'dpad':
        return [...DIRECTIONS]
      case 'stick':
        return []
    }
  })
}

/** The buttons the console's games use (Rust's list), to hold the layouts against. */
export const consoleButtonsOf = (console: ConsoleId): readonly Button[] => BUTTONS[console]

/** The sticks a console's layout draws. */
export const hasSticks = (layout: DisplayLayout): boolean =>
  layout.parts.some(p => p.kind === 'stick')

/** A stick moved at least this far (per cent of its travel) lights its knob. */
const STICK_MOVED = 8

/** Whether a stick is off its centre far enough to show. */
export const stickMoved = (s: StickPosition): boolean => Math.hypot(s.x, s.y) >= STICK_MOVED

/**
 * The knob's offset from its ring's centre, in the drawing's units: the stick's position (a
 * square gate, `-100..100` each way, y downwards) turned into a point inside the ring, a diagonal
 * held at the ring's edge instead of past it.
 */
export function knobOffset(s: StickPosition): readonly [x: number, y: number] {
  const travel = STICK_RADIUS - KNOB_RADIUS
  const [fx, fy] = [s.x / 100, s.y / 100]
  const length = Math.hypot(fx, fy)
  const scale = length > 1 ? 1 / length : 1
  return [fx * scale * travel, fy * scale * travel]
}
