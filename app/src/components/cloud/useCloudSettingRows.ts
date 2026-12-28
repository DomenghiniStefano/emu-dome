// The sync's settings (the catalogue's page «cloud») as this device has them at «Tutti i giochi»:
// read by `load`, and again when one of them changes elsewhere (Settings, the quick menu).
import { ref } from 'vue'
import { emu, type SettingRow } from '@/emu'
import { settingsUnder, useSettingsChanged } from '@/composables/useSettingsChanged'
import type { ErrorSink } from '@/i18n/labels'
import { latest } from '@/lib/latest'
import { GLOBAL } from '@/lib/settingsModel'

/** The Settings page the rows are read from (`catalog.rs`). */
export const CLOUD_PAGE = 'cloud'

export function useCloudSettingRows(fail: ErrorSink) {
  const rows = ref<Record<string, SettingRow>>({})
  const loads = latest()

  async function load() {
    const fresh = loads.next()
    try {
      const page = await emu.settings.page(CLOUD_PAGE, GLOBAL)
      if (fresh()) rows.value = Object.fromEntries(page.map(r => [r.key, r]))
    } catch (e) {
      if (fresh()) fail(e)
    }
  }
  useSettingsChanged(settingsUnder(`${CLOUD_PAGE}.`), () => void load())

  return { rows, load }
}
