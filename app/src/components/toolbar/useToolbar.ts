// The in-game toolbar's state (#245; ToolbarLayer creates one per game): the four settings it keeps
// per device (`pad.toolbar` when it shows, `pad.tbedge` the edge it sits on, `pad.tblock` whether it
// can be dragged, `pad.tbtools` the tools pinned on it), read when the game starts and written the
// moment the user changes one; and whether it is on screen. In `hover` mode it comes up when the
// pointer is within the strip along its edge or over it, goes 2 s after the pointer left both
// (never while it is dragged or one of its menus is open), and shows 2 s when the game starts.
import { computed, onMounted, onScopeDispose, ref, watch } from 'vue'
import { emu } from '@/emu'
import { report } from '@/lib/errors'
import { latest } from '@/lib/latest'
import { GLOBAL } from '@/lib/settingsModel'
import {
  DEFAULT_EDGE,
  DEFAULT_MODE,
  HIDE_AFTER_MS,
  SHOW_AT_START_MS,
  barShown,
  inStrip,
  isEdge,
  isMode,
  revealStep,
  type Edge,
  type Mode,
} from './toolbarGeometry'
import { pinnedFrom, withPinned, type ToolId } from './toolbarTools'

/** The tools pinned until the user chooses (the catalogue's default of `pad.tbtools`). */
const DEFAULT_PINS: readonly ToolId[] = [
  'keytable',
  'inputdisplay',
  'pause',
  'save',
  'load',
  'slots',
  'screenshot',
  'mute',
  'ff',
  'speed',
  'fullscreen',
  'menu',
]

export function useToolbar(active: () => boolean) {
  const mode = ref<Mode>(DEFAULT_MODE)
  const edge = ref<Edge>(DEFAULT_EDGE)
  const locked = ref(false)
  const pins = ref<ToolId[]>([...DEFAULT_PINS])
  /** Hover mode: the pointer brought it up (or the game just started). */
  const revealed = ref(false)
  /** Something keeps it up: a drag, the right-click menu, a panel, «Altro». */
  const held = ref(false)
  const overBar = ref(false)
  const shown = computed(() => active() && barShown(mode.value, revealed.value))

  // Rule 7: the settings of an older read are dropped if a newer change came meanwhile.
  const reads = latest()
  async function load() {
    const fresh = reads.next()
    try {
      const rows = await emu.settings.page('pad', GLOBAL)
      if (!fresh()) return
      const value = (key: string) => rows.find(r => r.key === key)?.value
      const m = value('pad.toolbar')
      const e = value('pad.tbedge')
      mode.value = isMode(m) ? m : DEFAULT_MODE
      edge.value = isEdge(e) ? e : DEFAULT_EDGE
      locked.value = value('pad.tblock') === true
      pins.value = pinnedFrom(value('pad.tbtools'), DEFAULT_PINS)
    } catch (e) {
      // The settings cannot be read: the defaults stay, the keys still work.
      if (fresh()) console.warn('toolbar: the settings could not be read', e)
    }
  }

  // ---- Changes the user makes: shown at once, written to this device ----
  function setMode(next: Mode) {
    mode.value = next
    reads.next()
    report(emu.settings.set('pad.toolbar', GLOBAL, next))
  }
  function setEdge(next: Edge) {
    edge.value = next
    reads.next()
    report(emu.settings.set('pad.tbedge', GLOBAL, next))
  }
  function setLocked(on: boolean) {
    locked.value = on
    reads.next()
    report(emu.settings.set('pad.tblock', GLOBAL, on))
  }
  function setPinned(id: ToolId, on: boolean) {
    pins.value = withPinned(pins.value, id, on)
    reads.next()
    report(emu.settings.set('pad.tbtools', GLOBAL, pins.value))
  }

  // ---- Hover ----
  let timer: ReturnType<typeof setTimeout> | null = null
  function clear() {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }
  function hideLater(ms = HIDE_AFTER_MS) {
    clear()
    timer = setTimeout(() => {
      timer = null
      if (!held.value && !overBar.value) revealed.value = false
    }, ms)
  }
  function follow(near: boolean) {
    const step = revealStep(near, overBar.value, held.value)
    if (step === 'show') {
      clear()
      revealed.value = true
    } else if (step === 'hide-later' && revealed.value && timer === null) hideLater()
  }
  function onMove(e: PointerEvent) {
    const window = { width: globalThis.innerWidth, height: globalThis.innerHeight }
    follow(inStrip({ x: e.clientX, y: e.clientY }, window, edge.value))
  }
  /** The pointer is over the bar (its enter and leave). */
  function setOver(on: boolean) {
    overBar.value = on
    if (on) follow(true)
    else follow(false)
  }
  /** A drag, a menu or a panel keeps the bar up while it lasts, and lets it go 2 s after. */
  function hold(on: boolean) {
    held.value = on
    if (on) {
      clear()
      revealed.value = true
    } else follow(false)
  }

  // The listener runs only while the bar can be brought up by the pointer.
  const hovering = computed(() => active() && mode.value === 'hover')
  watch(
    hovering,
    on => {
      if (on) window.addEventListener('pointermove', onMove)
      else {
        window.removeEventListener('pointermove', onMove)
        clear()
        revealed.value = false
      }
    },
    { immediate: true },
  )
  // The game starts: the bar shows for a moment, so the user learns it is there.
  onMounted(() => {
    void load().then(() => {
      if (mode.value !== 'hover') return
      revealed.value = true
      hideLater(SHOW_AT_START_MS)
    })
  })
  onScopeDispose(() => {
    window.removeEventListener('pointermove', onMove)
    clear()
  })

  return {
    mode,
    edge,
    locked,
    pins,
    shown,
    setMode,
    setEdge,
    setLocked,
    setPinned,
    setOver,
    hold,
  }
}

export type Toolbar = ReturnType<typeof useToolbar>
