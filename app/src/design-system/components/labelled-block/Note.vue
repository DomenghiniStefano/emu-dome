<script setup lang="ts">
// Ridisegno 2 · 03: a one-line notice in a page (`ed-note`, DS.md: the Cheats tab's «Un trucco può
// rovinare il salvataggio…»): its icon and the text, the caption in `ink-muted`; `warning`
// (`ed-note--warning`) the triangle in `warning`. `icon` another Lucide icon.
import type { Component } from 'vue'
import { computed } from 'vue'
import { Info, TriangleAlert } from '@lucide/vue'
import { NOTE, NOTE_ICON } from './variants'

const props = defineProps<{ warning?: boolean; icon?: Component }>()
const glyph = computed(() => props.icon ?? (props.warning ? TriangleAlert : Info))
</script>

<template>
  <p data-slot="ed-note" :data-warning="warning ? '' : undefined" :class="NOTE">
    <component
      :is="glyph"
      :data-warning="warning ? '' : undefined"
      :class="NOTE_ICON"
      aria-hidden="true"
    />
    <span><slot /></span>
  </p>
</template>
