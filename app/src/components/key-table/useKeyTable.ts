// G12 «Tabella dei tasti»: whether the table is on screen and where it sits (App.vue creates one).
// It appears when a game starts, unless `pad.keytable` is off; F10 shows and hides it, and its
// × hides it for this game only (the next start reads the setting again). It is hidden while the
// quick menu is open. Its place, size and collapsed state are `pad.ktplace`, per device (never
// synced), written when a drag, a resize or the collapse ends, never while it moves. Desktop only:
// `enabled` is false on a touch screen and on the phone's layout.
import { computed, ref, watch } from 'vue'
import { emu } from '@/emu'
import type { KeyTablePlacement } from '@/generated/KeyTablePlacement'
import { report } from '@/lib/errors'
import { latest } from '@/lib/latest'
import { GLOBAL } from '@/lib/settingsModel'
import type { GameSession } from '@/components/game/useGameSession'
import { parsePlacement } from './keyTableGeometry'

export function useKeyTable(session: GameSession, enabled: () => boolean) {
  /** Shown by the setting at the start, then by F10 and the ×. */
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
      const value = (key: string) => rows.find(r => r.key === key)?.value
      placement.value = parsePlacement(value('pad.ktplace'))
      shown.value = value('pad.keytable') !== false
    } catch (e) {
      // The settings cannot be read: the table stays hidden, F10 still shows it.
      if (fresh()) console.warn('key table: the settings could not be read', e)
    }
  }
  watch(session.launches, () => void load())

  /** F10. */
  function toggle() {
    if (session.game.value) shown.value = !shown.value
  }
  /** «Tutti i tasti» of the quick menu. */
  function show() {
    if (session.game.value) shown.value = true
  }
  /** The ×: for this game only. */
  function hide() {
    shown.value = false
  }
  /** A drag, a resize or the collapse is over: kept on this device. */
  function place(p: KeyTablePlacement) {
    placement.value = p
    report(emu.settings.set('pad.ktplace', GLOBAL, JSON.stringify(p)))
  }

  return { visible, placement, toggle, show, hide, place }
}

export type KeyTable = ReturnType<typeof useKeyTable>
