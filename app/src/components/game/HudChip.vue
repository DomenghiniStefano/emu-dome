<script setup lang="ts">
// One discreet indicator over the game (speed, pause, FPS): thick glass, never interactive.
</script>

<template>
  <div
    class="flex h-legacy-control-sm items-center rounded-legacy-card border border-legacy-line bg-legacy-glass-thick px-legacy-8 font-legacy-semibold"
  >
    <slot />
  </div>
</template>
