<script setup lang="ts">
// The feature components of this area on the Kit page, one section file each in this folder
// (KitSection with group KitGroup.Game), listed here in the order they show: what shows over the
// game. Controls (Ridisegno 22), the game flow's Dialogs (Ridisegno 17), the HUD chip (Ridisegno 18),
// the notification rows (Ridisegno 27) and the toolbar's panels (Ridisegno 29) moved to the new
// design system: their sections went with their old components.
import TouchPadSection from './TouchPadSection.vue'
</script>

<template>
  <div class="flex flex-col gap-legacy-16">
    <TouchPadSection />
  </div>
</template>
