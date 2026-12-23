<script setup lang="ts">
// G11 «Riavviare il gioco?» (frames r06-g11-riavviare-il-gioco-d / -p / -t): a Danger Dialog over
// the paused game. «Annulla» (the safe way out, the first focus) and «Riavvia il gioco», which
// loses the progress since the last save (on the phone above the safe one). While the core starts
// over both wait and the note says so; the menu closes once it has. While a load is still running
// (`waiting`: the session refuses a restart then) «Riavvia il gioco» waits and the note says why.
import { computed } from 'vue'
import { RefreshCw } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { ButtonEmphasis, ButtonTone } from '@/design-system/components/button'
import { Dialog, DialogTone, type DialogAction } from '@/design-system/components/dialog'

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
    emphasis: ButtonEmphasis.Medium,
    disabled: props.restarting,
    run: cancel,
  },
  {
    label: t('qm.reset'),
    icon: RefreshCw,
    emphasis: ButtonEmphasis.High,
    tone: ButtonTone.Danger,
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
    :tone="DialogTone.Danger"
    :icon="false"
    :locked="restarting"
    :actions="actions"
    :note="restarting ? t('qm.restarting') : waiting ? t('qm.restartAfterLoad') : undefined"
    @update:open="open => !open && cancel()"
  />
</template>
