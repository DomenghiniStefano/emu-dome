<script setup lang="ts">
// The touch d-pad (owner, 2026-11-22): the design system's cross (Kit «TouchControls»,
// `ed-pad__dpad`); a held direction lights its arm. The whole 116 square takes the touch and the
// direction follows the finger (dpad.ts): between two arms, both directions. Not `interactive`
// (the C06 editor), it only draws.
import { ref } from 'vue'
import type { Button as GameButton } from '@/emu'
import { dpadDirections } from '@/components/game/dpad'
import { PadDpad, type PadDirection } from '@/design-system/components/touch-controls'

const props = defineProps<{ interactive: boolean }>()
const emit = defineEmits<{ dirs: [GameButton[]] }>()

const DIRECTIONS: readonly GameButton[] = ['up', 'down', 'left', 'right']
const isDirection = (b: GameButton): b is PadDirection => DIRECTIONS.includes(b)

const pad = ref<{ $el: HTMLElement } | null>(null)
const held = ref<PadDirection[]>([])

function set(next: PadDirection[]) {
  held.value = next
  emit('dirs', next)
}

function move(e: PointerEvent) {
  const el = pad.value?.$el
  if (!props.interactive || !el || !el.hasPointerCapture(e.pointerId)) return
  const r = el.getBoundingClientRect()
  set(
    dpadDirections(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      ((e.clientY - r.top) / r.height) * 2 - 1,
    ).filter(isDirection),
  )
}

function down(e: PointerEvent) {
  if (!props.interactive) return
  pad.value?.$el.setPointerCapture(e.pointerId)
  move(e)
}

function up() {
  if (held.value.length > 0) set([])
}
</script>

<template>
  <PadDpad
    ref="pad"
    :held="held"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
  />
</template>
