<script setup lang="ts">
// «Chiudere senza salvare?» (frames a06-031, a06-051; SCHERMATE «G07 · Chiudere il gioco»): the
// quick menu's «Chiudi il gioco» with progress not in a quick save (closeAsk.ts, useGameEnding).
// The basic Dialog centred over the menu on every device, with its warning: «Salva e chiudi» (the
// first focus) closes writing the game's quick slot, «Chiudi senza salvare» (DangerInk, it loses
// the progress) closes writing no state, «Annulla» stays; text actions, in a column on the phone.
// The text says which save the next open resumes from. B and Esc are «Annulla» too (Esc is the
// menu's «back» while it is open, useGameKeys).
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Power, Save } from '@lucide/vue'
import { ButtonEmphasis, ButtonTone } from '@/design-system/components/button'
import {
  Dialog,
  DialogForm,
  DialogTone,
  type DialogAction,
} from '@/design-system/components/dialog'
import { onPhone } from '@/design-system/components/overlay'
import QmDialogHints from '@/components/quick-menu/QmDialogHints.vue'
import { CloseAnswer, type QuickSlot, type ResumePoint } from './closeAsk'
import { saveOfWhenLabel, saveOnWhenLabel } from '@/i18n/labels'

const props = defineProps<{
  /** The save the next open resumes from if the game closes without saving. */
  resume: ResumePoint
  /** The slot «Salva e chiudi» writes; none when it could not be read. */
  quick?: QuickSlot | null
}>()
const emit = defineEmits<{ answer: [CloseAnswer] }>()
const { t } = useI18n()

// a06-031: what «Salva e chiudi» replaces, then where closing without saving leads.
const text = computed(() => {
  if (props.resume === 'none') return t('flow.unsaved.textNone')
  if (props.resume === 'unknown') return t('flow.unsaved.textUnknown')
  const { at, auto } = props.resume
  const resumes = auto
    ? t('flow.unsaved.textResumeAuto', { when: saveOfWhenLabel(at) })
    : t('flow.unsaved.textResume', { when: saveOnWhenLabel(at) })
  if (!props.quick) return resumes
  const key = props.quick.taken ? 'flow.unsaved.replaces' : 'flow.unsaved.writes'
  return `${t(key, { slot: props.quick.slot })} ${resumes}`
})

// One answer only: Esc reaches the Dialog twice (Reka closes on it, and the game keys send it as
// a «back» step to the Dialog's scope), as in RestartConfirm.
let answered = false
function answer(a: CloseAnswer) {
  if (answered) return
  answered = true
  emit('answer', a)
}

// On the phone, upright or on its side, a column with «Salva e chiudi» on top (a06-031, a06-032).
const stack = onPhone(document.body)

// Written in the row's order (a06-051: Annulla · Chiudi senza salvare · Salva e chiudi); the
// stacked column draws them reversed.
const actions = computed<DialogAction[]>(() => [
  {
    label: t('qm.cancel'),
    emphasis: ButtonEmphasis.Low,
    run: () => answer(CloseAnswer.Cancel),
  },
  {
    label: t('flow.unsaved.discard'),
    icon: Power,
    emphasis: ButtonEmphasis.Low,
    tone: ButtonTone.DangerInk,
    loses: true,
    run: () => answer(CloseAnswer.Discard),
  },
  {
    label: t('flow.unsaved.save'),
    icon: Save,
    emphasis: ButtonEmphasis.Low,
    // The first focus, beside an action that loses something.
    first: true,
    run: () => answer(CloseAnswer.Save),
  },
])
</script>

<template>
  <Dialog
    :open="true"
    :title="t('flow.unsaved.title')"
    :text="text"
    :form="DialogForm.Basic"
    :tone="DialogTone.Warning"
    :actions="actions"
    :stack="stack"
    @update:open="open => !open && answer(CloseAnswer.Cancel)"
  />
  <QmDialogHints />
</template>
