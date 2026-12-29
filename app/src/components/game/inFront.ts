// Whether EmuDome is in front (its page visible and focused), and a wait until it is: a game ready
// while EmuDome is in the background starts only once it is back, as `general.bgpause` would
// have paused it (useGameLaunch).
import { watch } from 'vue'
import { flow } from './gameFlow'

/** The page is shown and has the focus (not another window, not Android's background). */
export const inFront = (): boolean => document.visibilityState === 'visible' && document.hasFocus()

/** Resolves once EmuDome is in front again, or once a close starts (nothing to start then). */
export function untilInFront(): Promise<void> {
  return new Promise(resolve => {
    let stop = () => {}
    const check = () => {
      if (!inFront() && !flow.ending) return
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
      stop()
      resolve()
    }
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    stop = watch(() => flow.ending, check)
  })
}
