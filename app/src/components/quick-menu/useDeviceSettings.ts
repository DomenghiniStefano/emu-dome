// The settings the quick menu sets for this device at once, not «in prova» (Trello #114,
// `touch.tvib`): they live on the device at «Tutti i giochi» only (no game or console level), so
// there is nothing to try for a game. Read at the Global level, set there, read again on change.
import type { SettingEntry, SettingKey, SettingsSchema } from '@/emu'
import type { ErrorSink } from '@/i18n/labels'
import { isShown, platformIncludes } from '@/lib/settingsModel'
import { useScopedRows } from './useScopedRows'
import { DEVICE_ROWS, type QuickMenuView } from './view'

const GLOBAL = { level: 'global' } as const
const DEVICE_KEYS: SettingKey[] = Object.values(DEVICE_ROWS).flat()

/** The entries `view` sets for the device: those the schema shows on this device. */
export function deviceEntries(view: QuickMenuView, schema: SettingsSchema | null): SettingEntry[] {
  if (!schema) return []
  return (DEVICE_ROWS[view] ?? [])
    .map(key => schema.entries.find(e => e.key === key))
    .filter(
      (e): e is SettingEntry =>
        !!e && isShown(e, schema) && platformIncludes(e.platform, schema.device),
    )
}

export function useDeviceSettings(onError: ErrorSink) {
  return useScopedRows(onError, DEVICE_KEYS, () => GLOBAL)
}
