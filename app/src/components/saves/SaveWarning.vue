<script setup lang="ts">
// A warning about a save, on the warning's soft fill with its triangle (E04: the in-game save
// set aside; V05: an import replaces the in-game save). The sentence is the slot.
import { TriangleAlert } from '@lucide/vue'
</script>

<template>
  <div
    class="flex gap-legacy-8 rounded-legacy-card bg-legacy-warning-soft px-legacy-12 py-legacy-8 text-legacy-caption"
  >
    <TriangleAlert
      class="flex-none text-legacy-warning"
      :size="16"
      :stroke-width="1.75"
      aria-hidden="true"
    />
    <span><slot /></span>
  </div>
</template>
