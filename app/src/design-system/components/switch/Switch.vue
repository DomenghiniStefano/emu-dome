<script setup lang="ts">
// On or off for a setting that applies at once, with no Save (Kit «Switch»). The words on the left
// (a noun, never «Attiva…»), an optional `hint` line, the switch at the right end of the row. Off: a
// `tonal-hover` track with the `outline` edge, the knob `ink-muted` on the left; on: the track
// `surface-inverse`, the knob `ink-inverse` on the right: told apart by lightness and place, never
// the accent. A native checkbox with `role="switch"`, hidden in the row's <label>: nav.ts reaches
// it and clicks it on `confirm`, the ring is on the whole row.
// Ridisegno 07: `labelledby` (and `describedby`): the switch alone, named by a row that is itself
// the <label> (a SettingRow, `label.ed-setting`): no words, no ring of its own; unavailable is then
// `aria-disabled`, still reached, and a press or Space does not change it.
import { cn } from '@/design-system/lib/cn'
import {
  CHOICE_HINT,
  CHOICE_INPUT,
  CHOICE_ROW,
  CHOICE_SLOT,
  CHOICE_TEXT,
} from '@/design-system/components/choice'
import { SWITCH_BARE, SWITCH_KNOB, SWITCH_ROW, SWITCH_TEXT, SWITCH_TRACK } from './variants'

defineProps<{
  hint?: string
  disabled?: boolean
  labelledby?: string
  describedby?: string
  /** The input's id (a row that is its label points at it with `for`). */
  id?: string
}>()
const on = defineModel<boolean>({ default: false })
</script>

<template>
  <span
    v-if="labelledby"
    data-slot="ed-choice"
    :data-state="on ? 'on' : 'off'"
    :class="SWITCH_BARE"
  >
    <input
      v-model="on"
      :id="id"
      type="checkbox"
      role="switch"
      data-ring="inner"
      :aria-labelledby="labelledby"
      :aria-describedby="describedby"
      :aria-disabled="disabled ? 'true' : undefined"
      :class="CHOICE_INPUT"
      @click="disabled && $event.preventDefault()"
    />
    <span data-slot="ed-switch" :class="SWITCH_TRACK" aria-hidden="true"
      ><span :class="SWITCH_KNOB"
    /></span>
  </span>
  <label
    v-else
    data-slot="ed-choice"
    data-ring="within"
    :data-state="on ? 'on' : 'off'"
    :class="cn(CHOICE_ROW, SWITCH_ROW)"
  >
    <span :class="cn(CHOICE_TEXT, SWITCH_TEXT)">
      <span><slot /></span>
      <span v-if="hint" :class="CHOICE_HINT">{{ hint }}</span>
    </span>
    <input
      v-model="on"
      :id="id"
      type="checkbox"
      role="switch"
      data-ring="inner"
      :disabled="disabled"
      :class="CHOICE_INPUT"
    />
    <span :class="CHOICE_SLOT" aria-hidden="true">
      <span data-slot="ed-switch" :class="SWITCH_TRACK"><span :class="SWITCH_KNOB" /></span>
    </span>
  </label>
</template>
