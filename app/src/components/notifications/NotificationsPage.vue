<script setup lang="ts">
// X03 on the phone (package SCHERMATE.md «00», «13»: a root of the Navigation, `a13-006`): the
// Notifiche section, its title in the shell's bar, no way back (Back goes to the Library). Its
// body is the notification centre's list as the bell's Popover shows it (NoticeList); «Segna tutte
// come lette» is the page's action in the bar while something is unread. The redesigned list
// (`ed-item--notice`, the head's ✓✓ and «…») is card #500's.
import { CheckCheck } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { report } from '@/lib/errors'
import { SectionPage } from '@/design-system/components/section-page'
import { usePageAction } from '@/components/shell/usePageAction'
import NoticeList from './NoticeList.vue'
import { useNoticeRows } from './useNoticeRows'
import { NOTICE_PAGE } from './variants'

const { t } = useI18n()
const rows = useNoticeRows()

usePageAction(() =>
  rows.unread.value > 0
    ? {
        icon: CheckCheck,
        label: t('notifications.markAll'),
        run: () => report(rows.markAllRead()),
      }
    : null,
)
</script>

<template>
  <SectionPage :title="t('notifications.title')">
    <div data-slot="ed-notices" :class="NOTICE_PAGE">
      <NoticeList :rows="rows" />
    </div>
  </SectionPage>
</template>
