<script setup lang="ts">
// A row of Chips (Kit `ed-chiprow` > `ed-chips`, Ridisegno 2 · 03): one line at every density,
// scrolling sideways only, fading at an edge only where it goes on. Actions about the chips («Ordina
// e filtra») go in the block's head, not here.
import { CHIP_ROW, CHIPS } from './variants'
</script>

<template>
  <div data-slot="ed-chiprow" :class="CHIP_ROW">
    <div data-slot="ed-chips" :class="CHIPS"><slot /></div>
  </div>
</template>
