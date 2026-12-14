<script setup lang="ts">
// The phone quick menu's notice («Salvato nello slot 1», «Caricato lo slot 2», each with its
// «Annulla»), drawn over the game just outside the panel's edge (Trello #395): above the sheet,
// left of the side panel. It is out of the panel's flow, so the panel's height and everything in
// it stay where they are when it comes and goes. It must sit in the panel (`absolute` ancestor).
defineProps<{
  /** The phone on its side: left of the panel, at its foot, instead of above the sheet. */
  side?: boolean
}>()
</script>

<template>
  <div
    :class="
      side
        ? 'absolute right-full bottom-legacy-12 w-legacy-side-panel max-w-full pr-legacy-8'
        : 'absolute inset-x-legacy-0 bottom-full px-legacy-12 pb-legacy-8'
    "
  >
    <div class="flex flex-col rounded-legacy-card legacy-glass-thick">
      <slot />
    </div>
  </div>
</template>
