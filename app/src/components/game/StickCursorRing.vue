<script setup lang="ts">
// The stylus of the right stick over the DS touch screen: a small ring in the accent colour,
// filled while the stick's click touches the screen. A full-window layer, never interactive; the
// ring's place is Rust's (`cursorPlace`). Nothing is drawn while the stick is not the stylus.
import type { StickCursor } from '@/emu'
import { cursorPlace } from './stickCursor'

defineProps<{ cursor: StickCursor | null }>()
</script>

<template>
  <div
    v-if="cursor"
    class="pointer-events-none fixed inset-legacy-0 z-legacy-raised"
    aria-hidden="true"
  >
    <span
      :class="[
        'absolute size-legacy-16 -translate-x-1/2 -translate-y-1/2 rounded-full border-legacy-strong border-legacy-accent-text',
        cursor.pressed && 'bg-legacy-accent-soft',
      ]"
      :style="cursorPlace(cursor)"
    ></span>
  </div>
</template>
