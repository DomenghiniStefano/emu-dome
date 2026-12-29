// The glyphs of the connected controller for the TV layout's hints (Trello #30: the button bar,
// the hero's actions). The routing works on positions (Rust `hotkeys.rs`: A = the right face
// button, B = the bottom one, X = the top one, Y = the left one, as on a Nintendo pad), so each
// action is a position, and each position is drawn as the controller of that family prints it:
// a letter or a name (Xbox «A», Nintendo «X», «LB»), PlayStation's four shapes as icons. A
// generic controller and none at all get the positions' Nintendo letters, the app's own names.
// Pure: the component turns a message key into text and a shape into its Lucide icon
// (`PAD_SHAPE_ICONS`).
import type { Component } from 'vue'
import { ChevronDown, ChevronLeft, ChevronRight, Circle, Square, Triangle, X } from '@lucide/vue'
import type { PadFamily, Pos } from '@/emu'
import type { MessageKey } from '@/i18n/typed'

/** What the TV layout names a button for (`left` / `right`: the d-pad's, a TV setting's ◀ ▶;
 * `down`: the quick menu's way to «Chiudi il gioco»). */
export type PadAction =
  | 'confirm'
  | 'back'
  | 'more'
  | 'search'
  | 'start'
  | 'prev'
  | 'next'
  | 'prevLevel'
  | 'nextLevel'
  | 'left'
  | 'right'
  | 'down'

/** `pad.confirm`: the right face button confirms (Nintendo's way) or the bottom one (Xbox's). */
export type ConfirmSide = 'right' | 'bottom'

/** A `pad.confirm` value as a side: anything but `bottom` (the default too) is the right one. */
export const confirmSide = (value: unknown): ConfirmSide =>
  value === 'bottom' ? 'bottom' : 'right'

/** The position that carries out `action`. */
export function actionPos(action: PadAction, confirm: ConfirmSide): Pos {
  switch (action) {
    case 'confirm':
      return confirm === 'right' ? 'east' : 'south'
    case 'back':
      return confirm === 'right' ? 'south' : 'east'
    case 'more':
      return 'north'
    case 'search':
      return 'west'
    case 'start':
      return 'start'
    case 'prev':
      return 'l1'
    case 'next':
      return 'r1'
    case 'prevLevel':
      return 'l2'
    case 'nextLevel':
      return 'r2'
    case 'left':
      return 'left'
    case 'right':
      return 'right'
    case 'down':
      return 'down'
  }
}

/** PlayStation's face shapes, and the d-pad's arrows every family draws alike. */
export type PadShape = 'cross' | 'circle' | 'square' | 'triangle' | 'left' | 'right' | 'down'

/** Each shape's Lucide icon: the one map TvGlyph and the controls' TesterCard draw them from. */
export const PAD_SHAPE_ICONS: Record<PadShape, Component> = {
  cross: X,
  circle: Circle,
  square: Square,
  triangle: Triangle,
  left: ChevronLeft,
  right: ChevronRight,
  down: ChevronDown,
}

/** A glyph: a message key for a letter or a name, or a shape drawn as an icon. */
export type PadGlyph = { key: MessageKey } | { shape: PadShape }

const SHAPES: Partial<Record<Pos, PadShape>> = {
  south: 'cross',
  east: 'circle',
  west: 'square',
  north: 'triangle',
}

/** The Nintendo letters of the positions (`controls.button.*`): generic controllers and none. */
const NINTENDO: Partial<Record<Pos, 'a' | 'b' | 'x' | 'y' | 'l' | 'r'>> = {
  east: 'a',
  south: 'b',
  north: 'x',
  west: 'y',
  l1: 'l',
  r1: 'r',
}

const PRINTED = ['south', 'east', 'west', 'north', 'l1', 'r1', 'l2', 'r2', 'back', 'start'] as const
const isPrinted = (pos: Pos): pos is (typeof PRINTED)[number] =>
  (PRINTED as readonly Pos[]).includes(pos)

/** How the controller of `family` prints `pos`; null for no controller. */
export function padGlyph(family: PadFamily | null, pos: Pos): PadGlyph {
  if (pos === 'left' || pos === 'right' || pos === 'down') return { shape: pos }
  switch (family) {
    case 'playstation': {
      const shape = SHAPES[pos]
      if (shape) return { shape }
      // Its Start is printed with a word of its own, «Options».
      return {
        key: pos === 'start' ? 'controls.pos.playstation.start' : `controls.pos.common.${pos}`,
      }
    }
    case 'xbox':
    case 'switch':
      // The positions these controllers print a word for; the others have the common one.
      return {
        key: isPrinted(pos) ? `controls.pos.${family}.${pos}` : `controls.pos.common.${pos}`,
      }
    case 'generic':
    case 'keyboard':
    case null: {
      const letter = NINTENDO[pos]
      return { key: letter ? `controls.button.${letter}` : `controls.pos.common.${pos}` }
    }
  }
}

/** The words of `pos` as the controller of `family` prints it, as a message key (a shape has its
 * name: «Triangolo»): a hint that is text only («Annulla con X»). */
export function padWordsKey(family: PadFamily | null, pos: Pos): string {
  const glyph = padGlyph(family, pos)
  if ('key' in glyph) return glyph.key
  return pos === 'left' || pos === 'right' || pos === 'down'
    ? `controls.pos.common.${pos}`
    : `controls.pos.playstation.${pos}`
}
