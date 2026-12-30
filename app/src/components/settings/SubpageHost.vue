<script setup lang="ts">
// #497's pages under Salvataggi and Cloud, in the page's place (their own head). The page stays
// mounted under them, hidden, so closing one puts the focus back on its row; a search hides the
// subpage without closing it.
import { computed, type Component } from 'vue'
import CloudActivityPage from '@/components/cloud/CloudActivityPage.vue'
import CloudDevicesPage from '@/components/cloud/CloudDevicesPage.vue'
import CloudGamesPage from '@/components/cloud/CloudGamesPage.vue'
import type { CloudPage } from '@/components/cloud/CloudSettingsPage.vue'
import CloudSyncPage from '@/components/cloud/CloudSyncPage.vue'
import AllSavesPage from '@/components/saves/AllSavesPage.vue'
import ImportSavePage from '@/components/saves/ImportSavePage.vue'
import { innerSlide } from '@/components/shell/pageMotion'
import type { GameId, LibraryGame } from '@/emu'
import { isCloudPage, type Subpage } from './settingsSubpages'

const props = defineProps<{
  subpage: Subpage | null
  /** A search is over it. */
  hidden: boolean
  oneColumn: boolean
  /** With «importSave»: the game the save is for. */
  saveGame: GameId | null
}>()
const emit = defineEmits<{
  close: []
  open: [Subpage]
  openDetails: [LibraryGame]
  openLibrary: []
}>()

const CLOUD_SUBPAGES: Record<CloudPage, Component> = {
  games: CloudGamesPage,
  sync: CloudSyncPage,
  devices: CloudDevicesPage,
  activity: CloudActivityPage,
}
const cloudSubpage = computed(() =>
  props.subpage && isCloudPage(props.subpage) ? CLOUD_SUBPAGES[props.subpage] : null,
)
</script>

<template>
  <Transition v-bind="innerSlide(oneColumn, true)">
    <AllSavesPage
      v-if="subpage === 'allSaves'"
      v-show="!hidden"
      @close="emit('close')"
      @open-details="g => emit('openDetails', g)"
      @open-library="emit('openLibrary')"
      @open-import="emit('open', 'importSave')"
    />
    <ImportSavePage
      v-else-if="subpage === 'importSave'"
      v-show="!hidden"
      :game="saveGame"
      @close="emit('close')"
    />
    <component
      :is="cloudSubpage"
      v-else-if="cloudSubpage"
      v-show="!hidden"
      @close="emit('close')"
    />
  </Transition>
</template>
