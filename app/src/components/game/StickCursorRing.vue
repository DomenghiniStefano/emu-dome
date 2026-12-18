<script setup lang="ts">
// The stylus of the right stick over the DS touch screen: a small ring in the accent colour,
// filled while the stick's click touches the screen. A full-window layer, never interactive; the
// ring's place is Rust's (`cursorPlace`). Nothing is drawn while the stick is not the stylus.
import type { StickCursor } from '@/emu'
import { cursorPlace } from './stickCursor'

defineProps<{ cursor: StickCursor | null }>()
</script>

<template>
  <div v-if="cursor" class="pointer-events-none fixed inset-0 z-raised" aria-hidden="true">
    <!-- Pressed, the accent's container (opaque) where the old one had a see-through accent. -->
    <span
      :class="[
        'absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-strong border-solid border-accent-text',
        cursor.pressed && 'bg-accent-container',
      ]"
      :style="cursorPlace(cursor)"
    ></span>
  </div>
</template>
