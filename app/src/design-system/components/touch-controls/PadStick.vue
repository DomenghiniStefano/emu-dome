<script setup lang="ts">
// The Circle Pad (Kit `.ed-pad__stick`), Nintendo 3DS: a ring and its knob. While `held` the knob
// fills and sits at `knob` (its offset from the centre in CSS px, worked out by the screen's touch
// handling). Hidden from a screen reader.
import { computed } from 'vue'
import { padKnobVariants, padStickVariants } from './variants'

const props = withDefaults(defineProps<{ held?: boolean; knob?: { x: number; y: number } }>(), {
  held: false,
  knob: undefined,
})
// A value that changes with every move: only a style can carry it.
const offset = computed(() =>
  props.knob ? { transform: `translate(${props.knob.x}px, ${props.knob.y}px)` } : undefined,
)
</script>

<template>
  <div
    data-slot="ed-pad__stick"
    :data-held="held || undefined"
    aria-hidden="true"
    :class="padStickVariants({ held })"
  >
    <span data-slot="ed-pad__knob" :class="padKnobVariants({ held })" :style="offset" />
  </div>
</template>
