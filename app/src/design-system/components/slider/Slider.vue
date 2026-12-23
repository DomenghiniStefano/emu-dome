<script setup lang="ts">
// A value in a range, when the place matters more than the exact number (Kit «Slider»): the volume,
// a stick's dead zone. One shape (the old Default and EdgeFill are gone): the track, the part up to
// the value in `ink`, the thumb, and the value at the right, always in view (`valueText`, with its
// unit: «45 %»). On Reka's Slider: `role="slider"` with `aria-valuetext`; left / right step it, Page
// up / down by ten, Home and End to the ends; the controller's left / right step it (nav.ts hands
// them to the thumb), up / down leave it, and so do the keyboard's (taken here before Reka, which
// would step on them, and sent to nav.ts as the d-pad's). `marks`: a mark on every step, the thumb
// stops only there.
// `v-model` is a number; `commit` fires when a change ends (a release, a key).
// `disabled`: the thumb out of reach and `aria-disabled`, the whole at `opacity-disabled`; the
// reason beside it (Unavailable).
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from 'reka-ui'
import { cn } from '@/design-system/lib/cn'
import { dispatchNav, keyToNav } from '@/nav'
import {
  SLIDER,
  SLIDER_DISABLED,
  SLIDER_RANGE,
  SLIDER_ROOT,
  SLIDER_THUMB,
  SLIDER_TICK,
  SLIDER_TICKS,
  SLIDER_TRACK,
  SLIDER_VALUE,
} from './variants'

const props = withDefaults(
  defineProps<{
    min?: number
    max?: number
    step?: number
    /** The value as words, shown at the right and read by assistive technology («45 %»). */
    valueText: string
    /** The id of the label that names it (Field's `labelId`). */
    labelledby?: string
    marks?: boolean
    disabled?: boolean
    class?: HTMLAttributes['class']
  }>(),
  { min: 0, max: 100, step: 1 },
)
const model = defineModel<number>({ required: true })
const emit = defineEmits<{ commit: [number] }>()

const values = computed({
  get: () => [model.value],
  set: (v: number[] | undefined) => {
    if (v?.[0] !== undefined) model.value = v[0]
  },
})
// The keyboard's up / down: a step of nav.ts, as the d-pad's (keyToNav read before preventDefault).
function upDown(e: KeyboardEvent) {
  if (e.code !== 'ArrowUp' && e.code !== 'ArrowDown') return
  const action = keyToNav(e)
  e.preventDefault()
  e.stopPropagation()
  if (action) dispatchNav(action)
}
const ticks = computed(() =>
  props.marks ? Math.floor((props.max - props.min) / props.step) + 1 : 0,
)
</script>

<template>
  <div data-slot="ed-slider" :class="cn(SLIDER, disabled && SLIDER_DISABLED, props.class)">
    <SliderRoot
      v-model="values"
      :min="min"
      :max="max"
      :step="step"
      :disabled="disabled"
      thumb-alignment="overflow"
      :class="SLIDER_ROOT"
      @keydown.capture="upDown"
      @value-commit="(v: number[]) => v[0] !== undefined && emit('commit', v[0])"
    >
      <SliderTrack data-slot="ed-slider__track" :class="SLIDER_TRACK">
        <SliderRange data-slot="ed-slider__fill" :class="SLIDER_RANGE" />
      </SliderTrack>
      <div v-if="ticks" data-slot="ed-slider__ticks" :class="SLIDER_TICKS">
        <i v-for="n in ticks" :key="n" :class="SLIDER_TICK" />
      </div>
      <SliderThumb
        data-slot="ed-slider__thumb"
        data-ring
        :aria-labelledby="labelledby"
        :aria-valuetext="valueText"
        :aria-disabled="disabled ? 'true' : undefined"
        :class="SLIDER_THUMB"
      />
    </SliderRoot>
    <span data-slot="ed-slider__value" :class="SLIDER_VALUE">{{ valueText }}</span>
  </div>
</template>
