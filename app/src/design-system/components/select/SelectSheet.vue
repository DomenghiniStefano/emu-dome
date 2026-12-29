<script setup lang="ts">
// The phone's way to choose from a list (Kit «Select», Telefono: «si apre un foglio dal basso con
// le opzioni a RadioGroup; la scelta chiude il foglio»): the Kit has no Sheet of its own («Il foglio
// dal basso del telefono è quello del Dialog»), so it is the Dialog (a sheet on the phone upright,
// the landscape window on its side) holding a RadioGroup of the options, named by `title`.
// A choice, the chosen one included, closes it (`choose` only for a new value); B, Esc, the × and a
// press on the scrim close it and change nothing. The Dialog gives the focus back to what had it
// at opening (the row or field that opened it), and opens on the chosen option.
import { Dialog } from '@/design-system/components/dialog'
import { RadioGroup, RadioGroupItem } from '@/design-system/components/radio-group'
import type { SelectOption } from './select'

defineProps<{ title: string; note?: string; options: readonly SelectOption[] }>()
const open = defineModel<boolean>('open', { required: true })
const model = defineModel<string>({ required: true })

function choose(value: string) {
  model.value = value
  open.value = false
}
// A press on the option already chosen changes nothing (no `change` event) but closes too.
function pressed(e: MouseEvent) {
  const radio = e.target
  if (radio instanceof HTMLInputElement && radio.type === 'radio' && radio.value === model.value)
    open.value = false
}
</script>

<template>
  <Dialog v-model:open="open" :title="title" :text="note">
    <div @click="pressed">
      <RadioGroup :model-value="model" :label="title" @update:model-value="choose">
        <RadioGroupItem
          v-for="o in options"
          :key="o.value"
          :value="o.value"
          :disabled="o.disabled"
          >{{ o.label }}</RadioGroupItem
        >
      </RadioGroup>
    </div>
  </Dialog>
</template>
