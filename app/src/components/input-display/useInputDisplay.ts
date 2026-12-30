// The input display (#242): whether it is on screen, where it sits and what it shows (App.vue creates
// one). It appears when a game starts if `pad.inputdisp` is on; F8 shows and hides it, and its ×
// hides it for this game only (the next start reads the setting again). It is hidden while the quick
// menu is open. Its place and size are `pad.idplace`, per device (never synced), written when a drag
// or a resize ends, never while it moves. Desktop only: `enabled` is false on a touch screen and on
// the phone's layout.
// What it shows comes from Rust (`emu://input-display`), asked for only while it is on screen: the
// buttons and sticks the core reads, whatever pressed them.
import { onScopeDispose, shallowRef, watch } from 'vue'
import type { UnlistenFn } from '@tauri-apps/api/event'
import { emu, type InputDisplayState } from '@/emu'
import { useOverlayPanel } from '@/composables/useOverlayPanel'
import { report, reportError } from '@/lib/errors'
import { latest } from '@/lib/latest'
import type { GameSession } from '@/components/game/useGameSession'

/** Nothing held, both sticks centred. */
export const IDLE: InputDisplayState = {
  buttons: [],
  left: { x: 0, y: 0 },
  right: { x: 0, y: 0 },
}

export function useInputDisplay(session: GameSession, enabled: () => boolean) {
  const panel = useOverlayPanel(session, enabled, {
    name: 'input display',
    showKey: 'pad.inputdisp',
    placeKey: 'pad.idplace',
    defaultOn: false,
  })
  const { visible } = panel
  /** What the core reads now. */
  const state = shallowRef<InputDisplayState>(IDLE)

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

  return { ...panel, state }
}

export type InputDisplay = ReturnType<typeof useInputDisplay>
