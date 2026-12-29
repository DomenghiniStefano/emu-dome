<script setup lang="ts">
// Ridisegno 2 · 03 (`ed-item--notice`, DS.md «Centro notifiche»): one notification in a list (the
// page `ed-notices` and the computer's Popover, smaller there): the type's icon in a round head
// (`icon`), the title up to two lines, the text up to two, the time on its own line. Unread
// (`unread`, `is-unread`): the accent's dot on the head, the title at 600, «Da leggere ·» before the
// time for a screen reader, and check «Segna come letta» before × «Elimina», which is always last. Its
// actions («Leggi», Medium small) go in the default slot (`ed-notice__actions`). The row does
// nothing itself: its buttons are the stops.
import type { Component } from 'vue'
import { computed } from 'vue'
import { Check, X } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { cn } from '@/design-system/lib/cn'
import { useDsTexts } from '@/design-system/lib/texts'
import {
  NOTICE_ACTIONS,
  NOTICE_BODY,
  NOTICE_DOT,
  NOTICE_ITEM,
  NOTICE_LEAD,
  NOTICE_LEAD_ICON,
  NOTICE_READ,
  NOTICE_TEXT,
  NOTICE_TIME,
  NOTICE_TITLE,
  NOTICE_TRAIL,
  NOTICE_SR,
  NOTICE_TRAIL_BUTTON,
  listItemVariants,
} from './variants'

const props = defineProps<{
  icon: Component
  title: string
  text?: string
  time: string
  unread?: boolean
}>()
const emit = defineEmits<{ read: []; remove: [] }>()
defineSlots<{ default?: () => unknown }>()
const texts = useDsTexts()
// The buttons' names say which notice: «Segna come letta: Sincronizzazione completata, 11:20»; their
// tooltips the short words («Segna come letta», «Elimina»), as the package's `title` and
// `aria-label`. The Button takes `label` as both, so the long name comes as `aria-label`, which
// its attributes bind after its own.
const name = computed(() => `${props.title}, ${props.time}`)
</script>

<template>
  <div
    data-slot="ed-item"
    data-item="notice"
    :data-unread="unread ? '' : undefined"
    role="listitem"
    :class="cn(listItemVariants({ interactive: false }), NOTICE_ITEM)"
  >
    <span data-slot="ed-item__lead" :class="NOTICE_LEAD"
      ><component :is="icon" :class="NOTICE_LEAD_ICON" aria-hidden="true" /><i
        data-slot="ed-notice__dot"
        :class="NOTICE_DOT"
        aria-hidden="true"
    /></span>
    <div data-slot="ed-notice__body" :class="NOTICE_BODY">
      <p data-slot="ed-notice__title" :class="NOTICE_TITLE">{{ title }}</p>
      <p v-if="text" data-slot="ed-notice__text" :class="NOTICE_TEXT">{{ text }}</p>
      <p data-slot="ed-notice__time" :class="NOTICE_TIME">
        <span v-if="unread" :class="NOTICE_SR">{{ texts.noticeUnread }}</span>{{ time }}
      </p>
      <div v-if="$slots.default" data-slot="ed-notice__actions" :class="NOTICE_ACTIONS">
        <slot />
      </div>
    </div>
    <div data-slot="ed-notice__trail" :class="NOTICE_TRAIL">
      <Button
        v-if="unread"
        data-notice="read"
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="Check"
        :label="texts.noticeRead"
        :aria-label="texts.noticeReadName.replace('{name}', name)"
        :class="cn(NOTICE_TRAIL_BUTTON, NOTICE_READ)"
        @click="emit('read')"
      />
      <Button
        data-notice="del"
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="X"
        :label="texts.noticeDelete"
        :aria-label="texts.noticeDeleteName.replace('{name}', name)"
        :class="NOTICE_TRAIL_BUTTON"
        @click="emit('remove')"
      />
    </div>
  </div>
</template>
