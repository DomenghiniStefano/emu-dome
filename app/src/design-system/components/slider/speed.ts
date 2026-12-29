// Ridisegno 2 · 03: SpeedSlider's stops and steps as pure functions (DS.md «SpeedSlider»): the
// stops below 1× share the left half, 1× in the middle, the stops above it share the right half
// (eight stops: 0 · 16.667 · 33.333 · 50 · 62.5 · 75 · 87.5 · 100 %, bundle.css `.ed-speed[data-v]`).

/** One stop, from the setting's options (the screen's words: «0,25×», «Massima»). */
export interface SpeedStop {
  value: string
  /** The head's and the screen reader's name («2×», «Massima»). */
  label: string
  /** The scale's name when shorter («Max»). */
  short?: string
}

/** Where a stop sits, in % of the track: `i` of `slow + 1 + fast` stops. */
export function stopAt(i: number, slow: number, fast: number): number {
  if (i <= slow) return slow ? (i / slow) * 50 : 50
  return 50 + ((i - slow) / fast) * 50
}

/** The stop nearest to `pct` (% of the track) among indexes `from`…`to`. */
export function nearestStop(
  pct: number,
  slow: number,
  fast: number,
  from: number,
  to: number,
): number {
  let best = from
  for (let i = from; i <= to; i++)
    if (Math.abs(stopAt(i, slow, fast) - pct) < Math.abs(stopAt(best, slow, fast) - pct)) best = i
  return best
}

/** The stop a key moves to, kept within `from`…`to`; null for a key that is not a step. */
export function keyStop(key: string, at: number, from: number, to: number): number | null {
  const next =
    key === 'ArrowLeft'
      ? at - 1
      : key === 'ArrowRight'
        ? at + 1
        : key === 'Home'
          ? from
          : key === 'End'
            ? to
            : null
  return next === null ? null : Math.min(to, Math.max(from, next))
}

/** How long after the last key the value is written (DS.md: «600 ms dopo l’ultima pressione»). */
export const SPEED_KEY_DELAY_MS = 600
