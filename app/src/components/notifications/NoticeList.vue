<script setup lang="ts">
// X03's list (Ridisegno 2 · 14, package SCHERMATE.md «13», frames a13-006 phone, a13-008 the
// desktop's Popover): the filter Tutte · Da fare · Non lette with their counts (a Segmented the
// whole width, `ed-seg__count`), then the groups «Oggi» and «Prima», each its label naming its
// rows (NoticeRow). The body of the bell's Popover (its direct children) and of the phone's page
// (`ed-notices`). Nothing at all: the illustrated empty state, no filters (a13-007, a13-017); a
// filter with nothing in it: its title alone (a13-012). The actions on the whole list (check-check, «…»)
// are the head's (NoticeActions).
// Controller: the Popover's / the page's nav scope; the chosen filter is the first focus.
import { useTemplateRef, watch } from 'vue'
import type { Notification } from '@/emu'
import { useI18n } from '@/i18n/typed'
import {
  EmptyState,
  EmptyStateShape,
  IlloScene,
  IlloSize,
} from '@/design-system/components/empty-state'
import { List } from '@/design-system/components/list'
import { FOCUSABLE } from '@/design-system/components/overlay'
import { Segmented, SegmentedItem } from '@/design-system/components/segmented'
import NoticeRow from './NoticeRow.vue'
import { NOTICE_ACTION_ICON, NOTICE_ICON } from './noticeIcons'
import type { NoticeAction, NoticeFilter } from './notifications'
import type { useNoticeRows } from './useNoticeRows'
import { NOTICE_EMPTY, NOTICE_EMPTY_ALL, NOTICE_FILTERS, NOTICE_GROUP_LABEL } from './variants'

const props = defineProps<{
  rows: ReturnType<typeof useNoticeRows>
  /** In the desktop's Popover: the empty state's illustration at its large size, not the page's. */
  popover?: boolean
}>()
const emit = defineEmits<{ away: [] }>()
const { t } = useI18n()

const FILTERS: NoticeFilter[] = ['all', 'todo', 'unread']
const groupId = (key: string) => `notices-${props.popover ? 'popover' : 'page'}-${key}`

async function act(n: Notification, action: NoticeAction) {
  if (await props.rows.act(n, action)) emit('away')
}
/** A row's action: its words, its icon, and for «Leggi» a name that says which version (a13-006:
 * «Leggi le novità di EmuDome 0.0.39»). */
const actionOf = (n: Notification, action: NoticeAction | null) =>
  action === null
    ? null
    : {
        label: t(`notifications.action.${action}`),
        icon: NOTICE_ACTION_ICON[action],
        name:
          action === 'readNews' && n.notice.kind === 'news'
            ? t('notifications.readNewsName', { version: n.notice.version })
            : undefined,
      }

// Removing a row (or marking it read under «Non lette», or its «Segna come letta» going) takes
// the focused control away: once the list has changed, the focus goes to the row now at that
// place, else the one before, else the chosen filter, else the empty state (focusAfter).
// A row marked read and still shown keeps its place, but its first control is then «Elimina»: the
// focus goes on to the next row (else stays on that row), so a second A never deletes.
let refocus: { box: Element; index: number; row: Element; read: boolean } | null = null
const filters = useTemplateRef<HTMLElement>('filters')
const empty = useTemplateRef<{ $el: HTMLElement }>('empty')
/** What holds the list: the Popover, or the phone's Notifiche page (`ed-notices`). */
const PANEL = '[role="dialog"], [data-slot="ed-notices"]'
function remember(read = false) {
  const row = document.activeElement?.closest('[data-slot="ed-item"]')
  const box = row?.closest(PANEL)
  refocus = row && box ? { box, index: rowsIn(box).indexOf(row), row, read } : null
}
/** The focus is on a control of the panel: not on the panel itself. */
const holdsFocus = (box: Element) =>
  document.activeElement !== box && box.contains(document.activeElement)
const rowsIn = (box: Element) => [...box.querySelectorAll('[data-slot="ed-item"]')]
watch(
  () => props.rows.sections.value,
  () => {
    if (!refocus) return
    const { box, index, row, read } = refocus
    refocus = null
    if (holdsFocus(box)) return
    const rows = rowsIn(box)
    if (read && rows[index] === row) {
      const next = rows[index + 1] ?? row
      return next.querySelector<HTMLElement>(FOCUSABLE)?.focus()
    }
    focusAfter(rows, index)
  },
  { flush: 'post' },
)
function focusAfter(rows: Element[], index: number) {
  const row = rows[index] ?? rows[index - 1]
  const to =
    row?.querySelector<HTMLElement>(FOCUSABLE) ??
    filters.value?.querySelector<HTMLElement>('[aria-checked="true"]') ??
    empty.value?.$el
  to?.focus()
}
/** The head (NoticeActions) thinned or emptied the list and its own control went: the nearest
 * control left, the last row's, else the chosen filter, else the empty state. */
function focusNearest() {
  const box = (filters.value ?? empty.value?.$el)?.closest(PANEL)
  const rows = box ? rowsIn(box) : []
  focusAfter(rows, rows.length - 1)
}
defineExpose({ focusNearest })

function markRead(n: Notification) {
  remember(true)
  void props.rows.open(n)
}
function remove(n: Notification) {
  remember()
  void props.rows.remove(n)
}
</script>

<template>
  <div v-if="rows.counts.value.all > 0" ref="filters" :class="NOTICE_FILTERS">
    <Segmented
      block
      fit
      :model-value="rows.filter.value"
      :label="t('notifications.filters')"
      @update:model-value="f => rows.setFilter(f as NoticeFilter)"
    >
      <SegmentedItem
        v-for="f in FILTERS"
        :key="f"
        :value="f"
        :count="rows.counts.value[f]"
        :data-nav-initial="f === rows.filter.value ? '' : undefined"
      >
        {{ t(`notifications.filter.${f}`) }}
      </SegmentedItem>
    </Segmented>
  </div>

  <template v-for="s in rows.sections.value" :key="s.key">
    <p :id="groupId(s.key)" data-slot="ed-group-label" :class="NOTICE_GROUP_LABEL">
      {{ t(`notifications.section.${s.key}`) }}
    </p>
    <List role="list" :aria-labelledby="groupId(s.key)">
      <NoticeRow
        v-for="r in s.rows"
        :key="r.n.id"
        :icon="NOTICE_ICON[r.view.icon]"
        :title="r.view.title"
        :text="r.text"
        :when="r.when"
        :unread="!r.n.read"
        :action="actionOf(r.n, r.action)"
        :busy="rows.acting.value.has(r.n.id)"
        @read="markRead(r.n)"
        @act="r.action && act(r.n, r.action)"
        @remove="remove(r.n)"
      />
    </List>
  </template>

  <EmptyState
    v-if="rows.counts.value.all === 0"
    ref="empty"
    tabindex="-1"
    :shape="EmptyStateShape.Compact"
    :illo="IlloScene.Notifications"
    :illo-size="popover ? IlloSize.Large : IlloSize.Xl"
    :title="t('notifications.empty.all')"
    :text="t('notifications.emptyText')"
    :class="NOTICE_EMPTY_ALL"
  />
  <EmptyState
    v-else-if="rows.sections.value.length === 0"
    ref="empty"
    tabindex="-1"
    :shape="EmptyStateShape.Compact"
    :title="t(`notifications.empty.${rows.filter.value}`)"
    :class="NOTICE_EMPTY"
  />
</template>
