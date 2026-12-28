<script setup lang="ts">
// One item of a list that turns on and off by itself (Kit «Checkbox»): «Mostra: Preferiti, Mai
// giocati». Its own box now, 16 · 20 · 28: `outline` edge on `tonal` at rest, the accent
// with the tick in `on-accent` when chosen (Ridisegno 2 · 03); `mixed` (some items of a group) shows the dash.
// A native checkbox, hidden, inside the row's <label> (components/choice.ts): the words are its
// name, nav.ts reaches it and clicks it on `confirm` (A), Space toggles it, the ring is on the row.
// The words in the slot (short, no «Abilita…»), an optional `hint` line under them.
import { computed, ref, watchEffect } from 'vue'
import { Check, Minus } from '@lucide/vue'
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
import { CHECK_BOX, CHECK_GLYPH } from './variants'

const props = defineProps<{
  /** Some of the group's items are chosen: the dash; the native `indeterminate` says it (no `aria-checked` on a native checkbox). */
  mixed?: boolean
  hint?: string
  disabled?: boolean
}>()
const checked = defineModel<boolean>({ default: false })

const input = ref<HTMLInputElement | null>(null)
watchEffect(() => {
  if (input.value) input.value.indeterminate = props.mixed
})
const state = computed(() => (props.mixed ? 'mixed' : checked.value ? 'on' : 'off'))
</script>

<template>
  <label data-slot="ed-choice" data-ring="within" :data-state="state" :class="CHOICE_ROW">
    <input
      ref="input"
      v-model="checked"
      type="checkbox"
      data-ring="inner"
      :disabled="disabled"
      :class="CHOICE_INPUT"
    />
    <span :class="CHOICE_SLOT" aria-hidden="true">
      <span data-slot="ed-check" :class="cn(CHOICE_BOX, CHECK_BOX, CHOICE_ON)">
        <Check v-if="state === 'on'" data-slot="ed-i-check" :class="CHECK_GLYPH" />
        <Minus v-else-if="state === 'mixed'" data-slot="ed-i-minus" :class="CHECK_GLYPH" />
      </span>
    </span>
    <span :class="CHOICE_TEXT">
      <span><slot /></span>
      <span v-if="hint" :class="CHOICE_HINT">{{ hint }}</span>
    </span>
  </label>
</template>
