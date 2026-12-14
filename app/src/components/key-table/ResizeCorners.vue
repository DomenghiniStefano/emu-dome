<script setup lang="ts">
// The four corners of a panel moved and resized like the key table (useKeyTableBox): a press on any
// of them resizes the box from there, the opposite corner staying where it is. The bottom-right one
// shows the resize mark; the others are only where the pointer turns into the resize arrows, the
// top ones small so the title bar's buttons stay whole.
import { MoveDiagonal2 } from '@lucide/vue'
import { CORNERS, type Corner } from './keyTableGeometry'

const emit = defineEmits<{
  press: [corner: Corner, e: PointerEvent]
  move: [e: PointerEvent]
  end: [e: PointerEvent]
}>()

const PLACE: Record<Corner, string> = {
  nw: 'top-legacy-0 left-legacy-0 size-legacy-8 cursor-nwse-resize',
  ne: 'top-legacy-0 right-legacy-0 size-legacy-8 cursor-nesw-resize',
  sw: 'bottom-legacy-0 left-legacy-0 size-legacy-20 cursor-nesw-resize',
  se: 'right-legacy-0 bottom-legacy-0 size-legacy-20 cursor-nwse-resize',
}
</script>

<template>
  <span
    v-for="corner in CORNERS"
    :key="corner"
    :data-corner="corner"
    class="absolute flex touch-none items-center justify-center"
    :class="PLACE[corner]"
    aria-hidden="true"
    @pointerdown.stop="e => emit('press', corner, e)"
    @pointermove.stop="e => emit('move', e)"
    @pointerup.stop="e => emit('end', e)"
    @pointercancel.stop="e => emit('end', e)"
  >
    <MoveDiagonal2
      v-if="corner === 'se'"
      class="text-legacy-ink-muted"
      :size="14"
      :stroke-width="1.75"
    />
  </span>
</template>
