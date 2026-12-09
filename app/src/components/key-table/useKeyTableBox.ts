// G12 «Tabella dei tasti»: the box the table fills, and the mouse moving or resizing it. A drag
// from the title bar moves it, one from any of its corners resizes it; the box follows the
// pointer live and is handed over (`place`) once, when it lets go. The geometry is
// keyTableGeometry.ts's; the window's size is read again when it changes, so a placement kept as
// fractions follows it. The input display (#242) is moved and resized by the same box, with its own
// limits and first place.
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { KeyTablePlacement } from '@/generated/KeyTablePlacement'
import { uiZoom } from '@/lib/appearance'
import {
  dragged,
  firstPlacement,
  KEY_TABLE_LIMITS,
  resized,
  toPlacement,
  toRect,
  type Area,
  type Corner,
  type BoxLimits,
  type Rect,
} from './keyTableGeometry'

type Gesture = 'move' | 'size'

/** What a panel other than the key table changes: its limits (read at each use: they may follow
 * what the panel holds) and where it sits the first time. */
export interface BoxOptions {
  limits?: () => BoxLimits
  first?: (area: Area, limits: BoxLimits) => KeyTablePlacement
}

export function useKeyTableBox(
  placement: () => KeyTablePlacement | null,
  place: (p: KeyTablePlacement) => void,
  options: BoxOptions = {},
) {
  const limits = () => options.limits?.() ?? KEY_TABLE_LIMITS
  const screen = ref({ width: window.innerWidth, height: window.innerHeight })
  function measure() {
    screen.value = { width: window.innerWidth, height: window.innerHeight }
  }
  // The window in the page's own CSS px: the interface is zoomed (appearance.ts: the desktop's
  // scale and the text size), and the box's left / top / width / height are CSS px inside it.
  const area = computed<Area>(() => ({
    width: screen.value.width / uiZoom.value,
    height: screen.value.height / uiZoom.value,
  }))
  onMounted(() => window.addEventListener('resize', measure))
  onUnmounted(() => window.removeEventListener('resize', measure))

  const collapsed = computed(() => placement()?.collapsed ?? false)
  /** Where the table sits: the stored placement, or the first one, kept inside the window. */
  const base = computed(() =>
    toRect(
      placement() ?? options.first?.(area.value, limits()) ?? firstPlacement(area.value),
      area.value,
      limits(),
    ),
  )
  /** The box while a drag is on its way. */
  const live = ref<Rect | null>(null)
  const rect = computed(() => live.value ?? base.value)
  /** The table's own edges; collapsed, its height is its title bar's. */
  const style = computed(() => ({
    left: `${rect.value.left}px`,
    top: `${rect.value.top}px`,
    width: `${rect.value.width}px`,
    height: collapsed.value ? undefined : `${rect.value.height}px`,
  }))

  let gesture: {
    kind: Gesture
    corner: Corner
    pointer: number
    x: number
    y: number
    start: Rect
  } | null = null

  /** A press on the title bar (`move`) or on a corner (`size`, from `corner`); a press on a button
   * is theirs. */
  function press(kind: Gesture, e: PointerEvent, corner: Corner = 'se') {
    const target = e.target as HTMLElement
    if (e.button !== 0 || target.closest('button')) return
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    gesture = { kind, corner, pointer: e.pointerId, x: e.clientX, y: e.clientY, start: rect.value }
  }
  function move(e: PointerEvent) {
    if (!gesture || e.pointerId !== gesture.pointer) return
    // The pointer is in screen px, the box in the zoomed page's.
    const dx = (e.clientX - gesture.x) / uiZoom.value
    const dy = (e.clientY - gesture.y) / uiZoom.value
    live.value =
      gesture.kind === 'move'
        ? dragged(gesture.start, dx, dy, area.value, collapsed.value, limits())
        : resized(gesture.start, dx, dy, area.value, limits(), gesture.corner)
  }
  /** Let go (or cancelled): the box is kept, once. */
  function end(e: PointerEvent) {
    if (!gesture || e.pointerId !== gesture.pointer) return
    const done = live.value
    gesture = null
    live.value = null
    if (done) place(toPlacement(done, area.value, collapsed.value))
  }

  /** The arrow: the table as its title bar alone, or open again, where it is. */
  function toggleCollapsed() {
    place(toPlacement(base.value, area.value, !collapsed.value))
  }

  return { rect, style, collapsed, press, move, end, toggleCollapsed }
}
