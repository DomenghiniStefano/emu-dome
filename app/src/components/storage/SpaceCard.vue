<script setup lang="ts">
// «Spazio»'s card on top (r12-t01 frames): «38,4 GB liberi» (only with the free room), «di 512 GB»
// (only with the disk's size) and «Quasi pieno» while the room is low (E13's threshold, Rust's
// `storage_status`); the disk's use as a meter named by the free room; under it the parts in
// words («Giochi 1,9 GB · Salvataggi rapidi 26 MB · Altro 1,9 GB · Altre app»). Without the disk's
// size neither the meter nor the other apps show.
import { computed, useId } from 'vue'
import { useI18n } from '@/i18n/typed'
import type { StorageBreakdown } from '@/emu'
import { Badge, BadgeTone } from '@/design-system/components/badge'
import { Card, CardText } from '@/design-system/components/card'
import { Progress } from '@/design-system/components/progress'
import { StatValue } from '@/design-system/components/stat-tile'
import { sizeLabel } from '@/i18n/labels'
import { barSlices, usedPercent } from './storage'
import { useStorageStatus } from './useStorageStatus'

const props = defineProps<{
  breakdown: StorageBreakdown
  /** The phone says «Altre app», a computer «Altri programmi». */
  phone: boolean
}>()
const { t } = useI18n()
const { status } = useStorageStatus()
const freeId = useId()
const partsId = useId()

const used = computed(() => usedPercent(props.breakdown))
const parts = computed(() =>
  barSlices(props.breakdown)
    .filter(s => s.part !== 'apps' || props.breakdown.total !== null)
    .map(s =>
      s.part !== 'apps'
        ? t(`storage.page.parts.${s.part}`, { size: sizeLabel(s.bytes) })
        : props.phone
          ? t('storage.page.parts.apps')
          : t('storage.page.parts.programs'),
    )
    .join(' · '),
)
</script>

<template>
  <Card as="section" :aria-label="t('storage.page.title')" class="gap-3">
    <div class="flex flex-col gap-1">
      <StatValue v-if="breakdown.free !== null" :id="freeId">
        {{ t('storage.page.free', { size: sizeLabel(breakdown.free) }) }}
      </StatValue>
      <div v-if="breakdown.total !== null || status?.low" class="flex flex-wrap items-center gap-2">
        <CardText v-if="breakdown.total !== null" as="span">
          {{ t('storage.page.of', { size: sizeLabel(breakdown.total) }) }}
        </CardText>
        <Badge v-if="status?.low" :tone="BadgeTone.Warning">
          {{ t('storage.page.almostFull') }}
        </Badge>
      </div>
    </div>
    <Progress
      v-if="used !== null"
      :value="used"
      :aria-labelledby="breakdown.free !== null ? freeId : undefined"
      :aria-describedby="partsId"
    />
    <CardText :id="partsId">{{ parts }}</CardText>
  </Card>
</template>
