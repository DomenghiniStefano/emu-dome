import type { ConsoleId, SettingKey, SettingLevel, SettingRow, SettingValue } from '@/emu'
import type { MessageKey } from '@/i18n/typed'

/** «Schermi e immagine» in game (Ridisegno 2 · 10): the settings it changes for the open game, at
 * its Game level, in the frames' order (a06-1xx). The Game Boy palette is kept for GB games (it was
 * on the page before; the package's frames are GBA and DS). */
export const SCREENS_GAME_KEYS: readonly SettingKey[] = [
  'fx.fxpick',
  'fx.fxint',
  'fx.fxbright',
  'video.scale',
  'video.filter',
  'video.surround',
  'consoles.gbpal',
]

/** One write that puts a setting back: `value` written at the game's level, or null to remove the
 * game's own value (it then follows the weaker levels again). */
export interface UndoStep {
  key: SettingKey
  value: SettingValue | null
}

/** How to put back what a change replaced: each key's value as it was at the game's level before
 * (its row then), or removed if the game had none of its own. */
export function undoSteps(
  before: Readonly<Record<string, SettingRow | undefined>>,
  keys: readonly SettingKey[],
): UndoStep[] {
  return keys.map(key => {
    const row = before[key]
    return { key, value: row && row.source === 'game' ? row.value : null }
  })
}

/** The words of a level on a row of the page (its «Modificato · Ripristina» names the value it goes
 * back to): «Questo gioco», its console's games, every game. */
export function levelWords(
  level: SettingLevel,
  console_: ConsoleId,
): { key: MessageKey; console?: ConsoleId } {
  if (level === 'game') return { key: 'qm.thisGame' }
  if (level === 'console') return { key: 'settingsUi.scope.console', console: console_ }
  return { key: 'settingsUi.scope.global' }
}
