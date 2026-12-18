<script setup lang="ts">
// The feature components of this area on the Kit page, one section file each in this folder
// (KitSection with group KitGroup.Game), listed here in the order they show: the quick menu's
// parts, what shows over the game, the TV shell's bars. Controls moved to the new design system
// (Ridisegno 22): its sections went with its old components.
import FlowDialogSection from './FlowDialogSection.vue'
import HudChipSection from './HudChipSection.vue'
import NoticeRowSection from './NoticeRowSection.vue'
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
    <HudChipSection />
    <NoticeRowSection />
    <FlowDialogSection />
    <TouchPadSection />
  </div>
</template>
