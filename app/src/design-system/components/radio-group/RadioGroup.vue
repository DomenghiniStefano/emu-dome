<script setup lang="ts">
// One option among several, all in view (Kit «RadioGroup»): more than four, or options that need a
// line of description. `role="radiogroup"` named by `label`; its RadioGroupItems are native
// radios sharing one name, each in its row. With the controller (and the arrows, which nav.ts takes)
// the focus moves between the options without choosing; A or a click chooses: in TV the chosen one
// (filled) and the focused one (ring) are seen together. `disabled`: every option.
import { provide, toRef, useId } from 'vue'
import { RadioGroupKey } from './context'
import { RADIO_GROUP } from './variants'

const props = defineProps<{ label: string; disabled?: boolean }>()
const model = defineModel<string>({ required: true })

provide(RadioGroupKey, { name: useId(), model, disabled: toRef(props, 'disabled') })
</script>

<template>
  <div data-slot="ed-radio-group" role="radiogroup" :aria-label="label" :class="RADIO_GROUP">
    <slot />
  </div>
</template>
