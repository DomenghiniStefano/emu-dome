// Ctrl + Enter on a game in the search starts it (X01): whether the key that opened the result
// was Ctrl + Enter, read in the capture phase before the palette takes it. A press (pointer) or
// any other key clears it, and so does the palette opening: a Ctrl + Enter pressed anywhere before
// it opened never starts the game chosen later with the controller's A.
import { onScopeDispose, watch, type Ref } from 'vue'

export function useStartKey(open: Readonly<Ref<boolean>>) {
  let start = false
  const onKey = (e: KeyboardEvent) => {
    start = (e.code === 'Enter' || e.code === 'NumpadEnter') && (e.ctrlKey || e.metaKey)
  }
  const onPress = () => {
    start = false
  }
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('pointerdown', onPress, true)
  onScopeDispose(() => {
    window.removeEventListener('keydown', onKey, true)
    window.removeEventListener('pointerdown', onPress, true)
  })
  watch(open, now => {
    if (now) start = false
  })
  /** Whether the result is opened with Ctrl + Enter; read once (it clears). */
  return function take(): boolean {
    const was = start
    start = false
    return was
  }
}
