<script setup lang="ts">
// The feature components of this area on the Kit page, one section file each in this folder
// (KitSection with group KitGroup.Settings), listed here in the order they show. The setting
// rows reach the app's toasts (useToasts): the group gives them a list of their own, as App.vue
// does, which nothing shows.
import { createToasts, provideToasts } from '@/composables/useToasts'
// Ridisegno 24: the old row parts and scope bar are gone; the Kit's SettingRow and ScopeBar are on
// the new Kit page.
import PresetConfirmSection from './PresetConfirmSection.vue'
import SettingRowBlocksSection from './SettingRowBlocksSection.vue'

provideToasts(createToasts())
</script>

<template>
  <div class="flex flex-col gap-legacy-24">
    <SettingRowBlocksSection />
    <PresetConfirmSection />
  </div>
</template>
