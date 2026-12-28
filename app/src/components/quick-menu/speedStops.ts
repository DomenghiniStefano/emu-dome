import type { Speed } from '@/emu'
import { speedLabel } from '@/i18n/labels'

/** The SpeedSlider's eight stops (DS.md «SpeedSlider»): 0,25× · 0,5× · 0,75× | 1× | 2× · 3× · 4× ·
 * Massima, as the slider's string values. */
export const SLOW_STOPS = ['0.25', '0.5', '0.75'] as const
export const FAST_STOPS = ['2', '3', '4', 'max'] as const

/** A stop's value as the speed the game takes. */
export function stopSpeed(value: string): Speed {
  return value === 'max' ? { kind: 'max' } : { kind: 'factor', value: Number(value) }
}

/** The stop a speed sits on: its own, else the nearest one (a speed set elsewhere, 1,5×). */
export function speedStop(s: Speed): string {
  if (s.kind === 'max') return 'max'
  const all = [...SLOW_STOPS, '1', '2', '3', '4']
  return all.reduce((best, v) =>
    Math.abs(Number(v) - s.value) < Math.abs(Number(best) - s.value) ? v : best,
  )
}

/** A stop's words: «2×», «Massima» (its scale's «Max»). */
export function stopOf(
  value: string,
  maxName: string,
): { value: string; label: string; short?: string } {
  const speed = stopSpeed(value)
  return speed.kind === 'max'
    ? { value, label: maxName, short: speedLabel(speed) }
    : { value, label: speedLabel(speed) }
}
