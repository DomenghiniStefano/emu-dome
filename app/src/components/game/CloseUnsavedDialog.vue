<script setup lang="ts">
// «Chiudere senza salvare?» (frames r06-g07-chiudere-senza-salvare-d / -l / -p / -t): the quick
// menu's «Chiudi il gioco» with progress not in a quick save (closeAsk.ts, useGameEnding). A
// Warning Dialog over the paused game: «Chiudi senza salvare» (Medium·Danger, it loses the
// progress) closes leaving the auto quick save as it is; «Salva e chiudi» (the High, the first
// focus) closes writing it. The text says which save the next open resumes from. The way out is
// the ×, B and Esc (Esc is the menu's «back» while it is open, useGameKeys): «Annulla».
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Power, Save } from '@lucide/vue'
import { ButtonEmphasis, ButtonTone } from '@/design-system/components/button'
import { Dialog, DialogTone, type DialogAction } from '@/design-system/components/dialog'
import { CloseAnswer, type ResumePoint } from './closeAsk'
import { saveOnWhenLabel } from '@/i18n/labels'

const props = defineProps<{
  /** The auto quick save the next open resumes from if the game closes without saving. */
  resume: ResumePoint
}>()
const emit = defineEmits<{ answer: [CloseAnswer] }>()
const { t } = useI18n()

const text = computed(() => {
  if (props.resume === 'none') return t('flow.unsaved.textNone')
  if (props.resume === 'unknown') return t('flow.unsaved.textUnknown')
  return t('flow.unsaved.textResume', { when: saveOnWhenLabel(props.resume.at) })
})

// One answer only: Esc reaches the Dialog twice (Reka closes on it, and the game keys send it as
// a «back» step to the Dialog's scope), as in RestartConfirm.
let answered = false
function answer(a: CloseAnswer) {
  if (answered) return
  answered = true
  emit('answer', a)
}

const actions = computed<DialogAction[]>(() => [
  {
    label: t('flow.unsaved.discard'),
    icon: Power,
    emphasis: ButtonEmphasis.Medium,
    tone: ButtonTone.Danger,
    loses: true,
    run: () => answer(CloseAnswer.Discard),
  },
  {
    label: t('flow.unsaved.save'),
    icon: Save,
    emphasis: ButtonEmphasis.High,
    run: () => answer(CloseAnswer.Save),
  },
])
</script>

<template>
  <Dialog
    :open="true"
    :title="t('flow.unsaved.title')"
    :text="text"
    :tone="DialogTone.Warning"
    :actions="actions"
    @update:open="open => !open && answer(CloseAnswer.Cancel)"
  />
</template>
