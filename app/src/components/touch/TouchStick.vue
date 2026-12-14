<script setup lang="ts">
// A 3DS stick drawn on screen (Trello #29), the Circle Pad or the C-stick: a ring with a knob that
// follows the finger; the knob's offset from the centre, -1..1 each way (y downwards), is the stick. Let go, it
// springs back to the centre. Drawn by StickRing in the style's colours (skins.ts), the knob lit
// while moved. Not `interactive` (the C06 editor), it only draws.
import { ref } from 'vue'
import StickRing from './StickRing.vue'
import type { TouchSkin } from './skins'
import { stickAt } from './stick'

const props = defineProps<{ skin: TouchSkin; interactive: boolean; label: string; mark?: string }>()
const emit = defineEmits<{ move: [number, number] }>()

const root = ref<HTMLElement | null>(null)
const at = ref<[number, number]>([0, 0])

function move(e: PointerEvent) {
  const el = root.value
  if (!props.interactive || !el || !el.hasPointerCapture(e.pointerId)) return
  const r = el.getBoundingClientRect()
  at.value = stickAt(
    ((e.clientX - r.left) / r.width) * 2 - 1,
    ((e.clientY - r.top) / r.height) * 2 - 1,
  )
  emit('move', at.value[0], at.value[1])
}

function down(e: PointerEvent) {
  if (!props.interactive) return
  root.value?.setPointerCapture(e.pointerId)
  move(e)
}

function up() {
  at.value = [0, 0]
  emit('move', 0, 0)
}
</script>

<template>
  <div
    ref="root"
    class="relative size-legacy-pad-stick touch-none rounded-full"
    role="group"
    :aria-label="label"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
  >
    <StickRing :skin="skin" :at="at" />
    <!-- The C-stick's letter, in the buttons' letter style, in the ring's centre. -->
    <span
      v-if="mark"
      class="pointer-events-none absolute inset-legacy-0 flex items-center justify-center text-legacy-pad-face text-legacy-pad-ink"
      aria-hidden="true"
      >{{ mark }}</span
    >
  </div>
</template>
