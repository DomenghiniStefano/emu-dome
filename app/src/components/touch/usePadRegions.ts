// Where the touchpad is (#244), from the placements Rust composes for the open game
// (`emu.screens.placements`, the one `screens::compose` both renderers use), in CSS pixels. Asked
// again when the window, the room the controls keep, the console's choices or the game's layout
// change; the geometry itself is touchpad.ts's (pure, tested). Before the core's first frame Rust
// has nothing to place: asked again shortly, as the side background does (GameSurround).
import { onBeforeUnmount, onMounted, shallowRef, watch, type Ref } from 'vue'
import { emu, type ConsoleId, type VideoMode } from '@/emu'
import { latest } from '@/lib/latest'
import { useErrorSink } from '@/composables/useToasts'
import { viewArea } from '@/components/game/screenTouch'
import type { InsetPx } from '@/components/game/inset'
import { isDualScreen, type Area, type Rect } from './touchLayout'
import { padRegions, type PadChoices } from './touchpad'

/** Before the core's first frame: how long until the placements are asked again, ms. */
const RETRY_MS = 200

export interface PadRegionInputs {
  console: () => ConsoleId
  videoMode: () => VideoMode
  area: () => Area
  /** The edges the touch controls keep clear of the game, as sent to Rust. */
  inset: () => InsetPx
  /** False: no pad at all (the quick menu or a controller has the input, or nothing is chosen). */
  active: () => boolean
  choices: () => PadChoices
}

/** The parts of the screen that are the touchpad now (empty: none). */
export function usePadRegions(inputs: PadRegionInputs): Ref<Rect[]> {
  const failWith = useErrorSink()
  const regions = shallowRef<Rect[]>([])
  const asks = latest()
  let retry: number | undefined
  let alive = true
  let stopScreens: (() => void) | null = null

  async function compute() {
    window.clearTimeout(retry)
    const fresh = asks.next()
    const choices = inputs.choices()
    if (!inputs.active() || (!choices.free && !choices.bottomScreen)) {
      regions.value = []
      return
    }
    const mode = inputs.videoMode()
    const scale = mode === 'native' ? window.devicePixelRatio || 1 : 1
    const area = inputs.area()
    const inset = inputs.inset()
    try {
      const res = await emu.screens.placements(
        viewArea(
          { innerWidth: area.width, innerHeight: area.height, devicePixelRatio: scale },
          scale,
          inset,
        ),
      )
      if (!fresh() || !alive) return
      regions.value = padRegions(
        isDualScreen(inputs.console()),
        res.placements,
        scale,
        {
          width: area.width,
          height: area.height,
          safeTop: area.safe?.top ?? 0,
          bottom: inset.bottom,
        },
        choices,
      )
      if (res.placements.length === 0) retry = window.setTimeout(() => void compute(), RETRY_MS)
    } catch (e) {
      // No placements: no pad (the drawn controls play on), and the user is told.
      if (fresh()) {
        regions.value = []
        failWith(e)
      }
    }
  }

  watch(
    [
      inputs.active,
      inputs.console,
      inputs.videoMode,
      inputs.area,
      inputs.inset,
      () => inputs.choices().free,
      () => inputs.choices().bottomScreen,
    ],
    () => void compute(),
    { immediate: true },
  )
  onMounted(async () => {
    // A layout cycled to, a swap, a placement saved: the screens moved.
    stopScreens = await emu.screens.onChanged(() => void compute())
    if (!alive) stopScreens()
  })
  onBeforeUnmount(() => {
    alive = false
    window.clearTimeout(retry)
    stopScreens?.()
  })
  return regions
}
