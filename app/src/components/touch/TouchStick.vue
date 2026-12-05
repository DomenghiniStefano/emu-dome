<script setup lang="ts">
// The 3DS Circle Pad drawn on screen (Trello #29): a ring with a knob that follows the finger;
// the knob's offset from the centre, -1..1 each way (y downwards), is the left stick. Let go, it
// springs back to the centre. Drawn by StickRing in the style's colours (skins.ts), the knob lit
// while moved. Not `interactive` (the C06 editor), it only draws.
import { ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import StickRing from './StickRing.vue'
import type { TouchSkin } from './skins'
import { stickAt } from './stick'

const props = defineProps<{ skin: TouchSkin; interactive: boolean }>()
const emit = defineEmits<{ move: [number, number] }>()
const { t } = useI18n()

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
    class="relative size-pad-stick touch-none rounded-full"
    role="group"
    :aria-label="t('touch.circlePad')"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
  >
    <StickRing :skin="skin" :at="at" />
  </div>
</template>
