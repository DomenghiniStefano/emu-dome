// The keys the Controls screens draw as Kbds (TesterCard, BindingRow, the shortcut rows), in the
// Kit's shapes: a face button a circle, the d-pad a square with its arrow, the rest a pill; a
// keyboard key the plain key. Used by S04 (first run) and C01–C04.
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Copy, Menu } from '@lucide/vue'
import type { Component } from 'vue'
import type { PadFamily, Pos } from '@/emu'
import { KbdShape } from '@/design-system/components/kbd'
import type { TesterKey } from '@/design-system/components/tester-card'
import { t } from '@/i18n'
import { FACES, isFace, keyName, posName } from '@/lib/controls'
import { PAD_SHAPE_ICONS, padGlyph } from '@/lib/padGlyphs'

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

/** A controller shortcut as Kbds pressed together: the shortcut button, then the ones pressed with
 * it (L3 RB; Kit «Kbd»: no «+» between them). */
export const comboKeys = (family: PadFamily, modifier: Pos, ...pos: Pos[]): TesterKey[] => [
  posKey(family, modifier),
  ...pos.map(p => posKey(family, p)),
]

/** The previous / next slot pair: one row with the d-pad's two sides (L3 ← →), other buttons one
 * row each (alternatives). */
export function slotPairKeys(
  family: PadFamily,
  modifier: Pos,
  prev: Pos | null,
  next: Pos | null,
): TesterKey[][] {
  if (prev === 'left' && next === 'right') return [comboKeys(family, modifier, 'left', 'right')]
  return [prev, next].filter((p): p is Pos => p !== null).map(p => comboKeys(family, modifier, p))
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

/** The brand glyphs the TesterCard's cells draw where the printed name is wider than a cell
 * («Visualizza», «Triangolo», «Destra»), UX decision 68: PlayStation's four shapes (the TV hints'
 * own icons, `PAD_SHAPE_ICONS`) and Options' lines, Xbox's View and Menu, a generic controller's
 * faces the letters the TV hints give it. The name stays the key's `label`, the one read and
 * said on the status line. */
const GLYPHS: Partial<Record<PadFamily, Partial<Record<Pos, Component>>>> = {
  playstation: { start: Menu },
  xbox: { back: Copy, start: Menu },
}

function withGlyph(family: PadFamily, key: TesterKey, pos: Pos): TesterKey {
  const brand = GLYPHS[family]?.[pos]
  if (brand) return { ...key, icon: brand }
  if (!isFace(pos) || (family !== 'playstation' && family !== 'generic')) return key
  const glyph = padGlyph(family, pos)
  return 'shape' in glyph
    ? { ...key, icon: PAD_SHAPE_ICONS[glyph.shape] }
    : { ...key, short: t(glyph.key) }
}

/** The TesterCard's grid on a controller, in the Kit's order (L L2 R2 R, the d-pad, A B X Y,
 * Select Start L3 R3), named as the connected controller prints it; a name too wide for the
 * grid's cell drawn as its brand glyph. */
export const testerKeys = (family: PadFamily): TesterKey[] =>
  TESTER_ORDER.map(p => withGlyph(family, posKey(family, p), p))

/** The TesterCard's grid on the keyboard: the keys the remap table uses, once each. */
export const keyboardTesterKeys = (sources: (string | null)[]): TesterKey[] =>
  [...new Set(sources.filter((s): s is string => !!s))].map(codeKey)
