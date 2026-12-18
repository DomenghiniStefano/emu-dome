<script setup lang="ts">
// The feature components of this area on the Kit page, one section file each in this folder
// (KitSection with group KitGroup.Library), listed here in the order they show.
import CoverChoicesSection from './CoverChoicesSection.vue'
import GameCoverSection from './GameCoverSection.vue'
</script>

<template>
  <div class="flex flex-col gap-legacy-16">
    <GameCoverSection />
    <CoverChoicesSection />
  </div>
</template>
