// A panel over the game that a setting turns on (the key table, the input display): shown at each
// game start as `showKey` says, shown and hidden by its shortcut, its × hiding it for this game
// only, hidden while the quick menu is open. `placeKey` keeps where it sits, per device, written
// when a drag or a resize ends. `enabled` false (touch, the phone's layout): never shown.
import { computed, ref, watch } from 'vue'
import { emu, type SettingKey } from '@/emu'
import type { KeyTablePlacement } from '@/generated/KeyTablePlacement'
import { report } from '@/lib/errors'
import { latest } from '@/lib/latest'
import { GLOBAL } from '@/lib/settingsModel'
import type { GameSession } from '@/components/game/useGameSession'
import { parsePlacement } from '@/components/key-table/keyTableGeometry'

export function useOverlayPanel(
  session: GameSession,
  enabled: () => boolean,
  o: { name: string; showKey: SettingKey; placeKey: SettingKey; defaultOn: boolean },
) {
  /** Shown by the setting at the start, then by the shortcut and the ×. */
  const shown = ref(false)
  /** Where it sits: null the first time, until the user moves it. */
  const placement = ref<KeyTablePlacement | null>(null)
  const visible = computed(
    () => enabled() && session.game.value !== null && shown.value && !session.menuOpen.value,
  )

  // Rule 7: a newer start while the settings were read drops the older answer.
  const loads = latest()
  async function load() {
    shown.value = false
    if (!enabled()) return
    const fresh = loads.next()
    try {
      const rows = await emu.settings.page('pad', GLOBAL)
      if (!fresh()) return
      const value = (key: SettingKey) => rows.find(r => r.key === key)?.value
      placement.value = parsePlacement(value(o.placeKey))
      shown.value = (value(o.showKey) ?? o.defaultOn) === true
    } catch (e) {
      // The settings cannot be read: the panel stays hidden, its shortcut still shows it.
      if (fresh()) console.warn(`${o.name}: the settings could not be read`, e)
    }
  }
  watch(session.launches, () => void load())

  /** The shortcut. */
  function toggle() {
    if (session.game.value) shown.value = !shown.value
  }
  /** The ×: for this game only. */
  function hide() {
    shown.value = false
  }
  /** A drag, a resize or the collapse is over: kept on this device. */
  function place(p: KeyTablePlacement) {
    placement.value = p
    report(emu.settings.set(o.placeKey, GLOBAL, JSON.stringify(p)))
  }

  return { visible, placement, toggle, hide, place }
}
