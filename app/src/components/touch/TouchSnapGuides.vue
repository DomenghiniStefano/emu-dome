<script setup lang="ts">
// The alignment guides of the touch editor (Trello #415): while a dragged control is snapped, a
// thin line on each line it meets, from the control to what it aligns with. Not interactive.
// Ridisegno 20: no frame draws them (kept by the owner's decision); the editor's marks are the
// Kit's `focus-ring`, as the chosen element's ring and the resize square.
import type { SnapLine } from './snapAlign'

defineProps<{ lines: readonly SnapLine[] }>()

/** Where a line is: layout in px, the look is the classes. */
function place(l: SnapLine) {
  return l.axis === 'x'
    ? { left: `${l.at}px`, top: `${l.from}px`, height: `${l.to - l.from}px` }
    : { top: `${l.at}px`, left: `${l.from}px`, width: `${l.to - l.from}px` }
}
</script>

<template>
  <div
    v-for="l in lines"
    :key="l.axis"
    class="pointer-events-none absolute border-0 border-solid border-focus-ring"
    :class="l.axis === 'x' ? 'border-l' : 'border-t'"
    :style="place(l)"
    aria-hidden="true"
  ></div>
</template>
