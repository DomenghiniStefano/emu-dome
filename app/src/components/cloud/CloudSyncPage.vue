<script setup lang="ts">
// «Cosa sincronizzare» and «Quando» (a10-008, a10-009), a page of Impostazioni › Cloud: the sync's
// settings and EmuDome's folder on Drive (CloudWhat), with the folder question again from
// «Cambia».
import { ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import SettingsSubpage from '@/components/saves/SettingsSubpage.vue'
import CloudFolderDialog from './CloudFolderDialog.vue'
import CloudWhat from './CloudWhat.vue'
import { cloud } from './cloudState'

const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const changingFolder = ref(false)
// The folder's row draws at once, the settings' rows after their reads: the first focus waits for
// them, else it lands on «Rinomina» at the bottom.
const ready = ref(false)
</script>

<template>
  <SettingsSubpage :title="t('cloud.page.what')" :loaded="ready" @close="emit('close')">
    <CloudWhat
      v-if="cloud.status"
      :status="cloud.status"
      @change-folder="changingFolder = true"
      @ready="ready = true"
    />
    <CloudFolderDialog v-if="changingFolder" changing @close="changingFolder = false" />
  </SettingsSubpage>
</template>
