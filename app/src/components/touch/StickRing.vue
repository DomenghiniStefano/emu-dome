<script setup lang="ts">
// The ring and the knob of the Circle Pad drawn on screen (TouchStick) and of the circle under
// the finger on the touchpad (TouchpadLayer, #244): a ring with a knob `at` (x, y), each -1..1
// from the centre (y downwards), lit while moved, in the style's colours (skins.ts). It fills
// the box around it (spacing.css `pad-stick`, 104) and takes no touch.
import { computed } from 'vue'
import { SKIN_PART, type TouchSkin } from './skins'

const props = defineProps<{ skin: TouchSkin; at: readonly [number, number] }>()

/** In the box's CSS pixels: the ring, the knob (44 across) and how far its centre travels, the
 * ring's radius less its own. */
const BOX = 104
const EDGE = 1.5
const KNOB = 22
const TRAVEL = BOX / 2 - KNOB
const held = computed(() => props.at[0] !== 0 || props.at[1] !== 0)
const knob = computed(() => ({
  cx: BOX / 2 + props.at[0] * TRAVEL,
  cy: BOX / 2 + props.at[1] * TRAVEL,
}))
</script>

<template>
  <svg
    class="pointer-events-none absolute inset-legacy-0 size-full overflow-visible"
    :class="SKIN_PART[skin].base"
    :viewBox="`0 0 ${BOX} ${BOX}`"
    aria-hidden="true"
  >
    <circle :cx="BOX / 2" :cy="BOX / 2" :r="BOX / 2 - EDGE / 2" :stroke-width="EDGE" />
    <circle
      v-bind="knob"
      :r="KNOB - EDGE / 2"
      :stroke-width="EDGE"
      :class="held ? SKIN_PART[skin].held : ''"
    />
  </svg>
</template>
