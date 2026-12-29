<script setup lang="ts">
// «Giochi su Google Drive» (a10-101, a10-102), a page of Impostazioni › Cloud: every game, here or
// on Drive (CloudGames), «Scegli la versione» asked from here too.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import SettingsSubpage from '@/components/saves/SettingsSubpage.vue'
import CloudGames from './CloudGames.vue'
import { cloud } from './cloudState'
import { useCloudSync } from './useCloudSync'

const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const sync = useCloudSync()
const read = computed(() => cloud.gamesLoaded || cloud.gamesError !== null)
</script>

<template>
  <SettingsSubpage :title="t('cloud.page.games')" :loaded="read" @close="emit('close')">
    <CloudGames :choosing="sync.choosingId.value" @choose="sync.choose" />
  </SettingsSubpage>
</template>
