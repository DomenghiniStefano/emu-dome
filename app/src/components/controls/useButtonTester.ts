// «Prova i pulsanti» (C01, C02): what is held lights up, and the last press is described by the
// screen (`describe`: the key's name and what it does in the game, the TesterCard's line). A
// controller is fed with `onPads` (every `emu://gamepad-state`); the keyboard is read here, from
// the window's keys, while `padId()` is null.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { PadState } from '@/emu'
import type { TesterPress } from '@/design-system/components/tester-card'
import { newlyHeld } from './tester'

export function useButtonTester(options: {
  /** The controller to read, or null for the keyboard. */
  padId: () => number | null
  describe: (source: string) => TesterPress
  /** While true (a capture running), presses light up but are not described. */
  paused?: () => boolean
}) {
  const held = ref(new Set<string>())
  /** The last press; undefined before the first. */
  const last = ref<TesterPress | undefined>()
  const paused = () => options.paused?.() ?? false

  function onPads(states: PadState[]) {
    const id = options.padId()
    if (id === null) return
    const now = new Set<string>(states.find(s => s.id === id)?.held ?? [])
    if (!paused())
      for (const source of newlyHeld(held.value, now)) last.value = options.describe(source)
    held.value = now
  }

  /** Back to nothing held and nothing said: another device was chosen. */
  function reset() {
    last.value = undefined
    held.value = new Set()
  }

  function key(e: KeyboardEvent, down: boolean) {
    if (options.padId() !== null || paused()) return
    const next = new Set(held.value)
    if (down) {
      if (!next.has(e.code) && !e.repeat) last.value = options.describe(e.code)
      next.add(e.code)
    } else next.delete(e.code)
    held.value = next
  }
  const keydown = (e: KeyboardEvent) => key(e, true)
  const keyup = (e: KeyboardEvent) => key(e, false)
  onMounted(() => {
    window.addEventListener('keydown', keydown)
    window.addEventListener('keyup', keyup)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('keydown', keydown)
    window.removeEventListener('keyup', keyup)
  })

  return { held, last, onPads, reset }
}
