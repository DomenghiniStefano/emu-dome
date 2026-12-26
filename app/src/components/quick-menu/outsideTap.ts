// The phone's quick menu closes on a tap outside its panel (on the game around it), as B / Esc and
// the menu key do. Only a press that starts and ends on the layer itself counts: one that starts on
// the panel and slides off does not, nor one made while a list, a menu or a Dialog is open (Reka's
// `data-dismissable-layer`): that press closes the list first, as it does today, and the menu stays.
// It closes on the click, after the finger lifted, so nothing under the layer gets the press.
const OPEN_LAYER = '[data-dismissable-layer]'

export function outsideTap(enabled: () => boolean, close: () => void) {
  let armed = false
  return {
    down(e: PointerEvent) {
      armed = enabled() && e.target === e.currentTarget && !document.querySelector(OPEN_LAYER)
    },
    click(e: MouseEvent) {
      if (armed && e.target === e.currentTarget) close()
      armed = false
    },
  }
}
