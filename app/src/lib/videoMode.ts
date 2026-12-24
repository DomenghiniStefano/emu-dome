// Where the game is drawn, shared by the screens that depend on it: `useVideoMode` sets it
// (startup, the quick menu's «Metodo di visualizzazione»), the settings rows read it (the
// screen effects exist only on the Accelerated method, X05).
import { ref } from 'vue'
import type { VideoMode } from '@/emu'

/** The method in use: `native` = Accelerato, `webview` = Compatibile. */
export const videoMode = ref<VideoMode>('native')
/** Whether this system has the Accelerated method at all. */
export const nativeAvailable = ref(false)

/** `video.path`'s option for a mode (Rust: `VideoPath::from_option`). */
export const pathOption = (mode: VideoMode): 'accelerated' | 'compatible' =>
  mode === 'native' ? 'accelerated' : 'compatible'

/** The mode of a `video.path` value; null for anything else (not read, or unknown). */
export function modeOfPath(value: unknown): VideoMode | null {
  if (value === 'accelerated') return 'native'
  if (value === 'compatible') return 'webview'
  return null
}
