<script setup lang="ts">
// X03's list (#386, mockup A), the same in the bell's panel and on the phone's page: the filters
// Tutte / Da fare / Non lette with their counts, then the sections («Da fare» on top until each
// matter is settled, then Oggi, Ieri, Prima), each a heading and its rows (NoticeRow), and
// «Elimina le lette» at the end. A filter with nothing in it says so.
// Controller: the parent's nav scope; the first row's words take the focus (`initial`).
import { BellOff, Trash2 } from '@lucide/vue'
import type { Notification } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { EmptyState } from '@/design-system-legacy/components/empty-state'
import {
  Segmented,
  SegmentedItem,
  SegmentedVariant,
} from '@/design-system-legacy/components/segmented'
import NoticeRow from './NoticeRow.vue'
import type { NoticeAction, NoticeFilter } from './notifications'
import type { useNoticeRows } from './useNoticeRows'

const props = defineProps<{
  rows: ReturnType<typeof useNoticeRows>
  /** The first row takes the controller's focus when the list opens. */
  initial?: boolean
}>()
const emit = defineEmits<{ away: [] }>()
const { t } = useI18n()

const FILTERS: NoticeFilter[] = ['all', 'todo', 'unread']

async function act(n: Notification, action: NoticeAction) {
  if (await props.rows.act(n, action)) emit('away')
}
</script>

<template>
  <div class="flex min-h-legacy-0 flex-col gap-legacy-8">
    <Segmented
      :model-value="rows.filter.value"
      :variant="SegmentedVariant.Stacked"
      class="self-start"
      :aria-label="t('notifications.filters')"
      @update:model-value="f => rows.setFilter(f as NoticeFilter)"
    >
      <SegmentedItem v-for="f in FILTERS" :key="f" :value="f">
        {{ t(`notifications.filter.${f}`, { n: rows.counts.value[f] }) }}
      </SegmentedItem>
    </Segmented>

    <div
      v-if="rows.sections.value.length"
      class="flex min-h-legacy-0 flex-col gap-legacy-2 overflow-auto"
    >
      <section
        v-for="(s, si) in rows.sections.value"
        :key="s.key"
        class="flex flex-col gap-legacy-2"
        :aria-label="t(`notifications.section.${s.key}`)"
      >
        <h3
          class="flex items-center justify-between px-legacy-12 pt-legacy-10 pb-legacy-4 text-legacy-overline text-legacy-ink-faint"
        >
          <span>{{ t(`notifications.section.${s.key}`) }}</span>
          <span v-if="s.key === 'todo'" class="text-legacy-caption text-legacy-ink-muted">{{
            s.rows.length
          }}</span>
        </h3>
        <NoticeRow
          v-for="(r, ri) in s.rows"
          :key="r.n.id"
          :n="r.n"
          :view="r.view"
          :when="r.when"
          :cover="r.cover"
          :action="r.action"
          :busy="rows.acting.value.has(r.n.id)"
          :first="initial && si === 0 && ri === 0"
          @open="rows.open(r.n)"
          @act="a => act(r.n, a)"
          @remove="rows.remove(r.n)"
        />
      </section>
    </div>
    <EmptyState v-else :icon="BellOff" :title="t(`notifications.empty.${rows.filter.value}`)" />

    <Button
      v-if="rows.hasRead.value"
      :variant="ButtonVariant.Ghost"
      :size="ButtonSize.Small"
      class="self-start"
      :icon="Trash2"
      @click="rows.clearRead"
    >
      {{ t('notifications.clearRead') }}
    </Button>
  </div>
</template>
