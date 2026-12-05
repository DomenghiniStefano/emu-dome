// The input display's box (#242), pure: what it may be made and where it sits the first time. It is
// moved and resized by the key table's box (key-table/useKeyTableBox.ts); here are the two things
// that are its own. Its drawing keeps its console's shape, so the box does too.
import type { ConsoleId } from '@/emu'
import type { KeyTablePlacement } from '@/generated/KeyTablePlacement'
import {
  BAR_HEIGHT,
  fitRect,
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

/** The limits of the box for a console: the shape of its drawing under the title bar. */
export function limitsFor(console: ConsoleId): BoxLimits {
  const { width, height } = layoutFor(console)
  const aspect = width / height
  return { minWidth: MIN_WIDTH, minHeight: BAR_HEIGHT + MIN_WIDTH / aspect, aspect }
}

/** The first time: open, in the window's bottom-right corner, out of the key table's way. */
export function firstPlacement(area: Area, limits: BoxLimits): KeyTablePlacement {
  const width = Math.min(FIRST_WIDTH, area.width - 2 * FIRST_GAP)
  const height = BAR_HEIGHT + width / (limits.aspect ?? 1)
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
