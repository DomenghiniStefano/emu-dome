<script setup lang="ts">
// X03 (#386, mockup A): the top bar's bell with the unread count (accent badge). On the desktop
// and in TV mode it opens a thick glass panel under it: «Notifiche» with «Segna tutte come lette»
// (its icon alone, #104), then the list (NoticeList: filters, «Da fare», Oggi / Ieri / Prima, each
// row with its action and ×). A second press closes it (#212). On the phone it opens the
// notifications page instead (`page`, NotificationsPage, #212), and the bell is lit while it is
// open (`pageOpen`, aria-current). An action that leads elsewhere («Mostra», «Leggi», the
// settings) closes the panel. In game the arriving ones show as one line (NoticeBanners).
// Controller: the panel is a Popover (its nav scope: d-pad through the rows, A on a row's words
// reads it, B closes); closing puts the focus back on the bell.
import { computed, nextTick, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Bell, CheckCheck } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Popover, PopoverContent, PopoverVariant } from '@/design-system-legacy/components/popover'
// Ridisegno 13: the bell itself is the new shell's (Kit «AppShell»: a Low Button with its Count,
// Small on the desktop, Medium on the phone); its panel stays the old one until its own card.
import {
  Button as ShellButton,
  ButtonEmphasis,
  ButtonSize as ShellButtonSize,
} from '@/design-system/components/button'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import NoticeList from './NoticeList.vue'
import { useNoticeRows } from './useNoticeRows'

defineProps<{
  /** The phone's notifications page is open (AppShell): the bell is where the user is. */
  pageOpen?: boolean
}>()
const emit = defineEmits<{ page: [] }>()
const { t } = useI18n()
const layout = useDeviceLayout()
const rows = useNoticeRows()
const { unread } = rows

const open = ref(false)
const button = ref<InstanceType<typeof ShellButton> | null>(null)
const buttonEl = computed(() => (button.value?.$el as HTMLElement | undefined) ?? null)
function close() {
  open.value = false
  void nextTick(() => buttonEl.value?.focus())
}

function toggle() {
  if (layout.touchDensity.value) return emit('page')
  if (open.value) return close()
  rows.refresh()
  open.value = true
}
</script>

<template>
  <Popover :open="open" @update:open="o => o || close()">
    <ShellButton
      ref="button"
      :emphasis="ButtonEmphasis.Low"
      :size="layout.touchDensity.value ? ShellButtonSize.Medium : ShellButtonSize.Small"
      :icon="Bell"
      :label="t('notifications.bell', { n: unread }, unread)"
      :count="unread > 0 ? unread : undefined"
      :aria-expanded="layout.touchDensity.value ? undefined : open"
      :aria-haspopup="layout.touchDensity.value ? undefined : 'dialog'"
      :aria-current="pageOpen ? 'page' : undefined"
      @click="toggle"
    />
    <PopoverContent
      :anchor="buttonEl"
      :variant="PopoverVariant.Notifications"
      :aria-label="t('notifications.title')"
    >
      <div class="flex flex-none items-center gap-legacy-8 px-legacy-8 pt-legacy-4 pb-legacy-8">
        <span class="flex-1 text-legacy-heading">{{ t('notifications.title') }}</span>
        <Button
          :variant="ButtonVariant.Ghost"
          :size="ButtonSize.IconSmall"
          :icon="CheckCheck"
          :label="t('notifications.markAll')"
          :disabled="unread === 0"
          :data-nav-initial="rows.sections.value.length === 0 ? '' : undefined"
          @click="rows.markAllRead"
        />
      </div>
      <NoticeList :rows="rows" initial class="px-legacy-4 pb-legacy-4" @away="open = false" />
    </PopoverContent>
  </Popover>
</template>
