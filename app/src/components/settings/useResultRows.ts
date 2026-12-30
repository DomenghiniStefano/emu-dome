// The search's results: a row drawn on no page is its own, changed there (drawnOnPage.ts), at the
// level edited.
import { computed, type Ref } from 'vue'
import { cloud, signInState } from '@/components/cloud/cloudState'
import { useKeyboardKeys } from '@/composables/useKeyboardKeys'
import { uiMode } from '@/composables/useUiMode'
import type { SettingEntry, SettingsSchema } from '@/emu'
import { drawnOnPage } from './drawnOnPage'
import type { useSettingsScope } from './useSettingsScope'

export function useResultRows(
  schema: Ref<SettingsSchema | null>,
  scopeBar: ReturnType<typeof useSettingsScope>,
) {
  const keyboardKeys = useKeyboardKeys()
  const inline = (e: SettingEntry) =>
    !drawnOnPage(e, {
      pad: uiMode.pad !== null,
      keyboard: keyboardKeys.value,
      signedIn: signInState(cloud.status, cloud.statusChecked) === 'in',
    })
  /** What the results need to draw those rows. */
  return computed(
    () =>
      schema.value && {
        inline,
        schema: schema.value,
        level: scopeBar.effective.value,
        levelName: scopeBar.levelName,
        scoped: scopeBar.scoped.value,
        console: 'console' in scopeBar.scope.value ? scopeBar.scope.value.console : null,
      },
  )
}
