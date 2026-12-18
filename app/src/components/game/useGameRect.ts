// Where the game's picture is, for what is laid over it (the HUD, Kit «GameHud»: «in alto a
// sinistra del rettangolo del gioco, non dello schermo»): the box around every screen Rust places
// (`emu.screens.placements`, the same `screens::compose` both renderers run), in the layer's CSS
// px. Asked again when the window, the inset, the frame size or the game's layout changes, never
// per frame; before the core's first frame Rust places nothing: asked again shortly, as the side
// background does (GameSurround). Null until known: the caller covers the whole window.
import { onBeforeUnmount, onMounted, shallowRef, watch, type Ref } from 'vue'
import { emu, type ScreenPlacement, type VideoMode } from '@/emu'
import { uiZoom } from '@/lib/appearance'
import { latest } from '@/lib/latest'
import type { InsetPx } from './inset'
import { viewArea } from './screenTouch'

const RETRY_MS = 200

export interface GameRect {
  left: number
  top: number
  width: number
  height: number
}

/** The box around `placements` (in `scale` units per CSS px), in a layer zoomed by `zoom`. */
export function gameRect(
  placements: readonly Pick<ScreenPlacement, 'dst'>[],
  scale: number,
  zoom: number,
): GameRect | null {
  if (placements.length === 0) return null
  const k = scale * zoom
  const left = Math.min(...placements.map(p => p.dst.x))
  const top = Math.min(...placements.map(p => p.dst.y))
  const right = Math.max(...placements.map(p => p.dst.x + p.dst.w))
  const bottom = Math.max(...placements.map(p => p.dst.y + p.dst.h))
  return { left: left / k, top: top / k, width: (right - left) / k, height: (bottom - top) / k }
}

export function useGameRect(inputs: {
  mode: () => VideoMode
  inset: () => InsetPx
  /** The frame size (null before the core's first frame). */
  gameSize: () => unknown
}): Ref<GameRect | null> {
  const rect = shallowRef<GameRect | null>(null)
  const asks = latest()
  const win = shallowRef({ w: window.innerWidth, h: window.innerHeight })
  let retry: number | undefined
  let alive = true
  let stop: (() => void) | null = null

  async function compute() {
    window.clearTimeout(retry)
    const fresh = asks.next()
    // The renderer's unit: the native video places in device pixels, the canvas in CSS pixels.
    const scale = inputs.mode() === 'native' ? window.devicePixelRatio || 1 : 1
    try {
      const res = await emu.screens.placements(viewArea(window, scale, inputs.inset()))
      if (!fresh() || !alive) return
      rect.value = gameRect(res.placements, scale, uiZoom.value)
      if (res.placements.length === 0) retry = window.setTimeout(() => void compute(), RETRY_MS)
    } catch (e) {
      // Decoration only: without the places the HUD covers the whole window, as it did before.
      if (fresh()) {
        console.warn('game rectangle unavailable, the HUD covers the window', e)
        rect.value = null
      }
    }
  }

  const resized = () => (win.value = { w: window.innerWidth, h: window.innerHeight })
  watch([inputs.mode, inputs.inset, inputs.gameSize, win, uiZoom], () => void compute(), {
    immediate: true,
  })
  onMounted(async () => {
    window.addEventListener('resize', resized)
    stop = await emu.screens.onChanged(() => void compute())
    if (!alive) stop()
  })
  onBeforeUnmount(() => {
    alive = false
    window.clearTimeout(retry)
    window.removeEventListener('resize', resized)
    stop?.()
  })
  return rect
}
