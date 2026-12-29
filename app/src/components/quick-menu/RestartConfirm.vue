<script setup lang="ts">
// G11 «Riavviare il gioco?» (frames a06-018, r06-g11-riavviare-il-gioco-*): the basic Dialog
// (Ridisegno 2 · 10: centred on every device, text actions) over the quick menu. «Annulla» (the
// safe way out, the first focus) and «Riavvia» (DangerInk), which
// loses the progress since the last save (on the phone above the safe one). While the core starts
// over both wait and the note says so; the menu closes once it has. While a load is still running
// (`waiting`: the session refuses a restart then) «Riavvia il gioco» waits and the note says why.
import { computed } from 'vue'
import { RefreshCw } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { ButtonEmphasis, ButtonTone } from '@/design-system/components/button'
import {
  Dialog,
  DialogForm,
  DialogTone,
  type DialogAction,
} from '@/design-system/components/dialog'
import QmDialogHints from './QmDialogHints.vue'

/** The restart is running (the core starts over). */
/** `waiting`: a load is running, the restart waits for it. */
const props = defineProps<{ restarting?: boolean; waiting?: boolean }>()
const emit = defineEmits<{ cancel: []; confirm: [] }>()

const { t } = useI18n()

// Esc reaches the Dialog twice (Reka closes on it, and the game keys send it as a «back» step to the
// Dialog's scope): one way back only, or the second would resume the game.
let left = false
function cancel() {
  if (left) return
  left = true
  emit('cancel')
}

const actions = computed<DialogAction[]>(() => [
  {
    label: t('qm.cancel'),
    emphasis: ButtonEmphasis.Low,
    disabled: props.restarting,
    run: cancel,
  },
  {
    label: t('qm.tool.restart'),
    icon: RefreshCw,
    emphasis: ButtonEmphasis.Low,
    tone: ButtonTone.DangerInk,
    loses: true,
    disabled: props.restarting || props.waiting,
    run: () => emit('confirm'),
  },
])
</script>

<template>
  <Dialog
    :open="true"
    :title="t('qm.restartTitle')"
    :text="t('qm.restartText')"
    :form="DialogForm.Basic"
    :tone="DialogTone.Danger"
    :icon="false"
    :locked="restarting"
    :actions="actions"
    :note="restarting ? t('qm.restarting') : waiting ? t('qm.restartAfterLoad') : undefined"
    @update:open="open => !open && cancel()"
  />
  <QmDialogHints />
</template>
