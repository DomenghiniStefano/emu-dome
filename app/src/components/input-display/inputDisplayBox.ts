// The input display's box (#242), pure: what it may be made and where it sits the first time. It is
// moved and resized by the key table's box (key-table/useKeyTableBox.ts); here are the two things
// that are its own. Its drawing keeps its console's shape, so the box does too.
import type { ConsoleId } from '@/emu'
import type { KeyTablePlacement } from '@/generated/KeyTablePlacement'
import {
  fitRect,
  heightAt,
  toPlacement,
  type Area,
  type BoxLimits,
} from '@/components/key-table/keyTableGeometry'
import { layoutFor } from './inputDisplayLayout'

/** The narrowest it can be made: a button stays as large as a fingertip's print. */
export const MIN_WIDTH = 200
/** The first width, at most, and its distance from the window's right and bottom edges. */
const FIRST_WIDTH = 300
const FIRST_GAP = 12

/** The card's padding (spacing.css `card-pad`, px) around the drawing: the box has no title bar. */
export const PAD = 10

/** The limits of the box for a console: the shape of its drawing, inside the padding. */
export function limitsFor(console: ConsoleId): BoxLimits {
  const { width, height } = layoutFor(console)
  const limits: BoxLimits = {
    minWidth: MIN_WIDTH,
    minHeight: 0,
    aspect: width / height,
    bar: 0,
    inset: PAD,
  }
  return { ...limits, minHeight: heightAt(MIN_WIDTH, limits) }
}

/** The first time: open, in the window's bottom-right corner, out of the key table's way. */
export function firstPlacement(area: Area, limits: BoxLimits): KeyTablePlacement {
  const width = Math.min(FIRST_WIDTH, area.width - 2 * FIRST_GAP)
  const height = heightAt(width, limits)
  const rect = fitRect(
    {
      left: area.width - width - FIRST_GAP,
      top: area.height - height - FIRST_GAP,
      width,
      height,
    },
    area,
    false,
    limits,
  )
  return toPlacement(rect, area, false)
}
