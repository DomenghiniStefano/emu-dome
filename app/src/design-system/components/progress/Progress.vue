<script setup lang="ts">
// A progress bar (Kit «Progress») on Reka's ProgressRoot: `role="progressbar"`, `aria-valuenow`,
// `-min`, `-max` (none with no known length), named by its head's words.
//
// - `label`: what is happening («Cerco i giochi in D:/Giochi»). Ridisegno 26: none when the bar is
//   a meter under words of its own (Spazio's «38,4 GB liberi»): no head, the caller names it with
//   `aria-labelledby` on the component.
// - `value` of `max`; null or absent: no known length.
// - `detail`: on the right, how much is left in figures («128 di 412», never the percentage alone),
//   or why it stopped.
// - `outcome`: Done or Stopped put their icon before the words.
// - `form` (Ridisegno 2 · 04): `Count`, the games search's bar: `detail` alone, muted and centred,
//   announced as it changes (its live region there from the start, hidden until the first count);
//   `label` names the bar without showing.
import type { HTMLAttributes } from 'vue'
import { computed, useId } from 'vue'
import { CircleCheck, CircleX } from '@lucide/vue'
import { ProgressIndicator, ProgressRoot } from 'reka-ui'
import { cn } from '@/design-system/lib/cn'
import {
  PROGRESS,
  PROGRESS_HEAD,
  PROGRESS_HEAD_COUNT,
  PROGRESS_HEAD_WAITING,
  PROGRESS_LABEL,
  PROGRESS_TRACK,
  PROGRESS_VALUE,
  ProgressForm,
  ProgressOutcome,
  progressFillVariants,
  progressIconVariants,
} from './variants'
import { fillWidth } from './progress'

const props = withDefaults(
  defineProps<{
    label?: string
    value?: number | null
    max?: number
    detail?: string
    outcome?: ProgressOutcome
    form?: ProgressForm
    class?: HTMLAttributes['class']
  }>(),
  { value: null, max: 100, outcome: ProgressOutcome.Running, form: ProgressForm.Label },
)

const id = useId()
const counting = computed(() => props.form === ProgressForm.Count)
const known = computed(() => props.value !== null)
const icon = computed(() =>
  props.outcome === ProgressOutcome.Done
    ? CircleCheck
    : props.outcome === ProgressOutcome.Stopped
      ? CircleX
      : undefined,
)
</script>

<template>
  <ProgressRoot
    data-slot="ed-progress"
    :model-value="value"
    :max="max"
    :aria-labelledby="label && !counting ? id : undefined"
    :aria-label="counting ? label : undefined"
    :class="cn(PROGRESS, props.class)"
  >
    <div
      v-if="counting"
      data-slot="ed-progress__head"
      :class="cn(PROGRESS_HEAD, PROGRESS_HEAD_COUNT, !detail && PROGRESS_HEAD_WAITING)"
    >
      <span aria-live="polite"
        ><span v-if="detail" data-slot="ed-progress__value" :class="PROGRESS_VALUE">{{
          detail
        }}</span></span
      >
    </div>
    <div v-else-if="label && !counting" data-slot="ed-progress__head" :class="PROGRESS_HEAD">
      <b :id="id" :class="PROGRESS_LABEL"
        ><component
          :is="icon"
          v-if="icon"
          :class="progressIconVariants({ outcome })"
          aria-hidden="true"
        />{{ label }}</b
      >
      <span v-if="detail" data-slot="ed-progress__value" :class="PROGRESS_VALUE">{{ detail }}</span>
    </div>
    <div data-slot="ed-progress__track" :class="PROGRESS_TRACK">
      <ProgressIndicator
        data-slot="ed-progress__fill"
        :class="progressFillVariants({ known })"
        :style="known ? { width: fillWidth(value ?? 0, max) } : undefined"
      />
    </div>
  </ProgressRoot>
</template>
