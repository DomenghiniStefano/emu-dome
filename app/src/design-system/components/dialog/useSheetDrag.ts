// The phone's sheet dragged away by its handle (Kit «Dialog», «Chiudere»: the drag is one of the safe
// exits): it follows the finger down, and let go past a quarter of its height it closes (`exit`),
// short of that it goes back. Never up: the sheet is already where it belongs.
import type { Ref } from 'vue'
import { computed, ref } from 'vue'

/** How much of the sheet's height a drag must cover to close it. */
const CLOSE_AT = 0.25

export function useSheetDrag(sheet: Readonly<Ref<HTMLElement | null>>, exit: () => void) {
  const offset = ref(0)
  const style = computed(() =>
    offset.value > 0 ? { translate: `0 ${offset.value}px` } : undefined,
  )

  function start(down: PointerEvent) {
    const el = sheet.value
    if (!el) return
    const from = down.clientY
    const target = down.currentTarget instanceof HTMLElement ? down.currentTarget : null
    target?.setPointerCapture?.(down.pointerId)
    const move = (e: PointerEvent) => (offset.value = Math.max(0, e.clientY - from))
    // A release past a quarter closes it; a cancelled pointer (the system took it) only puts it back.
    const end = (e: PointerEvent) => {
      target?.removeEventListener('pointermove', move)
      target?.removeEventListener('pointerup', end)
      target?.removeEventListener('pointercancel', end)
      const far = offset.value > el.getBoundingClientRect().height * CLOSE_AT
      offset.value = 0
      if (far && e.type === 'pointerup') exit()
    }
    target?.addEventListener('pointermove', move)
    target?.addEventListener('pointerup', end)
    target?.addEventListener('pointercancel', end)
  }

  return { style, start }
}
