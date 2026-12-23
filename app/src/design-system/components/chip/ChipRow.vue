<script setup lang="ts">
// A row of Chips (Kit `ed-chips`): it wraps on the desktop and in TV; on the phone it scrolls
// sideways and fades out on its right edge.
import { CHIPS } from './variants'
</script>

<template>
  <div data-slot="ed-chips" :class="CHIPS"><slot /></div>
</template>
