<script setup lang="ts">
// X03's list (Ridisegno 27, frame r13-x03), the body of the bell's Popover (the phone's sheet):
// the filters Tutte / Da fare / Non lette with their counts, then the sections («Da fare» on top
// until each matter is settled, then Oggi, Ieri, Prima), each a group label and its rows
// (NoticeRow, a List) in a `section` named by it, «Da fare» with its count at the end of its
// label, and «Elimina le lette» and «Elimina tutte» (asked first, StorageConfirm) at the end. A filter with nothing in it says so
// (EmptyState compact, r13-x03-p f2).
// Controller: the Popover's (the sheet's) nav scope; the first row's first control takes the focus.
import { nextTick, ref, useTemplateRef, watch } from 'vue'
import { Trash2 } from '@lucide/vue'
import type { Notification } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { List } from '@/design-system/components/list'
import { FOCUSABLE } from '@/design-system/components/overlay'
import { GroupLabel } from '@/design-system/components/popover'
import StorageConfirm from '@/components/storage/StorageConfirm.vue'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import NoticeRow from './NoticeRow.vue'
import type { NoticeAction, NoticeFilter } from './notifications'
import type { useNoticeRows } from './useNoticeRows'
import {
  NOTICE_CLEAR,
  NOTICE_FILTERS,
  NOTICE_LIST,
  NOTICE_SECTION,
  NOTICE_SECTION_LABEL,
} from './variants'

const props = defineProps<{ rows: ReturnType<typeof useNoticeRows> }>()
const emit = defineEmits<{ away: [] }>()
const { t } = useI18n()

const FILTERS: NoticeFilter[] = ['all', 'todo', 'unread']

async function act(n: Notification, action: NoticeAction) {
  if (await props.rows.act(n, action)) emit('away')
}

// Removing a row (or marking it read under «Non lette», or its «Segna come letta» going) takes
// the focused control away: once the list has changed, the focus goes to the row now at that
// place, else the one before, else the filters (focusAfter: not the panel's first control, the
// phone sheet's hidden close button, which the sheet's trap answers with the sheet itself).
let refocus: { box: Element; index: number } | null = null
const filters = useTemplateRef<HTMLElement>('filters')
/** What holds the list: the Popover, or the phone's Notifiche page (`ed-notices`). */
const PANEL = '[role="dialog"], [data-slot="ed-notices"]'
function remember() {
  const row = document.activeElement?.closest('[data-slot="ed-item"]')
  const box = row?.closest(PANEL)
  refocus = row && box ? { box, index: rowsIn(box).indexOf(row) } : null
}
/** The panel (the Popover, the page) the pressed button is in: from the press, not the focus (a
 * click focuses no button on WebKitGTK). */
const panelOf = (e: Event) =>
  e.currentTarget instanceof Element ? e.currentTarget.closest(PANEL) : null
/** The focus is on a control of the panel: not on the panel itself, where the phone's sheet (a
 * trapped Dialog) puts it when its focused control goes. */
const holdsFocus = (box: Element) =>
  document.activeElement !== box && box.contains(document.activeElement)
const rowsIn = (box: Element) => [...box.querySelectorAll('[data-slot="ed-item"]')]
watch(
  () => props.rows.sections.value,
  () => {
    if (!refocus) return
    const { box, index } = refocus
    refocus = null
    if (holdsFocus(box)) return
    focusAfter(box, rowsIn(box), index)
  },
  { flush: 'post' },
)
function focusAfter(box: Element, rows: Element[], index: number) {
  const row = rows[index] ?? rows[index - 1]
  const to =
    row?.querySelector<HTMLElement>(FOCUSABLE) ??
    filters.value?.querySelector<HTMLElement>(FOCUSABLE) ??
    box.querySelector<HTMLElement>(FOCUSABLE)
  to?.focus()
}
function markRead(n: Notification) {
  remember()
  void props.rows.open(n)
}
function remove(n: Notification) {
  remember()
  void props.rows.remove(n)
}
/** «Elimina le lette» goes with the read ones: the focus goes to the nearest control left, the
 * last row's, else the panel's first (the filters). Read before the change (item 57). */
