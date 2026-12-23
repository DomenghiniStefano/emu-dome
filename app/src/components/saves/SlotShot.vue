<script setup lang="ts">
// A slot's picture in its details (V03): the SlotTile's frame (`ed-slot__shot`: 3:2, radius 8, on
// `letterbox`), the whole game screen with black bands where its shape differs; without one the
// `save` glyph on the ink's veil, as the SlotTile draws it.
import { Save } from '@lucide/vue'

defineProps<{ src: string | null }>()
</script>

<template>
  <span
    data-slot="ed-slot__shot"
    class="relative grid aspect-3/2 place-items-center overflow-hidden rounded-sm text-ink-faint"
    :class="src ? 'bg-letterbox' : 'bg-ink-veil-low'"
    aria-hidden="true"
  >
    <img v-if="src" :src="src" alt="" class="absolute inset-0 size-full object-contain" />
    <Save v-else class="icon size-(--d-icon)" />
  </span>
</template>
