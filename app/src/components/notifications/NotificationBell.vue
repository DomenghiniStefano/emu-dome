<script setup lang="ts">
// X03 on the desktop (Ridisegno 2 · 14, frames a13-008, a13-015 … a13-017): the top bar's bell
// with the unread count (a Low Small Button with its badge), lit while open. It opens the
// notifications' Popover (`ed-popover--notices`, 400 wide) under it: «Notifiche», check-check and «…» in
// its head (NoticeActions), the list (NoticeList), no foot. A second press closes it; an action
// that leads elsewhere («Mostra», «Leggi», the settings) closes it. The phone has its Notifiche
// page instead, TV no notifications (the shell mounts the bell on the desktop only).
// Controller: the Popover's nav scope: the chosen filter first, B closes, the focus goes back to
// the bell.
import { ref, useTemplateRef, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Bell } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Popover } from '@/design-system/components/popover'
import NoticeActions from './NoticeActions.vue'
import NoticeList from './NoticeList.vue'
import { useNoticeRows } from './useNoticeRows'

const { t } = useI18n()
const rows = useNoticeRows()
const { unread } = rows

const open = ref(false)
// The groups and times are read once per opening.
watch(open, now => now && rows.refresh())
const list = useTemplateRef<InstanceType<typeof NoticeList>>('list')
</script>

<template>
  <Popover v-model:open="open" :title="t('notifications.title')" notices>
    <template #trigger>
      <!-- no-action: the Popover's trigger, which opens it -->
      <Button
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="Bell"
        :label="t('notifications.bell', { n: unread }, unread)"
        :count="unread > 0 ? unread : undefined"
      />
    </template>
    <template #acts>
      <NoticeActions :rows small @changed="list?.focusNearest()" />
    </template>
    <NoticeList ref="list" :rows popover @away="open = false" />
  </Popover>
</template>
