<script setup lang="ts">
// One banner over the library's grid (the scan running, what it added, a folder not reachable):
// the same edge, corners and room for all of them, neutral or warning. It wraps in a narrow
// window: what does not fit goes under, never squeezed into a column of letters.
defineProps<{ warning?: boolean }>()
</script>

<template>
  <div
    class="flex flex-wrap items-center gap-x-legacy-12 gap-y-legacy-6 rounded-legacy-card border px-legacy-10 py-legacy-6"
    :class="
      warning
        ? 'border-legacy-warning-edge bg-legacy-warning-tint'
        : 'border-legacy-line bg-legacy-surface'
    "
    role="status"
  >
    <slot />
  </div>
</template>
