<script setup lang="ts">
// «Dispositivi» (a10-010, a10-011), a page of Impostazioni › Cloud (CloudDevices).
import { useI18n } from '@/i18n/typed'
import SettingsSubpage from '@/components/saves/SettingsSubpage.vue'
import CloudDevices from './CloudDevices.vue'

const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
</script>

<template>
  <SettingsSubpage :title="t('cloud.page.devices')" @close="emit('close')">
    <CloudDevices />
  </SettingsSubpage>
</template>
