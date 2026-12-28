// The phone's draggable sheet (`ed-dialog--drag`, DS.md §4 «Dialog» and «Motion»): its handle
// drags it up to its full height and back, or down and away (one of the safe exits). Let go, it
// settles (`ed-sheet-settle`) where `sheetStop` says: a fling of at least 0.5 px/ms goes on the
// way it was thrown; otherwise it closes past a quarter of its own height under its resting place,
// goes full above half way, else back to rest.
//
// While it is dragged or settles it is drawn at its full height moved down (`transform`, the only
// property the settle animates): at rest that shows exactly its resting height, so nothing jumps
// when the drag starts or ends.
import type { Ref } from 'vue'
import { computed, nextTick, ref } from 'vue'

/** The speed of a fling, px per ms (DS.md «Motion»: «lancio ≥ 0,5 px/ms»). */
export const FLING = 0.5
/** How much of the resting height under the resting place closes it (DS.md: «sotto la minima di ¼»). */
export const CLOSE_AT = 0.25

export const SheetStop = { Rest: 'rest', Full: 'full', Close: 'close' } as const
export type SheetStop = (typeof SheetStop)[keyof typeof SheetStop]

/**
 * Where a sheet let go at `y` settles. `y` is how far its top is under its full height's top: 0 is
 * full, `room` its resting place (the full height less the resting one), more is on the way out;
 * `rest` its resting height; `velocity` px/ms, positive downwards.
 */
export function sheetStop(y: number, room: number, rest: number, velocity: number): SheetStop {
  if (velocity >= FLING) return y > room ? SheetStop.Close : SheetStop.Rest
  if (velocity <= -FLING) return y < room ? SheetStop.Full : SheetStop.Rest
  if (y > room + rest * CLOSE_AT) return SheetStop.Close
  return room > 0 && y < room / 2 ? SheetStop.Full : SheetStop.Rest
}

/** The sheet's full height: its `max-height` (90 % of the window on the phone). */
function fullHeight(el: HTMLElement): number {
  const max = parseFloat(getComputedStyle(el).maxHeight)
  return Number.isFinite(max) && max > 0 ? max : window.innerHeight
}

/** Runs `then` once the settle's transition is over, at once when there is none (reduced motion). */
async function afterSettle(el: HTMLElement, then: () => void) {
  await nextTick()
  const takes = parseFloat(getComputedStyle(el).transitionDuration) || 0
  if (takes <= 0) return then()
  const done = (e: Event) => {
    if (e.target !== el) return
    el.removeEventListener('transitionend', done)
    then()
  }
  el.addEventListener('transitionend', done)
}

export function useSheetDrag(sheet: Readonly<Ref<HTMLElement | null>>, exit: () => void) {
  /** At its full height, at rest. */
  const full = ref(false)
  /** Its top under the full height's top while dragged or settling; null at rest. */
  const y = ref<number | null>(null)
  const height = ref(0)
  /** Let go: the settle's transition is on (never while the finger moves it). */
  const settling = ref(false)
  /** Dragged away: it is already off the screen, so it leaves with no exit animation. */
  const dropped = ref(false)
  let rest = 0

  const style = computed(() => {
    if (y.value !== null)
      return { height: `${height.value}px`, transform: `translateY(${y.value}px)` }
    return full.value ? { height: `${height.value}px` } : undefined
  })

  function start(down: PointerEvent) {
    const el = sheet.value
    if (!el || settling.value || dropped.value) return
    height.value = fullHeight(el)
    if (!full.value) rest = el.getBoundingClientRect().height
    const room = Math.max(0, height.value - rest)
    const from = full.value ? 0 : room
    y.value = from
    const target = down.currentTarget instanceof HTMLElement ? down.currentTarget : null
    target?.setPointerCapture?.(down.pointerId)
    // The last two positions, for the speed at the release.
    let last = { at: down.clientY, t: down.timeStamp }
    let before = last
    const move = (e: PointerEvent) => {
      before = last
      last = { at: e.clientY, t: e.timeStamp }
      y.value = Math.max(0, from + e.clientY - down.clientY)
    }
    const end = (e: PointerEvent) => {
      target?.removeEventListener('pointermove', move)
      target?.removeEventListener('pointerup', end)
      target?.removeEventListener('pointercancel', end)
      const dt = last.t - before.t
      const velocity = dt > 0 ? (last.at - before.at) / dt : 0
      // A cancelled pointer (the system took it) only puts it back.
      const stop =
        e.type !== 'pointerup'
          ? full.value
            ? SheetStop.Full
            : SheetStop.Rest
          : sheetStop(y.value ?? from, room, rest, velocity)
      settle(el, stop, room)
    }
    target?.addEventListener('pointermove', move)
    target?.addEventListener('pointerup', end)
    target?.addEventListener('pointercancel', end)
  }

  function settle(el: HTMLElement, stop: SheetStop, room: number) {
    settling.value = true
    y.value = stop === SheetStop.Full ? 0 : stop === SheetStop.Rest ? room : height.value
    void afterSettle(el, () => {
      settling.value = false
      // Gone off the screen: it stays there while the Dialog closes.
      if (stop === SheetStop.Close) {
        dropped.value = true
        exit()
        return
      }
      y.value = null
      full.value = stop === SheetStop.Full
    })
  }

  return { style, start, settling, dropped }
}
