<script setup lang="ts">
// The feature components of this area on the Kit page, one section file each in this folder
// (KitSection with group KitGroup.Game), listed here in the order they show: the quick menu's
// parts, what shows over the game, the TV shell's bars. Controls (Ridisegno 22), the game flow's
// Dialogs (Ridisegno 17), the HUD chip (Ridisegno 18) and the notification rows (Ridisegno 27) moved
// to the new design system: their sections went with their old components.
import PageRowSection from './PageRowSection.vue'
import QuickSavesSection from './QuickSavesSection.vue'
import SpeedPickerSection from './SpeedPickerSection.vue'
import TouchPadSection from './TouchPadSection.vue'
</script>

<template>
  <div class="flex flex-col gap-legacy-16">
    <QuickSavesSection />
    <SpeedPickerSection />
    <PageRowSection />
    <TouchPadSection />
  </div>
</template>
