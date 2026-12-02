// The open game's screens as Rust has them (Trello #28): the layout shown, the cycle, swapped,
// the lid. Every change arrives on `emu://screens` (from the quick menu, the controller's L3 +
// Y / R3 / Select, a `screens.*` setting); the commands here only ask for one. Read by the quick
// menu (tools, G09) and the G15 «Coperchio chiuso» card.
import { computed, onUnmounted, ref } from 'vue'
import { emu, type ScreenLayoutId, type ScreenStatus } from '@/emu'
import { latest } from '@/lib/latest'
import type { Toasts } from '@/composables/useToasts'
import { shownScreens } from './shownScreens'

export function useScreenStatus(toasts: Pick<Toasts, 'failWith'>) {
  /** Null until the first answer. */
  const status = ref<ScreenStatus | null>(null)
  /** The lid as the user last asked for it (Trello #163): shown at once, settled by Rust's answer. */
  const lidAsked = ref<boolean | null>(null)
  /** Lid taps Rust has not answered yet; the asked state holds until the last one is answered. */
  let lidInFlight = 0
  /** What the quick menu and the G15 card show: the status with the lid as asked. */
  const shown = computed(() => shownScreens(status.value, lidAsked.value))
  // An event is newer than any answer still on its way: it makes that answer stale (rule 7).
  const reads = latest()
  let stop: (() => void) | null = null

  async function load() {
    const fresh = reads.next()
    const now = await emu.screens.status()
    if (fresh()) status.value = now
  }

  /** Listens to the changes, then reads where things are now. */
  async function listen() {
    stop = await emu.screens.onChanged(s => {
      reads.next()
      status.value = s
      if (lidInFlight === 0) lidAsked.value = null
    })
    await load()
  }
  onUnmounted(() => stop?.())

  /** Runs a screens command; the new status arrives as an event, a failure is toasted. */
  async function run(command: () => Promise<unknown>) {
    try {
      await command()
    } catch (e) {
      toasts.failWith(e)
    }
  }

  /** «Chiudi il coperchio» / «Apri il coperchio»: the row and the card flip at once; Rust's
   * answer (the new status) settles it, a failure goes back to the status and is toasted. */
  async function toggleLid() {
    const current = lidAsked.value ?? status.value?.lidClosed ?? false
    lidAsked.value = !current
    lidInFlight += 1
    reads.next()
    try {
      status.value = await emu.screens.toggleLid()
    } catch (e) {
      toasts.failWith(e)
    } finally {
      lidInFlight -= 1
      if (lidInFlight === 0) lidAsked.value = null
    }
  }

  return {
    status,
    /** `status` with the lid as the user asked for it: what the screens show. */
    shown,
    listen,
    /** «Scambia gli schermi»: a toggle. */
    swap: () => run(emu.screens.swap),
    toggleLid,
    /** The next layout of `screens.cycle`, as L3 + R3 (the search from the quick menu). */
    nextLayout: () => run(emu.screens.nextLayout),
    /** G09: show `layout`. */
    setLayout: (layout: ScreenLayoutId) => run(() => emu.screens.setLayout(layout)),
  }
}
export type ScreenStatusState = ReturnType<typeof useScreenStatus>
