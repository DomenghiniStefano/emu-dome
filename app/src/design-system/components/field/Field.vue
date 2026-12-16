<script setup lang="ts">
// A field (Kit «Input» anatomy, `ed-field`): the label above, the control, one note under it (the
// error if there is one, else the warning, else the help). The label is always there, even when
// the placeholder seems enough; only a search field goes without (it is named by its placeholder).
//
// The slot gets what its control needs to be named and described: `id` (the label's `for`),
// `labelId` (for a control the label cannot point at: `aria-labelledby`), `describedby` (the note)
// and `invalid` (an error is shown).
import { computed, useId } from 'vue'
import FieldNote from './FieldNote.vue'
import { FIELD, FIELD_LABEL, NoteTone } from './variants'

const props = defineProps<{
  label: string
  help?: string
  /** What went wrong and what to do; shown once the field is left, not at every letter. */
  error?: string
  warning?: string
}>()

const id = useId()
const labelId = `${id}-label`
const noteId = `${id}-note`
const note = computed(() =>
  props.error
    ? { tone: NoteTone.Error, text: props.error }
    : props.warning
      ? { tone: NoteTone.Warning, text: props.warning }
      : props.help
        ? { tone: NoteTone.Help, text: props.help }
        : undefined,
)
</script>

<template>
  <div data-slot="ed-field" :class="FIELD">
    <label :id="labelId" :for="id" data-slot="ed-field__label" :class="FIELD_LABEL">{{
      label
    }}</label>
    <slot
      :id="id"
      :label-id="labelId"
      :describedby="note ? noteId : undefined"
      :invalid="error ? true : undefined"
    />
    <FieldNote v-if="note" :id="noteId" :tone="note.tone">{{ note.text }}</FieldNote>
  </div>
</template>
