// The slots' FLIP after a save (DS.md §4 «SlotTile · SlotRow · SlotStrip»): when the screen's order
// changes, each child of `el` that changed place moves there from where it was (`ed-slot-move`,
// 280, «Riduci le animazioni» a fade), and `reordering` is true meanwhile so the caller takes no
// taps. Shared by SlotList's rows and SlotStrip's cells.
import { nextTick, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { pageZoom } from '@/design-system/lib/zoomed'
import { flipFrom } from './slotList'
import { SLOT_MOVE, SLOT_MOVE_MS } from './variants'

export function useSlotFlip(
  el: Ref<HTMLElement | null>,
  order: () => readonly (string | number)[],
) {
  const reordering = ref(false)
  let still: ReturnType<typeof setTimeout> | undefined
  watch(
    order,
    (now, before) => {
      if (!el.value || before === undefined || now.join() === before.join()) return
      const children = [...el.value.children] as HTMLElement[]
      const was = new Map(children.map(c => [c, c.getBoundingClientRect()]))
      void nextTick(() => {
        for (const child of [...(el.value?.children ?? [])] as HTMLElement[]) {
          const from = flipFrom(was.get(child), child.getBoundingClientRect(), pageZoom())
          if (!from) continue
          child.style.setProperty('--slot-from-x', `${from.x}px`)
          child.style.setProperty('--slot-from-y', `${from.y}px`)
          child.classList.remove(SLOT_MOVE)
          void child.offsetWidth // a new animation even if one was running
          child.classList.add(SLOT_MOVE)
          child.addEventListener('animationend', () => child.classList.remove(SLOT_MOVE), {
            once: true,
          })
        }
        reordering.value = true
        clearTimeout(still)
        still = setTimeout(() => (reordering.value = false), SLOT_MOVE_MS)
      })
    },
    { flush: 'pre' },
  )
  onBeforeUnmount(() => clearTimeout(still))
  return reordering
}
