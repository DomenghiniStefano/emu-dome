<script setup lang="ts">
// On or off for a setting that applies at once, with no Save (Kit «Switch»). The words on the left
// (a noun, never «Attiva…»), an optional `hint` line, the switch at the right end of the row. Off: a
// `tonal-hover` track with the `outline` edge, the knob `ink-muted` on the left; on: the track
// `surface-inverse`, the knob `ink-inverse` on the right: told apart by lightness and place, never
// the accent. A native checkbox with `role="switch"`, hidden in the row's <label>: nav.ts reaches
// it and clicks it on `confirm`, the ring is on the whole row.
import { cn } from '@/design-system/lib/cn'
import {
  CHOICE_HINT,
  CHOICE_INPUT,
  CHOICE_ROW,
  CHOICE_SLOT,
  CHOICE_TEXT,
} from '@/design-system/components/choice'
import { SWITCH_KNOB, SWITCH_ROW, SWITCH_TEXT, SWITCH_TRACK } from './variants'

defineProps<{ hint?: string; disabled?: boolean }>()
const on = defineModel<boolean>({ default: false })
</script>

<template>
  <label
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
