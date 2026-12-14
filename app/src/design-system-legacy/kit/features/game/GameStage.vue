<script setup lang="ts">
// A stand-in for the game behind what shows over it (Kit page only): the cover colours as a
// picture, darkened by the paused game's scrim when the quick menu is open, so glass reads as it
// does in the app. With `panel`, the content sits in the quick menu's glass panel (the material
// and edge of quick-menu/panel.ts's Menu layout, without its centring). It holds `fixed`
// children (the HUD, the hint, the toasts) as their containing block.
withDefaults(defineProps<{ panel?: boolean; scrim?: boolean }>(), {
  panel: false,
  scrim: true,
})
</script>

<template>
  <div
    class="relative isolate flex w-full max-w-full overflow-hidden rounded-legacy-card bg-legacy-letterbox p-legacy-12 transform-gpu"
  >
    <div
      class="absolute inset-legacy-0 bg-linear-to-br from-legacy-cover-1 via-legacy-cover-3 to-legacy-cover-2"
    ></div>
    <div class="absolute top-legacy-16 right-legacy-24 size-legacy-48 bg-legacy-accent"></div>
    <div
      class="absolute bottom-legacy-24 left-legacy-32 h-legacy-16 w-legacy-panel bg-legacy-success"
    ></div>
    <div v-if="scrim" class="absolute inset-legacy-0 bg-legacy-game-scrim"></div>
    <div
      v-if="panel"
      class="relative mx-auto flex w-legacy-panel max-w-full flex-col gap-legacy-12 rounded-legacy-panel border border-legacy-line p-legacy-16 shadow-legacy-panel legacy-glass-thick-flat"
    >
      <slot />
    </div>
    <div v-else class="relative flex max-w-full">
      <slot />
    </div>
  </div>
</template>
