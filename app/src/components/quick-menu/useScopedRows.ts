// The setting rows the quick menu sets at once, not «in prova», at one scope: read from the
// settings pages the keys are on, set there, read again when one changes (useMenuSettings and
// ScreensGamePage).
import { ref } from 'vue'
import { emu, type SettingKey, type SettingRow, type SettingsScope, type SettingValue } from '@/emu'
import { useSettingsChanged } from '@/composables/useSettingsChanged'
import type { ErrorSink } from '@/i18n/labels'
import { latest } from '@/lib/latest'
import { loadSchema } from '@/lib/settingsModel'

/**
 * `keys` read at `scope()` (null: no scope, no rows, nothing set). Reads again on any change of
 * one of them; an older answer arriving later is dropped (engineering rule 7).
 */
export function useScopedRows(
  onError: ErrorSink,
  keys: readonly SettingKey[],
  scope: () => SettingsScope | null | Promise<SettingsScope | null>,
) {
  /** The rows of `keys`, by key. */
  const rows = ref<Record<string, SettingRow>>({})
  const reads = latest()

  async function load() {
    const fresh = reads.next()
    try {
      // A fixed scope answers at once: no turn is lost before the page is asked.
      const found = scope()
      const at = found instanceof Promise ? await found : found
      if (!fresh()) return
      if (!at) {
        rows.value = {}
        return
      }
      // The pages they are on, as the schema says: not the key's prefix («Schermi e immagine»
      // holds `fx.*` and `video.scale`, Ridisegno 2 · 11).
      const schema = await loadSchema()
      if (!fresh()) return
      const pages = [
        ...new Set(keys.flatMap(k => schema.entries.find(e => e.key === k)?.page ?? [])),
      ]
      const read = await Promise.all(pages.map(p => emu.settings.page(p, at)))
      if (!fresh()) return
      rows.value = Object.fromEntries(
        read
          .flat()
          .filter(r => keys.includes(r.key))
          .map(r => [r.key, r]),
      )
    } catch (e) {
      if (fresh()) onError(e)
    }
  }

  async function set(key: SettingKey, v: SettingValue) {
    try {
      const found = scope()
      const at = found instanceof Promise ? await found : found
      if (at) await emu.settings.set(key, at, v)
    } catch (e) {
      onError(e)
    }
  }

  useSettingsChanged(keys, () => void load())

  return { rows, load, set }
}
