<script setup lang="ts">
// E14 «Controller scollegato» (frame r05-e14-controller-scollegato-p): the game is paused (the HUD
// says «In pausa»); «Gioca con i controlli touch» (the High, the first focus) goes on with the
// touch controls, «Aspetta il controller» keeps it paused until a controller connects. It closes
// by itself when one does (useControllerLoss). The way out (B, the ×, the sheet dragged away) is
// «Aspetta», the safe one (Kit «Dialog», «Chiudere»); over the game (`overGame`) Esc keeps its own
// meaning and a scrim press does nothing, as with the old dialog.
import { computed } from 'vue'
import { Gamepad, Hand } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { ButtonEmphasis } from '@/design-system/components/button'
import { Dialog, type DialogAction } from '@/design-system/components/dialog'

const emit = defineEmits<{ wait: []; touch: [] }>()
const { t } = useI18n()

// One answer only: the way out and an action may both arrive (Esc reaches the Dialog and the game
// keys), as in CloseUnsavedDialog.
let answered = false
function answer(a: 'wait' | 'touch') {
  if (answered) return
  answered = true
  if (a === 'wait') emit('wait')
  else emit('touch')
}

const actions = computed<DialogAction[]>(() => [
  {
    label: t('touch.lost.wait'),
    icon: Gamepad,
    emphasis: ButtonEmphasis.Medium,
    run: () => answer('wait'),
  },
  {
    label: t('touch.lost.touch'),
    icon: Hand,
    emphasis: ButtonEmphasis.High,
    run: () => answer('touch'),
  },
])
</script>

<template>
  <Dialog
    :open="true"
    :title="t('touch.lost.title')"
    :text="t('touch.lost.text')"
    :actions="actions"
    over-game
    @exit="answer('wait')"
  />
</template>
