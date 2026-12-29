// The close flow in the interface (Trello #86): follows `emu://closing` and sends the user's
// choice back. The flow runs in Rust; App.vue listens once and ClosingOverlay.vue draws `view`.
import { computed, ref } from 'vue'
import { emu, type ClosingProgress } from '@/emu'
import { flow } from '@/components/game/gameFlow'
import { useListeners } from '@/composables/useListeners'
import type { Toasts } from '@/composables/useToasts'
import { closingView, type ClosingView } from './closing'

export function useClosing(toasts: Toasts) {
  const progress = ref<ClosingProgress | null>(null)
  /** The question's answer being sent: its button turns, a second press is ignored. */
  const answering = ref<'wait' | 'closeAnyway' | null>(null)
  const view = computed<ClosingView>(() => ({
    ...closingView(progress.value),
    answering: answering.value,
  }))
  const listeners = useListeners()

  async function listen() {
    await listeners.add(
      emu.onClosing(p => {
        progress.value = p
        const running = flow.ending
        // The core's `stopped` is expected now, not E11.
        flow.ending = p.phase !== 'closed'
        // G14's scene follows it; `closed` keeps what it drew (nothing saved after «Chiudi senza
        // salvare»), and «Aspetta» (`saving` again after `timeout`, in the same close) keeps it
        // waiting: the scene never plays the steps it already showed again.
        if (p.phase === 'closed') return
        if (!running) flow.closeSteps = []
        if (p.step && !flow.closeSteps.includes(p.step)) {
          flow.closeSteps = [...flow.closeSteps, p.step]
        }
        if (running && p.phase === 'saving' && flow.closePhase === 'timeout') return
        // The party's start, once per close (a quit arriving meanwhile says `saved` again).
        if (!running) flow.savedAt = null
        if (p.phase === 'saved' && (!running || flow.closePhase !== 'saved')) {
          flow.savedAt = Date.now()
        }
        flow.closePhase = p.phase
      }),
    )
  }

  /** «Wait»: keep waiting for the saves. */
  async function wait() {
    if (answering.value !== null) return
    answering.value = 'wait'
    try {
      await emu.closeWait()
    } catch (e) {
      toasts.failWith(e)
    } finally {
      answering.value = null
    }
  }

  /** «Close anyway»: close without the saves still missing. */
  async function closeAnyway() {
    if (answering.value !== null) return
    answering.value = 'closeAnyway'
    try {
      await emu.closeAnyway()
    } catch (e) {
      toasts.failWith(e)
    } finally {
      answering.value = null
    }
  }

  return { view, listen, wait, closeAnyway }
}
