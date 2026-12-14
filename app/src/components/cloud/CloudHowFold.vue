<script setup lang="ts">
// «Come funziona» on the Cloud section (#31, #190): one row under the saves' status, closed; a tap
// (A, Enter) opens the five points of CloudHowPoints under it and closes them again. Its row says
// which way it goes with its chevron.
import { ref, useId } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ChevronDown, ChevronUp } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Card, CardVariant } from '@/design-system-legacy/components/card'
import CloudHowPoints from './CloudHowPoints.vue'

const { t } = useI18n()
const open = ref(false)
const panel = useId()
</script>

<template>
  <Card class="flex-none" :variant="CardVariant.List">
    <Button
      :variant="ButtonVariant.LinkRow"
      :size="ButtonSize.LinkRow"
      :icon="open ? ChevronUp : ChevronDown"
      :aria-expanded="open"
      :aria-controls="panel"
      @click="open = !open"
    >
      {{ t('cloud.links.how') }}
    </Button>
    <div v-if="open" :id="panel" class="border-t border-legacy-line px-legacy-12 py-legacy-8">
      <CloudHowPoints />
    </div>
  </Card>
</template>