async function clearRead(e: Event) {
  const box = panelOf(e)
  await props.rows.clearRead()
  await nextTick()
  if (!box || holdsFocus(box)) return
  const rows = rowsIn(box)
  focusAfter(box, rows, rows.length - 1)
}

/** «Elimina tutte»: asked first; its button turns while the list is emptied. The focus then goes
 * to the filters, as after «Elimina le lette»: at once if the list is already empty
 * when the question closes, else once it empties (`notifications://changed` may come after the
 * answer: the sections' watch, as for a removed row). Cancelled, the Dialog gives it back. */
const askAll = ref(false)
const clearing = ref(false)
let clearBox: Element | null = null
let cleared = false
function askClearAll(e: Event) {
  clearBox = panelOf(e)
  cleared = false
  askAll.value = true
}
async function clearAll() {
  clearing.value = true
  try {
    await props.rows.clearAll()
    cleared = true
  } finally {
    clearing.value = false
    askAll.value = false
  }
}
function afterAsk() {
  const box = clearBox
  clearBox = null
  if (!cleared || !box?.isConnected) return
  // On «Elimina tutte» still there: wait for the list to empty. Else (gone, the focus on the panel
  // itself or nowhere): now.
  if (holdsFocus(box)) refocus = { box, index: 0 }
  else focusAfter(box, rowsIn(box), 0)
}
</script>

<template>
  <div ref="filters" :class="NOTICE_FILTERS">
    <Segmented
      :model-value="rows.filter.value"
      :label="t('notifications.filters')"
      @update:model-value="f => rows.setFilter(f as NoticeFilter)"
    >
      <SegmentedItem v-for="f in FILTERS" :key="f" :value="f">
        {{ t(`notifications.filter.${f}`, { n: rows.counts.value[f] }) }}
      </SegmentedItem>
    </Segmented>
  </div>

  <section
    v-for="(s, si) in rows.sections.value"
    :key="s.key"
    :aria-label="t(`notifications.section.${s.key}`)"
    :class="NOTICE_SECTION"
  >
    <GroupLabel :class="NOTICE_SECTION_LABEL"
      ><span>{{ t(`notifications.section.${s.key}`) }}</span
      ><span v-if="s.key === 'todo'">{{ s.rows.length }}</span></GroupLabel
    >
    <List :class="NOTICE_LIST">
      <NoticeRow
        v-for="(r, ri) in s.rows"
        :key="r.n.id"
        :n="r.n"
        :view="r.view"
        :when="r.when"
        :cover="r.cover"
        :action="r.action"
        :busy="rows.acting.value.has(r.n.id)"
        :first="si === 0 && ri === 0"
        @open="markRead(r.n)"
        @act="a => act(r.n, a)"
        @remove="remove(r.n)"
      />
    </List>
  </section>
  <EmptyState
    v-if="rows.sections.value.length === 0"
    :shape="EmptyStateShape.Compact"
    :title="t(`notifications.empty.${rows.filter.value}`)"
    :text="rows.filter.value === 'all' ? t('notifications.emptyText') : undefined"
  />

  <div v-if="rows.counts.value.all > 0" :class="NOTICE_CLEAR">
    <Button
      v-if="rows.hasRead.value"
      :emphasis="ButtonEmphasis.Low"
      :size="ButtonSize.Small"
      :icon="Trash2"
      @click="clearRead"
      >{{ t('notifications.clearRead') }}</Button
    >
    <Button
      :emphasis="ButtonEmphasis.Low"
      :size="ButtonSize.Small"
      :icon="Trash2"
      aria-haspopup="dialog"
      @click="askClearAll"
      >{{ t('notifications.clearAll') }}</Button
    >
  </div>
  <StorageConfirm
    v-model:open="askAll"
    :title="t('notifications.clearAllTitle')"
    :text="t('notifications.clearAllText')"
    :confirm="t('notifications.clearAll')"
    :icon="Trash2"
    :busy="clearing"
    @confirm="clearAll"
    @cancel="askAll = false"
    @closed="afterAsk"
  />
</template>
