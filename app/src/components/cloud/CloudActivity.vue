<script setup lang="ts">
// «Attività» (a10-012, a10-013): what the sync did, newest first, from the notification centre
// (cloudActivity.ts; the words are the centre's own, noticeView): its icon, what happened, about
// which game, and when; the time on the right on the desktop and in TV, after the line on the
// phone («oggi, 11:06»). Nothing here does anything: the notices' actions stay in the centre. In
// TV the rows take the focus: the controller reads down the page with it. With none yet, an empty
// state.
import { computed, type Component } from 'vue'
import { useI18n } from '@/i18n/typed'
import { CloudOff, MonitorSmartphone, RefreshCw, Split } from '@lucide/vue'
import type { Notification } from '@/emu'
import { CardText } from '@/design-system/components/card'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { List, ListItem } from '@/design-system/components/list'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'
import { noticeView, type NoticeIcon } from '@/components/notifications/notifications'
import { useNotifications } from '@/components/notifications/useNotifications'
import { whenLabel } from '@/i18n/labels'
import { midSentence } from './cloud'
import { cloudActivity } from './cloudActivity'

const i18n = useI18n()
const { t } = i18n
const { touchDensity } = useDeviceLayout()
const { list } = useNotifications()

const ICON: Partial<Record<NoticeIcon, Component>> = {
  sync: RefreshCw,
  cloudOff: CloudOff,
  versions: Split,
  devices: MonitorSmartphone,
}

const rows = computed(() =>
  cloudActivity(list.value).map((n: Notification) => {
    const v = noticeView(n, i18n)
    const when = whenLabel(n.at)
    return {
      id: n.id,
      icon: ICON[v.icon],
      title: v.gameTitle
        ? t('cloud.activity.about', { title: v.gameTitle, what: v.title })
        : v.title,
      sub: touchDensity.value
        ? t('cloud.activity.line', { text: v.text, when: midSentence(when, n.at) })
        : v.text,
      when,
    }
  }),
)
const focusRow = computed(() => (uiMode.tv ? { tabindex: 0, 'data-ring': 'inset' } : {}))
</script>

<template>
  <List v-if="rows.length">
    <ListItem
      v-for="r in rows"
      :key="r.id"
      v-bind="focusRow"
      as="div"
      :icon="r.icon"
      :title="r.title"
      :sub="r.sub"
    >
      <template v-if="!touchDensity" #trail>
        <CardText>{{ r.when }}</CardText>
      </template>
    </ListItem>
  </List>
  <EmptyState
    v-else
    :shape="EmptyStateShape.Compact"
    :title="t('cloud.activity.empty.title')"
    :text="t('cloud.activity.empty.text')"
  />
</template>
