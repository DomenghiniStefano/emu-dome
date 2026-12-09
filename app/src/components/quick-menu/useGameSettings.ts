// The settings the quick menu sets for the open game at once, not «in prova» (#244,
// `touch.tbpad`): they exist at the Game level only («Schermo sotto come touchpad» is about one
// game's bottom screen), so there is nothing to try and nothing to commit. Read at the game's
// scope (`emu.settings.gameScope`), set there, read again on change.
import { emu, type ConsoleId, type SettingEntry, type SettingKey, type SettingsSchema } from '@/emu'
import type { ErrorSink } from '@/i18n/labels'
import { isShown, platformIncludes } from '@/lib/settingsModel'
import { useScopedRows } from './useScopedRows'
import { GAME_ROWS, type QuickMenuView } from './view'

const GAME_KEYS: SettingKey[] = Object.values(GAME_ROWS).flat()

/** The entries `view` sets for the game: those the schema shows on this device and that are
 * about the games of `console`. */
export function gameEntries(
  view: QuickMenuView,
  schema: SettingsSchema | null,
  console: ConsoleId,
): SettingEntry[] {
  if (!schema) return []
  return (GAME_ROWS[view] ?? [])
    .map(key => schema.entries.find(e => e.key === key))
    .filter(
      (e): e is SettingEntry =>
        !!e &&
        isShown(e, schema) &&
        platformIncludes(e.platform, schema.device) &&
        e.consoles.includes(console),
    )
}

export function useGameSettings(onError: ErrorSink) {
  return useScopedRows(onError, GAME_KEYS, () => emu.settings.gameScope())
}
