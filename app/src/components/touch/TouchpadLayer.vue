<script setup lang="ts">
// The touchpad over the game (Trello #244): the parts of the screen in `regions` take a finger as
// a relative stick. Invisible at rest; while a finger is down, the controls' Circle Pad (Kit
// «TouchControls», held) sits where it landed, its knob leaning the way the finger went. The pad's finger
// is its own: fingers on the drawn buttons play on. A direction goes out as d-pad buttons
// (`dirs`) or, for a console with an analog stick, as the stick (`stick`); lifting the finger,
// or the pad going away, lets go of both. The maths is touchpad.ts's (pure, tested).
// TouchLayer draws it under the controls, so a control on the pad's part still takes its touch.
import { computed, onBeforeUnmount, ref } from 'vue'
import type { Button } from '@/emu'
import { PadStick, TouchPad } from '@/design-system/components/touch-controls'
import { PAD_STYLE, type TouchSkin } from './skins'
import { knobAt } from './stick'
import type { Area, Rect } from './touchLayout'
import {
  createPadGesture,
  NO_LEAN,
  type Lean,
  type PadMode,
  type PadOutput,
  type Point,
} from './touchpad'

const props = defineProps<{
  regions: Rect[]
  /** The window the regions are in. */
  area: Area
  mode: PadMode
  skin: TouchSkin
  /** `touch.topac`, per cent. */
  opacity: number
}>()
const emit = defineEmits<{
  dirs: [Button[]]
  stick: [number, number]
}>()

const gesture = createPadGesture(props.mode)
const landing = ref<Point | null>(null)
const lean = ref<Lean>(NO_LEAN)

function sync() {
  landing.value = gesture.landing
  lean.value = gesture.lean
}

function send(out: PadOutput) {
  if (props.mode === 'dpad') emit('dirs', out.dirs)
  else emit('stick', out.stick[0], out.stick[1])
}

const at = (e: PointerEvent): Point => ({ x: e.clientX, y: e.clientY })

function down(e: PointerEvent) {
  if (!gesture.begin(e.pointerId, at(e))) return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  sync()
}
function move(e: PointerEvent) {
  const out = gesture.move(e.pointerId, at(e))
  if (!out) return
  send(out)
  sync()
}
function up(e: PointerEvent) {
  const out = gesture.end(e.pointerId)
  if (!out) return
  send(out)
  sync()
}
// The pad going away with a finger on it (the menu, a controller): everything let go.
onBeforeUnmount(() => {
  const pointer = gesture.pointer
  const out = pointer === null ? null : gesture.end(pointer)
  if (out) send(out)
})

const percent = (v: number, whole: number) => `${whole > 0 ? (v / whole) * 100 : 0}%`
const boxes = computed(() =>
  props.regions.map(r => ({
    left: percent(r.left, props.area.width),
    top: percent(r.top, props.area.height),
    width: percent(r.right - r.left, props.area.width),
    height: percent(r.bottom - r.top, props.area.height),
  })),
)
const ring = computed(() => {
  const p = landing.value
  if (!p) return null
  return {
    left: percent(p.x, props.area.width),
    top: percent(p.y, props.area.height),
    transform: 'translate(-50%, -50%)',
  }
})
const fade = computed(() => ({ opacity: props.opacity / 100 }))
/** The knob leans the way the finger went. */
const knob = computed(() => knobAt(lean.value))
</script>

<template>
  <div
    v-for="(box, i) in boxes"
    :key="i"
    data-touchpad
    class="pointer-events-auto absolute touch-none"
    :style="box"
    aria-hidden="true"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
  />
  <!-- The ring under the finger: the controls' Circle Pad, held, in their style and fade. -->
  <div v-if="ring" data-touchpad-ring class="pointer-events-none absolute" :style="ring">
    <TouchPad :pad-style="PAD_STYLE[skin]" :style="fade">
      <PadStick held :knob="knob" />
    </TouchPad>
  </div>
</template>
