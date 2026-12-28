<script setup lang="ts">
// X03 (Ridisegno 27, frame r13-x03): the top bar's bell with the unread count (Kit «AppShell»: a
// Low Button with its Count, Small on the desktop, Medium on the phone). It opens the Kit's
// Popover: «Notifiche», the list (NoticeList: filters, «Da fare», Oggi / Ieri / Prima, each row
// with its action), «Segna tutte come lette» in its foot (unavailable with nothing unread, gone
// with nothing at all, r13-x03-p f2). On the desktop under the bell; on the phone the Popover
// turns into its sheet by itself (r13-x03-p). A second press closes it. An action that leads
// elsewhere («Mostra», «Leggi», the settings) closes it. In game the arriving ones show as the
// Snackbar (NoticeBanners).
// Controller: the Popover's (the sheet's) nav scope: d-pad through the controls, B closes, the
// focus goes back to the bell.
import { computed, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Bell, CheckCheck } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Popover, type PopoverAction } from '@/design-system/components/popover'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import NoticeList from './NoticeList.vue'
import { useNoticeRows } from './useNoticeRows'

const { t } = useI18n()
const layout = useDeviceLayout()
const rows = useNoticeRows()
const { unread } = rows

const open = ref(false)
// «5 minuti fa» is read once per opening.
watch(open, now => now && rows.refresh())

const markAll = computed<PopoverAction | undefined>(() =>
  rows.counts.value.all === 0
    ? undefined
    : {
        label: t('notifications.markAll'),
        icon: CheckCheck,
        disabled: unread.value === 0,
        note: t('notifications.allRead'),
        run: () => void rows.markAllRead(),
      },
)
</script>

<template>
  <Popover v-model:open="open" :title="t('notifications.title')" :action="markAll" notices>
    <template #trigger>
      <!-- no-action: the Popover's trigger, which opens it -->
      <Button
        :emphasis="ButtonEmphasis.Low"
        :size="layout.touchDensity.value ? ButtonSize.Medium : ButtonSize.Small"
        :icon="Bell"
        :label="t('notifications.bell', { n: unread }, unread)"
        :count="unread > 0 ? unread : undefined"
      />
    </template>
    <NoticeList :rows="rows" @away="open = false" />
  </Popover>
</template>
