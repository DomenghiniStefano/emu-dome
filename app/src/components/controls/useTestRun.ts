// «Prova i pulsanti» run with a controller (Kit «TesterCard»): while the test is on, every button
// of the pads goes to it, A and B too, and Home ends it («Premi Home per uscire»). It starts when
// the card takes the focus (or is pressed) and ends when the focus leaves it, at Home, or by holding
// the menu's back button for 1 s: a system that takes Home for itself (Android, Steam, the Game
// Bar) must not leave the user with no way out. With a keyboard there is nothing to hold back: the
// test lasts while the card has the focus.
import { onBeforeUnmount, ref, watch } from 'vue'
import type { Pos } from '@/emu'
import { HOLD_TO_CANCEL_MS, readPad } from '@/lib/controls'

export function useTestRun(options: {
  /** A controller is what is being tested. */
  pad: () => boolean
  /** The menu's «back» position (`pad.confirm`). */
  back: () => Pos
}) {
  const testing = ref(false)
  let release: (() => void) | null = null
  let holding: number | undefined

  function letGo() {
    window.clearTimeout(holding)
    holding = undefined
  }

  function stop() {
    letGo()
    testing.value = false
    release?.()
    release = null
  }

  function start() {
    if (testing.value || !options.pad()) return
    testing.value = true
    release = readPad(stop)
  }

  /** Feed the positions held now, at every change. */
  function onHeld(held: Iterable<string>) {
    if (!testing.value || ![...held].includes(options.back())) return letGo()
    holding ??= window.setTimeout(stop, HOLD_TO_CANCEL_MS)
  }

  watch(options.pad, pad => {
    if (!pad) stop()
  })
  onBeforeUnmount(stop)
  return { testing, start, stop, onHeld }
}
