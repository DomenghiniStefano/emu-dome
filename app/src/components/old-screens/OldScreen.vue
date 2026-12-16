<script setup lang="ts">
// The frame an old screen keeps inside the new shell (Ridisegno 13) until its own card redoes it
// (cards 15-27): the old shell's `<main>`, with the padding, the scrolling, the TV zoom and the
// entering motion the old screens were drawn for. The shell (components/shell, legacy-free) names
// no old token: they live here, and this file goes with the last old screen.
// - `flush`: no padding, no scrolling as a whole (each column scrolls on its own);
// - `tvZoom`: in TV, a screen with no TV layout of its own keeps the desk's, scaled up;
// - `tvEdge`: in TV, the TV's edge margin (a section's screen; a game's details reach the edge).
import { cn } from '@/design-system-legacy/lib/cn'

defineProps<{ flush: boolean; tvZoom: boolean; tvEdge: boolean }>()
</script>

<template>
  <!-- A screen coming in fades in with 4 px of rise (motion.css `enter-rise`); «Riduci le
       animazioni» cuts it to its last frame (styles.css). -->
  <div
    :class="
      cn(
        'flex min-h-legacy-0 min-w-legacy-0 flex-1 flex-col animate-[enter-rise_var(--transition-duration-legacy-fast)_var(--ease-legacy-out)]',
        flush ? 'overflow-hidden p-legacy-0' : 'overflow-auto p-legacy-16',
        tvZoom && 'tv:legacy-zoom-tv',
        tvEdge && 'tv:px-legacy-tv-page-x',
      )
    "
  >
    <slot />
  </div>
</template>
