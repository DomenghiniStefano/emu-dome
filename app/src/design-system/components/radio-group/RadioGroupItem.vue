<script setup lang="ts">
// An option of a RadioGroup: its words in the slot, an optional `hint` line (the description), its
// circle filled with the accent and the `on-accent` dot when chosen. `disabled`: this option only.
import { computed, inject } from 'vue'
import { cn } from '@/design-system/lib/cn'
import {
  CHOICE_BOX,
  CHOICE_HINT,
  CHOICE_INPUT,
  CHOICE_ON,
  CHOICE_ROW,
  CHOICE_SLOT,
  CHOICE_TEXT,
} from '@/design-system/components/choice'
import { RadioGroupKey } from './context'
import { RADIO_CIRCLE, RADIO_DOT } from './variants'

const props = defineProps<{ value: string; hint?: string; disabled?: boolean }>()

const group = inject(RadioGroupKey)
if (!group) throw new Error('RadioGroupItem outside a RadioGroup')
const chosen = computed(() => group.model.value === props.value)
</script>

<template>
  <label
    data-slot="ed-choice"
    data-ring="within"
    :data-state="chosen ? 'on' : 'off'"
    :class="CHOICE_ROW"
  >
    <input
      type="radio"
      data-ring="inner"
      :name="group.name"
      :value="value"
      :checked="chosen"
      :disabled="disabled || group.disabled.value"
      :class="CHOICE_INPUT"
      @change="group.model.value = value"
    />
    <span :class="CHOICE_SLOT" aria-hidden="true">
      <span data-slot="ed-radio" :class="cn(CHOICE_BOX, RADIO_CIRCLE, CHOICE_ON)">
        <span :class="RADIO_DOT" />
      </span>
    </span>
    <span :class="CHOICE_TEXT">
      <span><slot /></span>
      <span v-if="hint" :class="CHOICE_HINT">{{ hint }}</span>
    </span>
  </label>
</template>
