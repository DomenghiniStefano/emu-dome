<script setup lang="ts">
// One optional import of S06: what it is, a line or two below, and its action at the end. On a
// touch screen the action goes under the words, so neither the words nor the button are squeezed
// on a phone held upright (#127).
defineProps<{ name: string }>()
</script>

<template>
  <div
    class="flex items-center gap-legacy-10 px-legacy-12 py-legacy-8 touch:flex-col touch:items-start touch:gap-legacy-8"
  >
    <div class="min-w-legacy-0 flex-1 touch:self-stretch">
      <div class="font-legacy-medium">{{ name }}</div>
      <slot />
    </div>
    <slot name="action" />
  </div>
</template>
