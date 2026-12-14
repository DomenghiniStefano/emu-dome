<script setup lang="ts">
// X03 on the phone (#212, #386 mockup A): the bell opens this page in the shell's content, between
// the top bar and the tab bar. The way back first («Indietro»), then «Notifiche» with «Segna tutte
// come lette» (icon and words: a phone shows no tooltip), then the list (NoticeList, the same as
// the desktop's panel: filters, «Da fare», Oggi / Ieri / Prima, each row with its action and ×).
// An action that leads elsewhere closes the page.
// Controller: the shell's nav scope (`useNavSection`); the first row takes the focus (the way
// back when there is none), the d-pad steps through the list, which scrolls with the focus; B and
// Android's back close the page.
import { onMounted, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { CheckCheck, ChevronLeft } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Heading } from '@/design-system-legacy/components/heading'
import { focusInitial, useNavSection } from '@/nav'
import NoticeList from './NoticeList.vue'
import { useNoticeRows } from './useNoticeRows'

const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const rows = useNoticeRows()
const { unread } = rows

const root = ref<HTMLElement | null>(null)
useNavSection(root, {
  back: () => {
    emit('close')
    return true
  },
})
onMounted(() => {
  rows.refresh()
  if (root.value) focusInitial(root.value)
})
</script>

<template>
  <div ref="root" class="flex flex-col gap-legacy-8">
    <Button
      :variant="ButtonVariant.Text"
      :size="ButtonSize.Bare"
      class="self-start"
      :data-nav-initial="rows.sections.value.length === 0 ? '' : undefined"
      @click="emit('close')"
    >
      <ChevronLeft :size="16" :stroke-width="1.75" aria-hidden="true" />
      {{ t('notifications.back') }}
    </Button>

    <div class="flex items-center gap-legacy-8">
      <Heading class="flex-1">{{ t('notifications.title') }}</Heading>
      <Button
        :variant="ButtonVariant.Ghost"
        :size="ButtonSize.Small"
        :icon="CheckCheck"
        :disabled="unread === 0"
        @click="rows.markAllRead"
      >
        {{ t('notifications.markAll') }}
      </Button>
    </div>

    <NoticeList :rows="rows" initial @away="emit('close')" />
  </div>
</template>
