// Mock data for the in-game, shell and controls sections of the Kit page: the shapes the bridge
// sends (generated types), with fixed dates so the page reads the same every time. Pictures are
// inline SVG, so no request leaves the page.
import { AUTO_SLOT, type SlotInfo, type Speed } from '@/emu'
import { speedChoices } from '@/components/quick-menu/speedChoices'

/** 21 November 2026, 18:30 UTC: every date on these sections counts from it. */
export const FIXED = Date.UTC(2026, 10, 21, 18, 30)
const HOUR = 3_600_000

/** A tiny game frame: a sky and a ground, crisp pixels. */
export const thumb = (sky: string, ground: string) =>
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="16" shape-rendering="crispEdges"><rect width="24" height="16" fill="${sky}"/><rect y="11" width="24" height="5" fill="${ground}"/><rect x="10" y="6" width="4" height="5" fill="gold"/></svg>`,
  )

export const SLOTS: SlotInfo[] = [
  { slot: AUTO_SLOT, savedAt: FIXED - HOUR / 6, thumbUrl: thumb('steelblue', 'seagreen') },
  { slot: 1, savedAt: FIXED - 26 * HOUR, thumbUrl: thumb('midnightblue', 'slategray') },
  { slot: 2, savedAt: FIXED - 3 * HOUR, thumbUrl: thumb('teal', 'darkolivegreen') },
  { slot: 3, savedAt: null, thumbUrl: null },
  { slot: 4, savedAt: null, thumbUrl: null },
]

export const FF_4: Speed = { kind: 'factor', value: 4 }
export const SLOW_HALF: Speed = { kind: 'factor', value: 0.5 }
export const NORMAL: Speed = { kind: 'factor', value: 1 }
export const MAX: Speed = { kind: 'max' }
export const SPEED_CHOICES = speedChoices(FF_4, SLOW_HALF)

/** The 12 cells of «Prova i pulsanti», by position, as a generic controller names them. */
export const TESTER_CELLS = ['L1', 'L2', 'R2', 'R1', '↑', '←', '→', '↓', 'A', 'B', 'X', 'Y'].map(
  label => ({ id: label, label }),
)
