<script setup lang="ts">
// One step of an import (V05): its number (green once done), what it asks and what is chosen,
// and the step's button (the slot). On a touch screen the words keep `tile-min` before the button
// wraps under them, so neither is squeezed on a phone held upright (#127).
defineProps<{ n: number; title: string; detail: string; done: boolean }>()
</script>

<template>
  <div class="flex flex-wrap items-center gap-legacy-8">
    <span
      class="grid size-legacy-24 flex-none place-items-center rounded-full text-legacy-caption font-legacy-semibold"
      :class="
        done
          ? 'bg-legacy-success-soft text-legacy-success'
          : 'bg-legacy-surface-raised text-legacy-ink-muted'
      "
    >
      {{ n }}
    </span>
    <div class="min-w-legacy-0 flex-1 wrap-anywhere touch:basis-legacy-tile-min">
      <div class="font-legacy-medium">{{ title }}</div>
      <div class="text-legacy-caption text-legacy-ink-muted">{{ detail }}</div>
    </div>
    <slot />
  </div>
</template>
