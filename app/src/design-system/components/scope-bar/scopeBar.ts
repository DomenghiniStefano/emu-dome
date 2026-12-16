// ScopeBar's level type and its pure helper.
import type { SelectOption } from '@/design-system/components/select'

/** One level of a ScopeBar. */
export interface ScopeLevel {
  value: string
  /** «Tutti i giochi», «Questo gioco»; the console's level shows its Select instead. */
  name: string
  /** The phone's shorter name («Tutti», «Gioco»). */
  short?: string
  /** The line under the name («Il valore di partenza», the game's whole name). */
  hint?: string
  /** The console's level: the consoles its Select chooses from. */
  consoles?: readonly SelectOption[]
}

/** The level `dir` steps to from `current`, without going round: null at an end (L2 / R2). */
export function stepLevel(levels: readonly string[], current: string, dir: -1 | 1): string | null {
  const at = levels.indexOf(current)
  const to = at + dir
  return at < 0 || to < 0 || to >= levels.length ? null : (levels[to] ?? null)
}
