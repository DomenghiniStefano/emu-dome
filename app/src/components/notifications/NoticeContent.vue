<script setup lang="ts">
// One notification's content inside its row's button (X03), the same on the bell's panel and on
// the phone's page (#212): a coloured dot by kind, the title (semibold while unread), its second
// line, and when it happened.
import type { NoticeView } from './notifications'
import { NoticeTone } from './notifications'
import { useI18n } from '@/i18n/typed'
import { cn } from '@/design-system/lib/cn'

defineProps<{ view: NoticeView; read: boolean; when: string; count?: number }>()
const { t } = useI18n()

const DOT: Record<NoticeTone, string> = {
  [NoticeTone.Success]: 'bg-success',
  [NoticeTone.Warning]: 'bg-warning',
  [NoticeTone.Accent]: 'bg-accent',
  [NoticeTone.Faint]: 'bg-ink-faint',
}
</script>

<template>
  <span :class="cn('mt-5 size-8 flex-none rounded-full', DOT[view.tone])"></span>
  <span class="flex min-w-0 flex-1 flex-col gap-2">
    <span :class="read ? 'font-medium' : 'font-semibold'">
      {{ view.title }}
      <span v-if="count && count > 1" class="font-medium text-ink-muted">
        {{ t('notifications.count', { n: count }) }}
      </span>
    </span>
    <span class="text-caption text-ink-muted">{{ view.sub }}</span>
  </span>
  <span class="flex-none text-caption whitespace-nowrap text-ink-muted">{{ when }}</span>
</template>
