// The keys the Controls screens draw as Kbds (TesterCard, BindingRow, the shortcut rows), in the
// Kit's shapes: a face button a circle, the d-pad a square with its arrow, the rest a pill; a
// keyboard key the plain key. Used by S04 (first run) and C01–C04.
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from '@lucide/vue'
import type { Component } from 'vue'
import type { PadFamily, Pos } from '@/emu'
import { KbdShape } from '@/design-system/components/kbd'
import type { TesterKey } from '@/design-system/components/tester-card'
import { FACES, isFace, keyName, posName } from '@/lib/controls'

const DPAD: Partial<Record<Pos, Component>> = {
  left: ChevronLeft,
  up: ChevronUp,
  down: ChevronDown,
  right: ChevronRight,
}

/** A position of a controller of `family` as a Kbd: its printed name, its shape, the d-pad's glyph
 * (its name then read by a screen reader only). */
export function posKey(family: PadFamily, pos: Pos): TesterKey {
  const icon = DPAD[pos]
  const shape = icon ? KbdShape.Dpad : isFace(pos) ? KbdShape.Face : KbdShape.Shoulder
  return { id: pos, label: posName(family, pos, false), shape, icon }
}

/** A keyboard key (its `KeyboardEvent.code`) as a Kbd. */
export const codeKey = (code: string): TesterKey => ({
  id: code,
  label: keyName(code),
  shape: KbdShape.Key,
})

/** A source of a remap row on `family` (a position, or a key code on the keyboard) as a Kbd. */
export const sourceKey = (family: PadFamily, source: string): TesterKey =>
  family === 'keyboard' ? codeKey(source) : posKey(family, source as Pos)

const TESTER_ORDER: readonly Pos[] = [
  'l1',
  'l2',
  'r2',
  'r1',
  'left',
  'up',
  'down',
  'right',
  ...FACES,
  'back',
  'start',
  'l3',
  'r3',
]

/** The TesterCard's grid on a controller, in the Kit's order (L L2 R2 R, the d-pad, A B X Y,
 * Select Start L3 R3), named as the connected controller prints it. */
export const testerKeys = (family: PadFamily): TesterKey[] =>
  TESTER_ORDER.map(p => posKey(family, p))

/** The TesterCard's grid on the keyboard: the keys the remap table uses, once each. */
export const keyboardTesterKeys = (sources: (string | null)[]): TesterKey[] =>
  [...new Set(sources.filter((s): s is string => !!s))].map(codeKey)
