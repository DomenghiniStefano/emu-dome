<script setup lang="ts">
// «Chiudere senza salvare?»: the quick menu's «Chiudi il gioco» with progress not in a quick save
// (closeAsk.ts, useGameEnding). «Salva e chiudi» (the accent, the focus) closes writing the auto
// quick save; «Chiudi senza salvare» closes leaving it as it is; the text says which auto quick
// save the next open resumes from. «Annulla», the quiet way out, stays words (#104) and is B /
// back too.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Power, Save } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { CloseAnswer, type ResumePoint } from './closeAsk'
import { DialogFooterLayout } from '@/design-system-legacy/components/dialog'
import { saveWhenLabel } from '@/i18n/labels'
import FlowDialog from './FlowDialog.vue'

const props = defineProps<{
  /** The auto quick save the next open resumes from if the game closes without saving. */
  resume: ResumePoint
}>()
const emit = defineEmits<{ answer: [CloseAnswer] }>()
const { t } = useI18n()

const text = computed(() => {
  if (props.resume === 'none') return t('flow.unsaved.textNone')
  if (props.resume === 'unknown') return t('flow.unsaved.textUnknown')
  return t('flow.unsaved.textResume', { when: saveWhenLabel(props.resume.at) })
})
</script>

<template>
  <FlowDialog
    :title="t('flow.unsaved.title')"
    :footer="DialogFooterLayout.Stack"
    @back="emit('answer', CloseAnswer.Cancel)"
  >
    <p class="m-legacy-0">{{ text }}</p>
    <template #actions>
      <Button
        :variant="ButtonVariant.Soft"
        :size="ButtonSize.Medium"
        @click="emit('answer', CloseAnswer.Cancel)"
      >
        {{ t('flow.unsaved.cancel') }}
      </Button>
      <Button
        :variant="ButtonVariant.Danger"
        :size="ButtonSize.Medium"
        :icon="Power"
        @click="emit('answer', CloseAnswer.Discard)"
      >
        {{ t('flow.unsaved.discard') }}
      </Button>
      <Button
        :variant="ButtonVariant.Primary"
        :size="ButtonSize.Medium"
        :icon="Save"
        data-nav-initial
        @click="emit('answer', CloseAnswer.Save)"
      >
        {{ t('flow.unsaved.save') }}
      </Button>
    </template>
  </FlowDialog>
</template>
