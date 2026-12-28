// C02's «Valgono per» (the package's ScopeBar): the settings scope a remap table is read and
// written at for each of its voices, «Tutti i giochi», a console, «Un gioco».
import type { ConsoleId, LibraryGame, SettingsScope } from '@/emu'
import { ScopeKind } from '@/design-system/components/scope-bar'

/** The settings scope a voice reads and writes; «Tutti i giochi» when its context is missing. */
export function levelScope(
  level: ScopeKind,
  console_: ConsoleId | null,
  gameScope: SettingsScope | null,
): SettingsScope {
  if (level === ScopeKind.Game && gameScope) return gameScope
  if (level === ScopeKind.Console && console_) return { level: 'console', console: console_ }
  return { level: 'global' }
}

/** As the Settings section does: the console of the last game played (TODO design, #41). */
export function lastPlayedConsole(games: LibraryGame[]): ConsoleId | null {
  const last = [...games]
    .filter(g => g.lastPlayed !== null)
    .sort((a, b) => (b.lastPlayed ?? 0) - (a.lastPlayed ?? 0))[0]
  return last?.console ?? null
}
