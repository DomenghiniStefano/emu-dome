<script setup lang="ts">
// The in-game save's backups (V02), newest first: when, why it was made, «Ripristina» (icon +
// words, #104 / #228: a risky action keeps its words).
import { useI18n } from '@/i18n/typed'
import { ArchiveRestore } from '@lucide/vue'
import type { SaveBackup } from '@/emu'
import { saveWhenLabel } from '@/i18n/labels'
import { Button, ButtonSize } from '@/design-system-legacy/components/button'
import { Card, CardVariant } from '@/design-system-legacy/components/card'
import RowColumns from '@/components/settings/RowColumns.vue'

// `restoring`: the backup being restored, its button turns.
defineProps<{ backups: SaveBackup[]; restoring?: string | null }>()
const emit = defineEmits<{ restore: [name: string] }>()

const { t } = useI18n()
</script>

<template>
  <Card :variant="CardVariant.List">
    <RowColumns>
      <div
        v-for="b in backups"
        :key="b.name"
        class="flex items-center gap-legacy-8 px-legacy-12 py-legacy-6 not-first:border-t not-first:border-legacy-line"
      >
        <span class="min-w-legacy-0 flex-1 tabular-nums">{{ saveWhenLabel(b.at) }}</span>
        <span class="text-legacy-caption text-legacy-ink-muted">{{
          t(`saves.reason.${b.reason}`)
        }}</span>
        <Button
          :size="ButtonSize.RowTool"
          :icon="ArchiveRestore"
          :loading="restoring === b.name"
          @click="emit('restore', b.name)"
        >
          {{ t('saves.restore') }}
        </Button>
      </div>
    </RowColumns>
  </Card>
</template>
