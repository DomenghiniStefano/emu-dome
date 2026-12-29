// The Saves pages' settings: how many quick save slots there are (`saves.slots`) and how often the
// auto quick save runs (`saves.autoq`, E03's sentence), both of «Tutti i giochi».
import { ref } from 'vue'
import type { ErrorSink } from '@/i18n/labels'
import { GLOBAL, readSetting } from '@/lib/settingsModel'
import { DEFAULT_SLOT_COUNT, loadSlotCount } from '@/components/details/gameSaves'

export function useSavesSettings(fail: ErrorSink) {
  const slotCount = ref(DEFAULT_SLOT_COUNT)
  const autoq = ref('5min')

  // Rule 7: a load overtaken by a newer one (a setting changed meanwhile) drops its answer.
  let loads = 0
  async function load() {
    const seq = ++loads
    try {
      const [slots, q] = await Promise.all([loadSlotCount(), readSetting('saves.autoq', GLOBAL)])
      if (seq !== loads) return
      slotCount.value = slots
      if (typeof q?.value === 'string') autoq.value = q.value
    } catch (e) {
      fail(e)
    }
  }

  return { slotCount, autoq, load }
}
