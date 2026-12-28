<script setup lang="ts">
// «Continua a giocare»'s row of ContinueCards (Kit `ed-continues`), the most recent first: on the
// computer a carousel of equal cards, the next one cut at the window's edge, its arrows a
// ContinueNav in the block's head pointing at this row's `id` (Ridisegno 2 · 04); on the phone a
// row that scrolls sideways; in TV four columns.
import { CONTINUES } from './variants'
</script>

<template>
  <div data-slot="ed-continues" :class="CONTINUES"><slot /></div>
</template>
