// The input display (#242): whether it is on screen, where it sits and what it shows (App.vue creates
// one). It appears when a game starts if `pad.inputdisp` is on; F8 shows and hides it, and its ×
// hides it for this game only (the next start reads the setting again). It is hidden while the quick
// menu is open. Its place and size are `pad.idplace`, per device (never synced), written when a drag
// or a resize ends, never while it moves. Desktop only: `enabled` is false on a touch screen and on
// the phone's layout.
// What it shows comes from Rust (`emu://input-display`), asked for only while it is on screen: the
// buttons and sticks the core reads, whatever pressed them.
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import type { UnlistenFn } from '@tauri-apps/api/event'
import { emu, type InputDisplayState } from '@/emu'
import type { KeyTablePlacement } from '@/generated/KeyTablePlacement'
import { report, reportError } from '@/lib/errors'
import { latest } from '@/lib/latest'
import { GLOBAL } from '@/lib/settingsModel'
import type { GameSession } from '@/components/game/useGameSession'
import { parsePlacement } from '@/components/key-table/keyTableGeometry'

/** Nothing held, both sticks centred. */
export const IDLE: InputDisplayState = {
  buttons: [],
  left: { x: 0, y: 0 },
  right: { x: 0, y: 0 },
}

export function useInputDisplay(session: GameSession, enabled: () => boolean) {
  /** Shown by the setting at the start, then by F8 and the ×. */
  const shown = ref(false)
  /** Where it sits: null the first time, until the user moves it. */
  const placement = ref<KeyTablePlacement | null>(null)
  /** What the core reads now. */
  const state = shallowRef<InputDisplayState>(IDLE)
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
      placement.value = parsePlacement(value('pad.idplace'))
      shown.value = value('pad.inputdisp') === true
    } catch (e) {
      // The settings cannot be read: the display stays hidden, F8 still shows it.
      if (fresh()) console.warn('input display: the settings could not be read', e)
    }
  }
  watch(session.launches, () => void load())

  /** F8. */
  function toggle() {
    if (session.game.value) shown.value = !shown.value
  }
  /** The ×: for this game only. */
  function hide() {
    shown.value = false
  }
  /** A drag or a resize is over: kept on this device. */
  function place(p: KeyTablePlacement) {
    placement.value = p
    report(emu.settings.set('pad.idplace', GLOBAL, JSON.stringify(p)))
  }

  // Rust sends the input only while it is asked to. A start that a stop overtakes (the listener
  // still being set up) never asks.
  const runs = latest()
  let unlisten: UnlistenFn | null = null
  async function start() {
    const current = runs.next()
    try {
      const off = await emu.inputDisplay.onState(s => {
        state.value = s
      })
      if (!current()) return off()
      unlisten = off
      await emu.inputDisplay.watch(true)
    } catch (e) {
      if (current()) reportError(e)
    }
  }
  function stop() {
    runs.next()
    unlisten?.()
    unlisten = null
    state.value = IDLE
    report(emu.inputDisplay.watch(false))
  }
  watch(visible, on => {
    if (on) void start()
    else stop()
  })
  onScopeDispose(() => {
    if (visible.value) stop()
  })

  return { visible, placement, state, toggle, hide, place }
}

export type InputDisplay = ReturnType<typeof useInputDisplay>
