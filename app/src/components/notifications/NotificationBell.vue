<script setup lang="ts">
// X03 (mockup «Ricerca e notifiche», approved 2026-11-21): the top bar's bell with the unread
// count (accent badge). On the desktop and in TV mode it opens a thick glass panel under it:
// «Notifiche» with «Segna tutte come lette» (its icon alone, #104), then every notification,
// newest first (NoticeContent). A second press closes it (#212). On the phone it opens the
// notifications page instead (`page`, NotificationsPage, #212): a page reads and scrolls better
// there than a panel, and the bell is lit while it is open (`pageOpen`, aria-current). They
// stay until read: choosing one marks it read; a new version's «Novità» notice (#209) also closes the panel and opens Settings › Informazioni › Novità (the shell's
// jump). In game only the short toasts show (G13); the same events are found here afterwards.
// Controller: the panel is a Popover (its nav scope: d-pad through the items, A reads one, B
// closes); closing puts the focus back on the bell.
import { computed, nextTick, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Bell, CheckCheck } from '@lucide/vue'
import { Badge, BadgeSize, BadgeVariant } from '@/design-system/components/badge'
import { Button, ButtonSize, ButtonVariant } from '@/design-system/components/button'
import { Popover, PopoverContent, PopoverVariant } from '@/design-system/components/popover'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import type { NoticeGroup } from './notifications'
import NoticeContent from './NoticeContent.vue'
import { badgeText } from './notifications'
import { useNoticeRows } from './useNoticeRows'

defineProps<{
  /** The phone's notifications page is open (AppShell): the bell is where the user is. */
  pageOpen?: boolean
}>()
const emit = defineEmits<{ page: [] }>()
const { t } = useI18n()
const layout = useDeviceLayout()
const { rows, unread, markAllRead, refresh, choose } = useNoticeRows()

const open = ref(false)
const button = ref<InstanceType<typeof Button> | null>(null)
const buttonEl = computed(() => (button.value?.$el as HTMLElement | undefined) ?? null)
function close() {
  open.value = false
  void nextTick(() => buttonEl.value?.focus())
}

function toggle() {
  if (layout.touchDensity.value) return emit('page')
  if (open.value) return close()
  refresh()
  open.value = true
}
async function pick(g: NoticeGroup) {
  if (await choose(g)) open.value = false
}
</script>

<template>
  <Popover :open="open" @update:open="o => o || close()">
    <Button
      ref="button"
      :variant="ButtonVariant.BarIcon"
      :size="ButtonSize.Icon"
      :label="t('notifications.bell', { n: unread }, unread)"
      :aria-expanded="layout.touchDensity.value ? undefined : open"
      :aria-haspopup="layout.touchDensity.value ? undefined : 'dialog'"
      :aria-current="pageOpen ? 'page' : undefined"
      @click="toggle"
    >
      <Bell :size="20" :stroke-width="1.75" aria-hidden="true" />
      <Badge
        v-if="unread > 0"
        :variant="BadgeVariant.Count"
        :size="BadgeSize.Count"
        class="absolute top-3 right-3"
        aria-hidden="true"
      >
        {{ badgeText(unread) }}
      </Badge>
    </Button>
    <PopoverContent
      :anchor="buttonEl"
      :variant="PopoverVariant.Notifications"
      :aria-label="t('notifications.title')"
    >
      <div class="flex flex-none items-center gap-8 px-8 pt-4 pb-8">
        <span class="flex-1 text-heading">{{ t('notifications.title') }}</span>
        <Button
          :variant="ButtonVariant.Ghost"
          :size="ButtonSize.IconSmall"
          :icon="CheckCheck"
          :label="t('notifications.markAll')"
          :disabled="unread === 0"
          :data-nav-initial="rows.length === 0 ? '' : undefined"
          @click="markAllRead"
        />
      </div>
      <div v-if="rows.length" class="flex min-h-0 flex-col divide-y divide-line overflow-auto">
        <Button
          v-for="(r, i) in rows"
          :key="r.n.id"
          :variant="ButtonVariant.Result"
          :size="ButtonSize.Notice"
          :data-nav-initial="i === 0 ? '' : undefined"
          @click="pick(r.g)"
        >
          <NoticeContent :view="r.view" :read="r.g.read" :count="r.g.ids.length" :when="r.when" />
        </Button>
      </div>
      <div v-else class="px-8 pb-8 text-ink-muted">{{ t('notifications.empty') }}</div>
    </PopoverContent>
  </Popover>
</template>
