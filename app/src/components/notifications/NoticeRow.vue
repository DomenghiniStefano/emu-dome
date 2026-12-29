<script setup lang="ts">
// One notification of X03 (Ridisegno 2 · 14, frames a13-006, a13-008): the design system's
// NoticeItem (`ed-item--notice`): the type's icon in its round head, the title, the text (the game
// first when it is about one), the time; its action («Leggi», «Riprova», «Scegli»…, Medium small)
// under the text; check «Segna come letta» while unread, then × «Elimina». The phone: a drag to the
// left removes it too (swipe.ts; the row leaves sideways drags to it, `touch-pan-y`).
// Controller: the action, check and × are the list's stops (the row does nothing itself).
import { computed, ref } from 'vue'
import type { Component } from 'vue'
import { Button, ButtonSize } from '@/design-system/components/button'
import { NoticeItem } from '@/design-system/components/list'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { swipeOffset, swipeRemoves } from './swipe'
import { NOTICE_ACTION_LABEL, NOTICE_ROW } from './variants'

defineProps<{
  icon: Component
  title: string
  text: string
  when: string
  unread: boolean
  /** Its action's words and icon, null with none. */
  action: { label: string; icon: Component; name?: string } | null
  /** Its action is running: the button turns. */
  busy: boolean
}>()
const emit = defineEmits<{ read: []; act: []; remove: [] }>()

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
  <NoticeItem
    :icon
    :title
    :text="text || undefined"
    :time="when"
    :unread
    :class="NOTICE_ROW"
    :style="moved"
    @read="emit('read')"
    @remove="emit('remove')"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="cancel"
  >
    <template v-if="action" #default>
      <Button
        :size="ButtonSize.Small"
        :icon="action.icon"
        :busy
        shrink
        :aria-label="action.name ?? action.label"
        @click="emit('act')"
        ><span :class="NOTICE_ACTION_LABEL">{{ action.label }}</span></Button
      >
    </template>
  </NoticeItem>
</template>
