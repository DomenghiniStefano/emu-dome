// ScopeBar's types and its behaviour as pure functions.
import type { SelectOption } from '@/design-system/components/select'

/** One level of the superseded ScopeBarLevels. */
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

// Ridisegno 2 · 03: the package's ScopeBar («Valgono per · Tutti i giochi · <Console ⌄> · Un
// gioco ⌄», DS.md «ScopeBar»), its voices in this order (`data-scope`).
export const ScopeKind = {
  All: 'all',
  Console: 'console',
  Game: 'game',
} as const
export type ScopeKind = (typeof ScopeKind)[keyof typeof ScopeKind]

/** The voices of a bar: the three out of a game. */
export const SCOPE_KINDS: readonly ScopeKind[] = [ScopeKind.All, ScopeKind.Console, ScopeKind.Game]

/** Which picker a press opens. */
export const ScopePick = {
  None: 'none',
  Console: 'console',
  Game: 'game',
} as const
export type ScopePick = (typeof ScopePick)[keyof typeof ScopePick]

export interface ScopeState {
  level: ScopeKind
  /** A game has been chosen (its name is shown on «Un gioco»). */
  hasGame: boolean
}

/** Whether a voice carries the ⌄ (`ed-scope__opt--pick`): the console while the game is not the
 * level (with a game chosen the console is the game's), the game always. */
export function picks(kind: ScopeKind, s: ScopeState): boolean {
  if (kind === ScopeKind.Console) return s.level !== ScopeKind.Game
  return kind === ScopeKind.Game
}

/** What a press (a tap, a click, A, Enter, Space) on a voice does (DS.md «Comportamento»): a voice
 * not chosen is chosen; the console not chosen is chosen without opening; the console chosen opens
 * its picker; «Un gioco» with no game is chosen and opens the game's picker at once; the game
 * chosen opens it again. */
export function pressScope(kind: ScopeKind, s: ScopeState): { level: ScopeKind; open: ScopePick } {
  const chosen = s.level === kind
  if (kind === ScopeKind.Console && chosen && picks(kind, s))
    return { level: kind, open: ScopePick.Console }
  if (kind === ScopeKind.Game && (chosen || !s.hasGame))
    return { level: kind, open: ScopePick.Game }
  return { level: kind, open: ScopePick.None }
}

/** The voice an arrow or L2 / R2 lands on, never round; null at an end. «Un gioco» with no game is
 * never chosen this way (it would choose a level with no game), so the step stops before it. */
export function stepScope(
  kinds: readonly ScopeKind[],
  s: ScopeState,
  dir: -1 | 1,
): ScopeKind | null {
  const next = kinds[kinds.indexOf(s.level) + dir]
  if (next === undefined) return null
  if (next === ScopeKind.Game && !s.hasGame) return null
  return next
}

/** A name with its last word apart, so the ⌄ stays with it when the name wraps
 * (`ed-scope__last`). */
export function lastWord(name: string): [head: string, last: string] {
  const at = name.lastIndexOf(' ')
  return at < 0 ? ['', name] : [name.slice(0, at + 1), name.slice(at + 1)]
}
