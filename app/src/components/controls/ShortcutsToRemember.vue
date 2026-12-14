<script setup lang="ts">
// C01 «Scorciatoie da ricordare»: what to press for each shortcut, the hint beside the heading,
// and «Modifica le scorciatoie» down to C03.
import { useI18n } from '@/i18n/typed'
import { Pencil } from '@lucide/vue'
import { Button } from '@/design-system-legacy/components/button'
import { Card, CardVariant } from '@/design-system-legacy/components/card'
import type { RememberLine } from './shortcutLines'
import { Kbd } from '@/design-system-legacy/components/kbd'
import { LabelledBlock } from '@/design-system-legacy/components/labelled-block'

defineProps<{ lines: RememberLine[]; hint: string }>()
const emit = defineEmits<{ edit: [] }>()
const { t } = useI18n()
</script>

<template>
  <LabelledBlock :title="t('controls.overview.shortcuts')">
    <template #aside>
      <span class="text-legacy-caption-tall text-legacy-ink-muted">{{ hint }}</span>
    </template>
    <Card :variant="CardVariant.List">
      <div
        v-for="l in lines"
        :key="l.key"
        class="flex min-h-legacy-control items-center gap-legacy-8 border-legacy-line px-legacy-12 py-legacy-2 not-first:border-t"
      >
        <span class="min-w-legacy-key-chip flex-none">
          <Kbd>{{ l.chip }}</Kbd>
        </span>
        <span>{{ l.name }}</span>
      </div>
    </Card>
    <Button class="self-start" :icon="Pencil" @click="emit('edit')">
      {{ t('controls.overview.editShortcuts') }}
    </Button>
  </LabelledBlock>
</template>
