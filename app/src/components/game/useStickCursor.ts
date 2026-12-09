// The right stick as the stylus (`pad.pointer` = `right_stick`, #286): tells Rust the area the
// screens are composed in (the controller thread has no window to measure), and keeps the cursor
// Rust sends to draw. Active while a game with a touch screen runs and no menu has the input.
import { onScopeDispose, ref, watch, type Ref } from 'vue'
import { emu, type StickCursor, type VideoMode } from '@/emu'
import { report } from '@/lib/errors'
import type { InsetPx } from './inset'
import { viewArea } from './screenTouch'

export function useStickCursor(active: () => boolean, mode: Ref<VideoMode>, inset: () => InsetPx) {
  const cursor = ref<StickCursor | null>(null)
  let unlisten: (() => void) | null = null
  let disposed = false

  function reportArea() {
    if (!active()) return report(emu.stickPointer.area(null))
    const scale = mode.value === 'native' ? window.devicePixelRatio || 1 : 1
    report(emu.stickPointer.area(viewArea(window, scale, inset())))
  }

  // Rust sends nothing while the stick is not the stylus; a cursor that arrives late, after the
  // game or the menu took over, is dropped.
  report(
    emu.stickPointer
      .onCursor(c => {
        cursor.value = active() ? c : null
      })
      .then(stop => {
        if (disposed) stop()
        else unlisten = stop
      }),
  )

  watch([active, mode, inset], reportArea, { immediate: true })
  watch(active, on => {
    if (!on) cursor.value = null
  })
  window.addEventListener('resize', reportArea)
  onScopeDispose(() => {
    disposed = true
    unlisten?.()
    window.removeEventListener('resize', reportArea)
  })

  return { cursor }
}
