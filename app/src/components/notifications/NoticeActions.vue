<script setup lang="ts">
// X03's head (Ridisegno 2 · 14, frames a13-006 … a13-016): check-check «Segna tutte come lette» and «…»
// «Altre azioni», on the phone at the end of the shell's bar, on the desktop in the Popover's head
// (`ed-popover__acts`, `small`). None with no notification at all (a13-007, a13-017).
// - check-check marks every one read, then says so (Snackbar «2 notifiche segnate come lette», 4 s, no
//   «Annulla», a13-011); unavailable with nothing unread, the reason tied to it.
// - «…»: the phone's sheet titled «Notifiche», the desktop's Menu over the Popover (a13-013,
//   a13-015): «Elimina le lette» at once (Snackbar «N notifiche eliminate»; unavailable with its
//   reason when none is read), a separator, «Elimina tutte…» in danger, which asks first in a basic
//   Dialog («Annulla» · «Elimina tutte»), the sheet or the Menu closed before it opens (a13-014,
//   a13-016). Esc, B and «Annulla» give the focus back to «…».
// `changed`: the list thinned or emptied from here and took the focused control with it («…»
// gone with the last notification): the list moves the focus (NoticeList `focusNearest`).
import { computed, nextTick, ref, useId, watch } from 'vue'
import { CheckCheck, Ellipsis, Trash2 } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { useToasts } from '@/composables/useToasts'
import { Button, ButtonEmphasis, ButtonSize, ButtonTone } from '@/design-system/components/button'
import { Dialog, DialogForm, type DialogAction } from '@/design-system/components/dialog'
import { Menu, MenuItem, MenuItemTone, MenuSeparator } from '@/design-system/components/menu'
import type { useNoticeRows } from './useNoticeRows'
import { NOTICE_ACTS, NOTICE_SR } from './variants'

const props = defineProps<{ rows: ReturnType<typeof useNoticeRows>; small?: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()

const size = computed(() => (props.small ? ButtonSize.Small : undefined))
const counts = computed(() => props.rows.counts.value)
const noneUnread = useId()

/** The head's command running (check-check or «Elimina le lette»): its button turns, a second press of
 * either is dropped, so one command and one Snackbar. */
const working = ref<'mark' | 'clear' | null>(null)

async function markAll() {
  const n = counts.value.unread
  if (n === 0 || working.value) return
  working.value = 'mark'
  try {
    if (await props.rows.markAllRead()) toasts.notify(t('notifications.markedAll', { n }, n))
  } finally {
    working.value = null
  }
}

async function clearRead() {
  if (working.value) return
  const n = counts.value.all - counts.value.unread
  working.value = 'clear'
  thinning = true
  try {
    // Failed (the error is said): nothing thinned, a later change must not move the focus.
    if (!(await props.rows.clearRead())) return void (thinning = false)
  } finally {
    working.value = null
  }
  toasts.notify(t('notifications.removed', { n }, n))
  await nextTick()
  settle()
}
/** The control that had the focus went with the list (nothing left to do here): the list moves it. */
function settle() {
  const at = document.activeElement
  if (!at || at === document.body || !at.isConnected) emit('changed')
}
// The new list may come (`notifications://changed`) after the command answered: settled again then.
let thinning = false
watch(
  () => counts.value.all,
  async () => {
    if (!thinning) return
    thinning = false
    await nextTick()
    settle()
  },
  { flush: 'post' },
)

const asking = ref(false)
const clearing = ref(false)
async function clearAll() {
  clearing.value = true
  thinning = true
  try {
    // The empty state that follows says it (a13-014: no Snackbar). Failed: nothing thinned.
    if (!(await props.rows.clearAll())) thinning = false
  } finally {
    clearing.value = false
    asking.value = false
  }
}
/** The question closed. Emptied, the head went with «…», the Dialog's way back: the list takes the
 * focus once the Dialog has let it go (at `closed` it still holds it). */
async function afterAsk() {
  if (counts.value.all > 0) return settle()
  await nextTick()
  emit('changed')
}
const askText = computed(() => {
  const n = counts.value.unread
  return n > 0 ? t('notifications.clearAllText', { n }, n) : undefined
})
const askActions = computed<DialogAction[]>(() => [
  {
    label: t('notifications.cancel'),
    emphasis: ButtonEmphasis.Low,
    first: true,
    run: () => (asking.value = false),
  },
  {
    label: t('notifications.clearAll'),
    emphasis: ButtonEmphasis.Low,
    tone: ButtonTone.DangerInk,
    busy: clearing.value,
    run: () => void clearAll(),
  },
])
</script>

<template>
  <div v-if="counts.all > 0" :class="NOTICE_ACTS">
    <Button
      :emphasis="ButtonEmphasis.Low"
      :size
      :icon="CheckCheck"
      :label="t('notifications.markAll')"
      :disabled="counts.unread === 0"
      :busy="working === 'mark'"
      :aria-describedby="counts.unread === 0 ? noneUnread : undefined"
      @click="markAll"
    />
    <span v-if="counts.unread === 0" :id="noneUnread" :class="NOTICE_SR">{{
      t('notifications.empty.unread')
    }}</span>
    <Menu :label="t('notifications.moreActionsName')" :title="t('notifications.title')">
      <template #trigger>
        <!-- no-action: the Menu's trigger, which opens it -->
        <Button
          :emphasis="ButtonEmphasis.Low"
          :size
          :icon="Ellipsis"
          :busy="working === 'clear'"
          :label="t('notifications.moreActions')"
          :aria-label="t('notifications.moreActionsName')"
        />
      </template>
      <MenuItem
        :icon="Trash2"
        :disabled="counts.all === counts.unread"
        :hint="t('notifications.noneRead')"
        @select="clearRead"
        >{{ t('notifications.clearRead') }}</MenuItem
      >
      <MenuSeparator />
      <MenuItem :icon="Trash2" :tone="MenuItemTone.Danger" @select="asking = true">{{
        t('notifications.clearAllAsk')
      }}</MenuItem>
    </Menu>
  </div>
  <Dialog
    v-model:open="asking"
    :form="DialogForm.Basic"
    :title="t('notifications.clearAllTitle')"
    :text="askText"
    :locked="clearing"
    :actions="askActions"
    @closed="afterAsk"
  />
</template>
