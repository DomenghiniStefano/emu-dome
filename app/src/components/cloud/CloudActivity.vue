<script setup lang="ts">
// «Attività» (a10-012, a10-013): what the sync did, newest first, from the notification centre
// (cloudActivity.ts, over the centre's words, noticeView): its icon, what moved or what happened,
// about which game, and when; the time on the right on the desktop and in TV, after the line on
// the phone («oggi, 11:06»). Nothing here does anything: the notices' actions stay in the centre.
// In TV the rows take the focus: the controller reads down the page with it. With none yet, an
// empty state.
import { computed, type Component } from 'vue'
import { useI18n } from '@/i18n/typed'
import {
  CircleX,
  CloudOff,
  Download,
  MonitorSmartphone,
  RefreshCw,
  Settings,
  Split,
  Upload,
} from '@lucide/vue'
import type { Notification } from '@/emu'
import { CardText } from '@/design-system/components/card'
import { EmptyState, EmptyStateShape } from '@/design-system/components/empty-state'
import { List, ListItem } from '@/design-system/components/list'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'
import { noticeView, type NoticeIcon } from '@/components/notifications/notifications'
import { useNotifications } from '@/components/notifications/useNotifications'
import { whenLabel, whenMidLabel } from '@/i18n/labels'
import { activityText, cloudActivity } from './cloudActivity'

const i18n = useI18n()
const { t } = i18n
const { touchDensity } = useDeviceLayout()
const { all } = useNotifications()

const ICON: Partial<Record<NoticeIcon, Component>> = {
  sync: RefreshCw,
  cloudOff: CloudOff,
  versions: Split,
  devices: MonitorSmartphone,
  upload: Upload,
  download: Download,
  settings: Settings,
  failed: CircleX,
}

const rows = computed(() =>
  cloudActivity(all.value).map((n: Notification) => {
    const v = noticeView(n, i18n)
    const { title, sub } = activityText(n, v, i18n, !touchDensity.value)
    return {
      id: n.id,
      icon: ICON[v.icon],
      title,
      sub:
        touchDensity.value && sub
          ? t('cloud.activity.line', { text: sub, when: whenMidLabel(n.at) })
          : sub,
      when: whenLabel(n.at),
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
