// The video path (native under the webview, or the webview's canvas) and the page's background
// that goes with it. The method is the `video.path` setting (Global, this device), which Rust
// reads at startup: the quick menu's card switches live and saves it, a change from Settings
// switches live the same way. The settings rows read the same refs (`videoMode.ts`: the screen
// effects exist only on the Accelerated method, X05).
import { emu, type VideoMode } from '@/emu'
import { pageBackground } from './session'
import { modeOfPath, nativeAvailable, pathOption, videoMode } from '@/lib/videoMode'
import { GLOBAL, readSetting } from '@/lib/settingsModel'
import { onSettingsChanged } from '@/composables/useSettingsChanged'
import { useListeners } from '@/composables/useListeners'
import type { Toasts } from '@/composables/useToasts'

export function useVideoMode(toasts: Toasts) {
  const listeners = useListeners()
  const paintBackground = () =>
    (document.documentElement.style.background = pageBackground(videoMode.value))

  /** The mode Rust started in and whether native video is possible here; then follows
   * `video.path`. */
  async function load() {
    ;[videoMode.value, nativeAvailable.value] = await emu.videoMode()
    paintBackground()
    await listeners.add(onSettingsChanged('video.path', () => void follow()))
  }

  async function switchTo(mode: VideoMode) {
    await emu.setVideoMode(mode)
    videoMode.value = mode
    paintBackground()
  }

  /** The quick menu's card: switches now and keeps the choice for the next start. */
  async function setVideoMode(mode: VideoMode) {
    try {
      await switchTo(mode)
      await emu.settings.set('video.path', GLOBAL, pathOption(mode))
    } catch (e) {
      toasts.failWith(e)
    }
  }

  /** `video.path` changed (Settings): the game follows at once where the native renderer exists
   * (without it the row is locked, `lockReason`). The quick menu's own save finds it done. Only
   * the newest change is applied (rule 7): the runs go one after the other, so each compares with
   * the mode the one before left, and a run a newer change overtook stops after its read. A value
   * not read switches nothing. */
  let followSeq = 0
  let following = Promise.resolve()
  function follow() {
    const seq = ++followSeq
    following = following.then(() => followRun(seq))
    return following
  }
  async function followRun(seq: number) {
    try {
      const mode = modeOfPath((await readSetting('video.path'))?.value)
      if (seq !== followSeq || !mode || mode === videoMode.value) return
      if (mode === 'native' && !nativeAvailable.value) return
      await switchTo(mode)
    } catch (e) {
      toasts.failWith(e)
    }
  }

  return { videoMode, nativeAvailable, load, setVideoMode }
}
