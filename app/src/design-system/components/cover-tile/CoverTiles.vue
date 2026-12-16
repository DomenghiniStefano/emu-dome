<script setup lang="ts">
// The Library's grid of CoverTiles (Kit `ed-tiles`): automatic columns of at least 152 · 104, seven
// in TV.
import { TILES } from './variants'
</script>

<template>
  <div data-slot="ed-tiles" :class="TILES"><slot /></div>
</template>
