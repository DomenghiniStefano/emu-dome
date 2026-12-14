<script setup lang="ts">
// «Versioni» (#102): what a row says about the library's tile: «In libreria» on the version it
// shows, «Mostra questa in libreria» on the others. Drawn twice by DetailsVersions (beside the
// row's buttons, or under its text on the phone upright, #239); the one that is not shown is
// display:none, so it takes no focus.
import { useI18n } from '@/i18n/typed'
import { Pin } from '@lucide/vue'
import { Badge, BadgeSize, BadgeVariant } from '@/design-system-legacy/components/badge'
import DetailsAction from './DetailsAction.vue'

defineProps<{ inLibrary: boolean }>()
const emit = defineEmits<{ pin: [] }>()

const { t } = useI18n()
</script>

<template>
  <Badge v-if="inLibrary" :variant="BadgeVariant.Success" :size="BadgeSize.Pill">
    {{ t('details.versions.inLibrary') }}
  </Badge>
  <DetailsAction v-else :icon="Pin" @click="emit('pin')">
    {{ t('details.versions.pin') }}
  </DetailsAction>
</template>
