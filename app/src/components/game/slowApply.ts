// E12's one action («Il gioco non va a velocità piena»): the lightest settings preset, after the
// presets' own confirmation over the paused game. Two places offer it, the HUD's Snackbar in game
// and the quick menu's Banner (with a controller the Snackbar cannot be reached); both ask here and
// GameHud draws the confirmation (it goes with the game).
import { ref } from 'vue'
import type { Preset } from '@/emu'

export const SLOW_PRESET: Preset = 'performance'

/** The confirmation is open. */
export const slowConfirm = ref(false)

export function askSlowApply() {
  slowConfirm.value = true
}
