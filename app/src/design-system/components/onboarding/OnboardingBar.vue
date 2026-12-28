<script setup lang="ts">
// The first run's bar (`ed-onb__bar`): Indietro, the progress (the presentation's dots, named; the
// setup's segments, hidden: the head says «Passo N di 3»), the welcome's corner. On the phone and on
// its side the bar is a grid of three: an empty start keeps the progress in the middle (a01-104).
import { ED_ONB_BAR, ED_ONB_CORNER, ED_ONB_DOTS, ED_ONB_SEGS } from './variants'

defineProps<{ show: boolean; marks: (string | undefined)[]; label?: string; grid?: boolean }>()
</script>

<template>
  <div :class="ED_ONB_BAR">
    <slot name="back"><span v-if="grid"></span></slot>
    <div v-if="show" :class="ED_ONB_DOTS" role="img" :aria-label="label">
      <i v-for="(m, i) in marks" :key="i" :class="m"></i>
    </div>
    <div v-else :class="ED_ONB_SEGS" aria-hidden="true">
      <i v-for="(m, i) in marks" :key="i" :class="m"></i>
    </div>
    <div v-if="$slots.corner" :class="ED_ONB_CORNER"><slot name="corner" /></div>
  </div>
</template>
