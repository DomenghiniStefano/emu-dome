<script setup lang="ts">
// A 3DS stick drawn on screen (Trello #29), the Circle Pad or the C-stick: the design system's
// Circle Pad (Kit «TouchControls», `ed-pad__stick`), its knob following the finger; the knob's
// offset from the centre, -1..1 each way (y downwards), is the stick. Let go, it springs back to
// the centre. The C-stick carries its letter in the middle (not in the Kit: our second stick). Not
// `interactive` (the C06 editor), it only draws.
import { computed, ref } from 'vue'
import { PadStick } from '@/design-system/components/touch-controls'
import { knobAt, stickAt } from './stick'

const props = defineProps<{ interactive: boolean; mark?: string }>()
const emit = defineEmits<{ move: [number, number] }>()

const root = ref<HTMLElement | null>(null)
const at = ref<[number, number]>([0, 0])
const held = ref(false)
const knob = computed(() => knobAt(at.value))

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
  held.value = true
  move(e)
}

function up() {
  held.value = false
  at.value = [0, 0]
  emit('move', 0, 0)
}
</script>

<template>
  <div
    ref="root"
    class="relative touch-none rounded-full"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
  >
    <PadStick :held="held" :knob="knob" />
    <!-- Faded with its ring (PadStick's own opacity), as one control. -->
    <span
      v-if="mark"
      class="pointer-events-none absolute inset-0 grid place-items-center text-pad-face text-pad-ink"
      :class="held ? 'opacity-(--pk-opacity-held)' : 'opacity-(--pk-opacity)'"
      aria-hidden="true"
      >{{ mark }}</span
    >
  </div>
</template>
