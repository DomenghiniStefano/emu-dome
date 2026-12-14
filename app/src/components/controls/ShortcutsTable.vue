<script setup lang="ts">
// C01 «Scorciatoie da ricordare» on a computer: every shortcut as one table, an action per row,
// the keyboard's keys and the controller's combo in a column each, and «Modifica le scorciatoie»
// down to C03. A column's input that is not there still shows: this is where the keys are learnt.
import { useI18n } from '@/i18n/typed'
import { Pencil } from '@lucide/vue'
import { Button } from '@/design-system-legacy/components/button'
import { Card, CardVariant } from '@/design-system-legacy/components/card'
import { Kbd } from '@/design-system-legacy/components/kbd'
import { LabelledBlock } from '@/design-system-legacy/components/labelled-block'
import type { ShortcutTableRow } from './shortcutLines'

defineProps<{ rows: ShortcutTableRow[]; hint: string }>()
const emit = defineEmits<{ edit: [] }>()
const { t } = useI18n()
</script>

<template>
  <LabelledBlock :title="t('controls.overview.shortcuts')">
    <template #aside>
      <span class="text-legacy-caption-tall text-legacy-ink-muted">{{ hint }}</span>
    </template>
    <Card :variant="CardVariant.List">
      <div class="grid grid-cols-[minmax(0,1fr)_auto_auto]" role="table">
        <div
          role="row"
          class="col-span-3 grid min-h-legacy-control grid-cols-subgrid items-center gap-legacy-12 px-legacy-12 py-legacy-2 text-legacy-caption-tall text-legacy-ink-muted"
        >
          <span role="columnheader">{{ t('controls.overview.colAction') }}</span>
          <span role="columnheader" class="min-w-legacy-key-chip">{{
            t('controls.keyboard')
          }}</span>
          <span role="columnheader" class="min-w-legacy-key-chip">{{
            t('controls.overview.colController')
          }}</span>
        </div>
        <div
          v-for="r in rows"
          :key="r.key"
          role="row"
          class="col-span-3 grid min-h-legacy-control grid-cols-subgrid items-center gap-legacy-12 border-t border-legacy-line px-legacy-12 py-legacy-2"
        >
          <span role="cell">{{ r.name }}</span>
          <span role="cell" class="min-w-legacy-key-chip">
            <Kbd v-if="r.keyboard">{{ r.keyboard }}</Kbd>
            <span v-else class="text-legacy-ink-muted">{{ t('controls.none') }}</span>
          </span>
          <span role="cell" class="min-w-legacy-key-chip">
            <Kbd v-if="r.pad">{{ r.pad }}</Kbd>
            <span v-else class="text-legacy-ink-muted">{{ t('controls.none') }}</span>
          </span>
        </div>
      </div>
    </Card>
    <Button class="self-start" :icon="Pencil" @click="emit('edit')">
      {{ t('controls.overview.editShortcuts') }}
    </Button>
  </LabelledBlock>
</template>
