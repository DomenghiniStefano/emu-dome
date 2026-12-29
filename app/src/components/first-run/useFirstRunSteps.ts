// The first run's steps (SCHERMATE.md «01 · Primo avvio»): the current one, moving between them
// (steps.ts), and the end, told to Rust once (`emu.firstRun.done`) before the library shows.
import { ref } from 'vue'
import { emu } from '@/emu'
import type { ErrorSink } from '@/i18n/labels'
import { Step, nextStep, prevStep } from './steps'

export function useFirstRunSteps(
  /** Whether the library may have games (it has some, or a search is still running): the saves
   * step is there only then. */
  hasGames: () => boolean,
  on: { error: ErrorSink; done: () => void },
) {
  const step = ref<Step>(Step.Welcome)
  let finishing = false

  /** The first run is over: recorded (a failure is said, the library shows anyway). Once. */
  async function finish() {
    if (finishing) return
    finishing = true
    try {
      await emu.firstRun.done()
    } catch (e) {
      on.error(e)
    }
    on.done()
  }

  function next() {
    const n = nextStep(step.value, hasGames())
    if (n) step.value = n
    else void finish()
  }
  function back() {
    step.value = prevStep(step.value, hasGames()) ?? step.value
  }
  /** «Salta la presentazione»: straight to step 1 of the setup. */
  const skipShow = () => (step.value = Step.Folders)

  return { step, next, back, skipShow, finish }
}
