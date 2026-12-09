// The mouse as the device's tilt (`pad.gyro` = mouse, Trello #396): while `active`, the mouse's
// relative movement over the game goes to Rust, at most one call per animation frame (the deltas of
// the frame summed). Rust's `MouseTilt` piles it up and eases it back to level.
import { onScopeDispose, watch } from 'vue'
import { emu } from '@/emu'
import { report } from '@/lib/errors'

/** Only a mouse tilts: a finger or a pen drags the screen or the stylus, never the device. */
export function isMouseMove(e: Pick<PointerEvent, 'pointerType'>): boolean {
  return e.pointerType === 'mouse'
}

export function useMouseTilt(active: () => boolean) {
  let dx = 0
  let dy = 0
  let frame: number | null = null

  function flush() {
    frame = null
    const [x, y] = [dx, dy]
    dx = 0
    dy = 0
    if (x === 0 && y === 0) return
    report(emu.touch.mouseMove(x, y, window.innerWidth, window.innerHeight))
  }
  function onMove(e: PointerEvent) {
    if (!isMouseMove(e)) return
    dx += e.movementX
    dy += e.movementY
    frame ??= requestAnimationFrame(flush)
  }
  function attach() {
    window.addEventListener('pointermove', onMove)
  }
  function detach() {
    window.removeEventListener('pointermove', onMove)
    if (frame !== null) cancelAnimationFrame(frame)
    frame = null
    dx = 0
    dy = 0
  }

  watch(active, on => (on ? attach() : detach()), { immediate: true })
  onScopeDispose(detach)
}
