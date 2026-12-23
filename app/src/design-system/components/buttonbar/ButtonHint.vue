<script setup lang="ts">
// One hint of a ButtonBar: the key first (a Kbd, or two pressed together in a KbdRow; the d-pad a
// single Kbd with its `move-horizontal` / `move-vertical` glyph), then the words of what it does.
import { BUTTON_HINT } from './variants'
</script>

<template>
  <span data-slot="ed-hint" :class="BUTTON_HINT"><slot /></span>
</template>
