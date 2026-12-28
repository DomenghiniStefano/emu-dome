<script setup lang="ts">
// «Attività» (a10-012, a10-013), a page of Impostazioni › Cloud (CloudActivity).
import { useI18n } from '@/i18n/typed'
import SettingsSubpage from '@/components/saves/SettingsSubpage.vue'
import CloudActivity from './CloudActivity.vue'

const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
</script>

<template>
  <SettingsSubpage :title="t('cloud.page.activity')" @close="emit('close')">
    <CloudActivity />
  </SettingsSubpage>
</template>
