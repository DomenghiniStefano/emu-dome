<script setup lang="ts">
// The phone quick menu's second level, «Altro» (owner, 2026-11-22): the pages (Salvataggi with the
// quick slot, Velocità with the speed in use, Schermi e immagine, Controlli) and the rarer
// actions, «Riavvia il gioco» last. «Chiudi il gioco» is in the first level's strip (Trello #121).
// The rows are phoneMenu.ts's; what each does is QuickMenu.vue's.
import { useI18n } from '@/i18n/typed'
import PageRow from './PageRow.vue'
import type { MoreId, MoreRow } from './phoneMenu'
import { openerMark } from './view'

defineProps<{
  rows: MoreRow[]
  /** The value a row shows before its chevron, by row. */
  values: Partial<Record<MoreId, string>>
}>()
const emit = defineEmits<{ run: [MoreRow, Event] }>()

const { t } = useI18n()
</script>

<template>
  <nav class="flex flex-col gap-legacy-2" :aria-label="t('qm.moreLabel')">
    <template v-for="(r, i) in rows" :key="r.id">
      <PageRow
        v-bind="{ ...openerMark(r.id), ...(i === 0 ? { 'data-sub-initial': '' } : {}) }"
        :icon="r.icon"
        :label="t(r.label)"
        :value="values[r.id]"
        :leads="r.page !== undefined"
        :pressed="r.pressed"
        :disabled="r.disabled"
        @click="emit('run', r, $event)"
      />
      <!-- The phone has no tooltip: the reason a row is disabled is written under it. -->
      <span v-if="r.disabled && r.why" class="text-legacy-caption text-legacy-ink-muted">{{
        t(r.why)
      }}</span>
    </template>
  </nav>
</template>
