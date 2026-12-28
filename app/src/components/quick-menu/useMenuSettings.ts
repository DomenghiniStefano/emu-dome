import { ref } from 'vue'
import type { SettingKey, SettingsSchema, SettingValue } from '@/emu'
import type { ErrorSink } from '@/i18n/labels'
import { loadSchema } from '@/lib/settingsModel'
import { useScopedRows } from './useScopedRows'

/** What the quick menu reads of the settings, as the open game gets them (the Session level holds
 * every weaker one): the number of slots, the rewind, the undo of a load, the automatic save's
 * period. */
const MENU_KEYS: readonly SettingKey[] = ['saves.slots', 'speed.rew', 'saves.undo', 'saves.autoq']
const SESSION = { level: 'session' } as const

/** The schema (for «Schermi e immagine») and the menu's settings, read again when they change. */
export function useMenuSettings(onError: ErrorSink) {
  const schema = ref<SettingsSchema | null>(null)
  const { rows, load } = useScopedRows(onError, MENU_KEYS, () => SESSION)
  const value = (key: SettingKey): SettingValue | null =>
    rows.value[key]?.value ?? schema.value?.entries.find(e => e.key === key)?.default ?? null
  async function start() {
    try {
      schema.value = await loadSchema()
    } catch (e) {
      onError(e)
    }
    await load()
  }
  return { schema, value, start }
}
