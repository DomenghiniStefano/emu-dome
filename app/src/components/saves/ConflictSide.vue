<script setup lang="ts">
// One side of a save conflict (V06): the last screen, the device («Più recente» on the newer
// one), when it was saved, the play time when known, the size, and «Tieni questa». The newer
// side's «Tieni questa» takes the focus first.
import { useI18n } from '@/i18n/typed'
import { Check } from '@lucide/vue'
import { playTimeLabel, saveWhenLabel, sizeLabel } from '@/i18n/labels'
import { Button } from '@/design-system-legacy/components/button'
import { Card, CardPad } from '@/design-system-legacy/components/card'
import type { ConflictVersion } from './conflict'
import SaveThumb from './SaveThumb.vue'
import { Badge } from '@/design-system-legacy/components/badge'

defineProps<{ version: ConflictVersion; newest: boolean }>()
const emit = defineEmits<{ keep: [] }>()

const { t } = useI18n()
</script>

<template>
  <Card :pad="CardPad.Snug" class="gap-legacy-8 text-legacy-ink">
    <SaveThumb :src="version.thumbUrl" class="aspect-3/2 rounded-legacy-control" />
    <div class="flex items-center gap-legacy-8 text-legacy-heading">
      <span>{{ version.device }}</span>
      <Badge v-if="newest">{{ t('saves.conflict.newest') }}</Badge>
    </div>
    <dl
      class="m-legacy-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-legacy-8 gap-y-legacy-2 text-legacy-caption text-legacy-ink-muted tabular-nums"
    >
      <dt>{{ t('saves.conflict.saved') }}</dt>
      <dd class="m-legacy-0 text-legacy-ink">{{ saveWhenLabel(version.savedAt) }}</dd>
      <template v-if="version.playTimeSecs !== null">
        <dt>{{ t('saves.conflict.playTime') }}</dt>
        <dd class="m-legacy-0 text-legacy-ink">{{ playTimeLabel(version.playTimeSecs, true) }}</dd>
      </template>
      <dt>{{ t('saves.conflict.size') }}</dt>
      <dd class="m-legacy-0 text-legacy-ink">{{ sizeLabel(version.size) }}</dd>
    </dl>
    <!-- at the bottom: both sides keep it on one line when one has a line less -->
    <Button
      class="mt-auto"
      :icon="Check"
      :data-nav-initial="newest ? '' : undefined"
      @click="emit('keep')"
    >
      {{ t('saves.conflict.keepThis') }}
    </Button>
  </Card>
</template>
