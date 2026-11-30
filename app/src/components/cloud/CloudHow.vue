<script setup lang="ts">
// «Come funziona» (Trello #31), from the Cloud section's link: the five points of CloudHowPoints
// in a small dialog (B, Esc or «Chiudi» close it).
import { useI18n } from 'vue-i18n'
import { Button, ButtonSize } from '@/design-system/components/button'
import FlowDialog from '@/components/game/FlowDialog.vue'
import CloudHowPoints from './CloudHowPoints.vue'

const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
</script>

<template>
  <FlowDialog :title="t('cloud.links.howTitle')" escape-closes @back="emit('close')">
    <CloudHowPoints />
    <template #actions>
      <Button :size="ButtonSize.Medium" data-nav-initial @click="emit('close')">
        {{ t('cloud.links.close') }}
      </Button>
    </template>
  </FlowDialog>
</template>
