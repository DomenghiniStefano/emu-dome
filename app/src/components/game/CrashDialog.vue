<script setup lang="ts">
// E11 (frames r04-e11-il-gioco-si-e-fermato-d / -p / -t): the emulator stopped. A Danger Dialog:
// what stopped, and whether the automatic save is safe. With one, «Riprendi dal salvataggio
// automatico» (the High, the first focus) and «Torna alla libreria» (Low); without one, «Torna alla
// libreria» is the High alone. «Copia i dettagli per una segnalazione» is a quiet action in the
// body. B and the × go back to the library; Esc does not close it (over the game). In TV the foot
// is a column (r04-e11-t, `ed-dialog__foot--stack`).
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ClipboardCopy, Library, Play } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Dialog, DialogTone, type DialogAction } from '@/design-system/components/dialog'
import type { ConsoleId } from '@/emu'
import { uiMode } from '@/composables/useUiMode'
import { saveOfWhenLabel } from '@/i18n/labels'
import { DIALOG_BODY_ACTION } from './scene'

const props = defineProps<{
  consoleId: ConsoleId
  /** Unix ms of the last auto quick save; null: none this session. */
  savedAt: number | null
}>()
const emit = defineEmits<{ copy: []; library: []; resume: [] }>()
const { t } = useI18n()

const text = computed(() => {
  const stopped = t('flow.crashText', { console: t(`console.${props.consoleId}`) })
  const saved = props.savedAt
    ? t('flow.crashSaved', { when: saveOfWhenLabel(props.savedAt) })
    : t('flow.crashNoSave')
  return `${stopped} ${saved}`
})

// One answer only: B and the × both go back to the library, two quick presses resume once.
let answered = false
function library() {
  if (answered) return
  answered = true
  emit('library')
}
function resume() {
  if (answered) return
  answered = true
  emit('resume')
}

const actions = computed<DialogAction[]>(() =>
  props.savedAt
    ? [
        {
          label: t('flow.backToLibrary'),
          icon: Library,
          emphasis: ButtonEmphasis.Low,
          run: library,
        },
        {
          label: t('flow.resumeAuto'),
          icon: Play,
          emphasis: ButtonEmphasis.High,
          run: resume,
        },
      ]
    : [
        {
          label: t('flow.backToLibrary'),
          icon: Library,
          emphasis: ButtonEmphasis.High,
          run: library,
        },
      ],
)
</script>

<template>
  <Dialog
    :open="true"
    :title="t('flow.crashTitle')"
    :text
    :tone="DialogTone.Danger"
    :actions
    :stack="uiMode.tv"
    over-game
    @update:open="open => !open && library()"
  >
    <div :class="DIALOG_BODY_ACTION">
      <Button
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="ClipboardCopy"
        @click="emit('copy')"
        >{{ t('flow.copyDetails') }}</Button
      >
    </div>
  </Dialog>
</template>
