<script setup lang="ts">
// One notification of X03 (Ridisegno 27, frame r13-x03: a ListItem of the Popover's List): the
// game's cover (or the type's icon when it is about no game in this library), the title, its line
// (the game, the words, when: «GamePad Ultra 2C · Oggi, 11:01»), and under it its action
// («Riprova», «Scegli», «Aggiorna»…). At its end, while unread, «Segna come letta», then × that
// removes it. The phone: a drag to the left removes it too (swipe.ts).
// Controller: the action, «Segna come letta» and × are the list's stops (the row does nothing
// itself, so its controls are never inside a button).
import { computed, ref } from 'vue'
import { Check, X } from '@lucide/vue'
import type { LibraryGame, Notification } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { CoverSize, GameCover } from '@/design-system/components/game-cover'
import { ListItem } from '@/design-system/components/list'
import { coverOf } from '@/components/cover/coverOf'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { NOTICE_ACTION_ICON, NOTICE_ICON } from './noticeIcons'
import type { NoticeAction, NoticeView } from './notifications'
import { swipeOffset, swipeRemoves } from './swipe'
import { NOTICE_ACTION } from './variants'

const props = defineProps<{
  n: Notification
  view: NoticeView
  when: string
  cover: LibraryGame | null
  action: NoticeAction | null
  /** Its action is running: the button turns. */
  busy: boolean
  /** The list's first row: its first control takes the focus when the list opens. */
  first?: boolean
}>()
const emit = defineEmits<{ open: []; act: [NoticeAction]; remove: [] }>()
const { t } = useI18n()

const sub = computed(() =>
  [props.view.gameTitle, props.view.text, props.when].filter(Boolean).join(' · '),
)
const cover = computed(() => (props.cover ? coverOf(props.cover) : null))
/** Which control the list's first focus lands on: the first one the row has. */
const initial = computed(() =>
  !props.first ? null : props.action ? 'act' : !props.n.read ? 'read' : 'remove',
)
const mark = (part: 'act' | 'read' | 'remove') => (initial.value === part ? '' : undefined)

// The phone: a drag to the left deletes it (swipe.ts); a scroll up or down is the list's.
const layout = useDeviceLayout()
const from = ref<{ x: number; y: number } | null>(null)
const offset = ref(0)
function down(e: PointerEvent) {
  if (layout.touchDensity.value && e.pointerType === 'touch')
    from.value = { x: e.clientX, y: e.clientY }
}
function move(e: PointerEvent) {
  if (from.value) offset.value = swipeOffset(e.clientX - from.value.x, e.clientY - from.value.y)
}
function up(e: PointerEvent) {
  if (!from.value) return
  const gone = swipeRemoves(e.clientX - from.value.x, e.clientY - from.value.y)
  from.value = null
  offset.value = 0
  if (gone) emit('remove')
}
/** The browser took the gesture (a scroll): the row goes back, nothing deleted. */
function cancel() {
  from.value = null
  offset.value = 0
}
const moved = computed(() =>
  offset.value ? { transform: `translateX(${offset.value}px)` } : undefined,
)
</script>

<template>
  <ListItem
    as="div"
    :title="view.title"
    :sub="sub"
    :icon="cover ? undefined : NOTICE_ICON[view.icon]"
    :style="moved"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="cancel"
  >
    <template v-if="cover" #lead
      ><GameCover v-bind="cover" :size="CoverSize.Thumb" aria-hidden="true"
    /></template>
    <template v-if="action" #below>
      <span :class="NOTICE_ACTION">
        <Button
          :size="ButtonSize.Small"
          :icon="NOTICE_ACTION_ICON[action]"
          :busy="busy"
          :data-nav-initial="mark('act')"
          @click="emit('act', action)"
          >{{ t(`notifications.action.${action}`) }}</Button
        >
      </span>
    </template>
    <template #trail>
      <Button
        v-if="!n.read"
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="Check"
        :label="t('notifications.markRead')"
        :data-nav-initial="mark('read')"
        @click="emit('open')"
      />
      <Button
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="X"
        :label="t('notifications.remove')"
        :data-nav-initial="mark('remove')"
        @click="emit('remove')"
      />
    </template>
  </ListItem>
</template>
