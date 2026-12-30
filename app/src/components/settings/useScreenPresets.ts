// «Schermi e immagine»'s «Preset» (the quick menu's, screenPicks.ts) and «Anteprima»: at the level
// edited, each card setting smoothing and effect together; a card that would change a locked
// setting says why.
import { computed, type Ref } from 'vue'
import {
  pickChanges,
  screenPicks,
  setByHand,
  type ScreenPickId,
} from '@/components/quick-menu/screenPicks'
import type { SettingEntry, SettingKey, SettingsSchema } from '@/emu'
import { lockReason } from '@/lib/settingsModel'
import { screensPreview } from './previewModel'
import { rowValue } from './settingRowModel'
import type { useSettingsScope } from './useSettingsScope'
import type { useSettingsValues } from './useSettingsValues'

export const SCREENS = 'screens'
/** The block «Preset» is shown before. */
export const PRESETS_BEFORE = 'effect'

export function useScreenPresets(
  shown: {
    page: () => string
    /** A search or «Solo le modificate»: no Preset block (a11-027). */
    filtered: () => boolean
    /** The computer: neither the phone nor TV. */
    computer: () => boolean
  },
  schema: () => SettingsSchema,
  byKey: Ref<Map<string, SettingEntry>>,
  scopeBar: ReturnType<typeof useSettingsScope>,
  store: ReturnType<typeof useSettingsValues>,
) {
  const value = (k: SettingKey) => {
    const e = byKey.value.get(k)
    return e ? rowValue(e, store.values[e.page]?.[k]) : null
  }
  const scopeConsole = () =>
    'console' in scopeBar.scope.value ? scopeBar.scope.value.console : null

  const cards = computed(() => {
    if (shown.page() !== SCREENS) return null
    const console = scopeConsole()
    return screenPicks({
      value,
      locked: k => {
        const e = byKey.value.get(k)
        return e
          ? lockReason(e, schema(), scopeBar.effective.value, console)
          : 'settingsUi.lockedConsole'
      },
    })
  })
  const picks = computed(() => (shown.filtered() ? null : cards.value))
  /** «Hai regolato a mano…» under «Preset» (screenPicks.ts `setByHand`). */
  const byHand = computed(
    () =>
      !!picks.value &&
      setByHand(picks.value, k => store.values[byKey.value.get(k)?.page ?? '']?.[k]?.source),
  )
  /** «Anteprima» beside «Schermi e immagine», on the computer only (a11-010; the phone's and TV's
   * frames draw none). */
  const previewBeside = computed(() => shown.page() === SCREENS && shown.computer())
  const preview = computed(() => {
    if (!previewBeside.value || !cards.value) return null
    const console = scopeConsole()
    const fx = byKey.value.get('fx.fxpick')
    const locked = fx && lockReason(fx, schema(), scopeBar.effective.value, console)
    return screensPreview({
      value,
      picks: cards.value,
      compat: locked === 'qm.noNative' || locked === 'settingsUi.lockedNeedsNative',
      level: scopeBar.effective.value,
      console,
      game: scopeBar.game.value?.title ?? null,
    })
  })
  async function applyPick(id: ScreenPickId) {
    for (const [k, v] of pickChanges(id, value)) await store.set(k, v)
  }

  return { picks, byHand, previewBeside, preview, applyPick }
}
