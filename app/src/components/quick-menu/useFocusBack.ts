// The quick menu opened over a question on the game («Riprendere da dove eri?»: Esc opens the menu
// there, item 47): when the menu closes, the focus goes back to the control that had it, never
// left on the page's <body>. Nothing moves when the focus is already somewhere (another dialog
// took it meanwhile) or the control is gone.
import { onUnmounted } from 'vue'

export function useFocusBack() {
  const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
  onUnmounted(() => {
    const lost = !document.activeElement || document.activeElement === document.body
    if (lost && before?.isConnected && before !== document.body) before.focus()
  })
}
