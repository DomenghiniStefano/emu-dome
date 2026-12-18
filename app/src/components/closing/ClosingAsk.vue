<script setup lang="ts">
// The question when closing a game does not end well (#86; frames r04-g14-chiusura-con-un-gioco-
// aperto-p, states «Il salvataggio è lento» and «Salvataggio non riuscito»): a Dialog over the
// closing scene or the game.
// - Saving is slow: Warning, «Chiudi senza salvare» (Medium·Danger, it loses the progress) or
//   «Aspetta» (the High, the first focus); B and the × wait too.
// - A save failed: Danger and locked (no safe exit: no ×, B does nothing), what failed, then
//   «Chiudi senza salvare» (High·Danger, the only way out, the first focus).
// The answer sent and not answered yet turns its button; the other waits. Esc does not close it
// (over the game it is the quick menu's key, which does not open while a game closes).
import { computed } from 'vue'
import { X } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { ButtonEmphasis, ButtonTone } from '@/design-system/components/button'
import { Dialog, DialogTone, type DialogAction } from '@/design-system/components/dialog'
import { errorText } from '@/i18n/labels'
import type { ClosingAsk } from './closing'

const props = defineProps<{
  ask: ClosingAsk
  /** The answer sent and not answered yet: its button turns, the other waits. */
  answering?: 'wait' | 'closeAnyway' | null
}>()
const emit = defineEmits<{ wait: []; closeAnyway: [] }>()
const { t } = useI18n()

const slow = computed(() => props.ask.kind === 'timeout')
const text = computed(() => {
  if (props.ask.kind === 'timeout') return t('closing.timeoutText')
  const lost = t('closing.failedText')
  return props.ask.error ? `${errorText(props.ask.error)} ${lost}` : lost
})

const actions = computed<DialogAction[]>(() => {
  const closeAnyway: DialogAction = {
    label: t('closing.closeAnyway'),
    icon: X,
    emphasis: slow.value ? ButtonEmphasis.Medium : ButtonEmphasis.High,
    tone: ButtonTone.Danger,
    loses: true,
    busy: props.answering === 'closeAnyway',
    disabled: props.answering === 'wait',
    run: () => emit('closeAnyway'),
  }
  if (!slow.value) return [closeAnyway]
  return [
    closeAnyway,
    {
      label: t('closing.wait'),
      emphasis: ButtonEmphasis.High,
      busy: props.answering === 'wait',
      disabled: props.answering === 'closeAnyway',
      run: () => emit('wait'),
    },
  ]
})
</script>

<template>
  <!-- The way out (B, the ×) of the slow save is «Aspetta»; the open state stays the overlay's. -->
  <Dialog
    :open="true"
    :title="slow ? t('closing.timeoutTitle') : t('closing.failedTitle')"
    :text
    :tone="slow ? DialogTone.Warning : DialogTone.Danger"
    :locked="!slow"
    :actions
    keep-on-escape
    @exit="emit('wait')"
  />
</template>
