// The Settings' TV keys' bar: names only the keys that work on the page shown (none of the rows'
// on «Spazio») for the element in focus. The focus is followed by `trackFocus`.
import { ref, watchEffect, type Ref } from 'vue'
import { remapSteps } from '@/components/controls/remapSteps'
import type { SettingsSchema } from '@/emu'
import { focusInfo, NO_FOCUS, settingsKeys, type ShownPage } from './tvKeys'
import { tvSettingsKeys } from './tvSettingsKeys'

export function useTvKeys(
  schema: Ref<SettingsSchema | null>,
  shown: () => Omit<ShownPage, 'remapLevels'>,
) {
  const focused = ref(NO_FOCUS)
  function trackFocus(e: FocusEvent) {
    const el = e.target instanceof Element ? e.target : null
    focused.value = focusInfo(el, schema.value?.entries ?? [])
  }
  watchEffect(() => {
    tvSettingsKeys.value = settingsKeys(focused.value, {
      ...shown(),
      remapLevels: remapSteps.value,
    })
  })
  return { trackFocus }
}
