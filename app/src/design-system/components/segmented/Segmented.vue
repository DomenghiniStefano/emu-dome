<script setup lang="ts">
// One of 2–5 short options side by side, taking effect at once (Kit «Segmented»): the game's speed,
// List or Grid, how the picture fills the screen. It also does what the quick menu's SpeedPicker
// and the phone's value pills did. `role="radiogroup"` named by `label`, on Reka's ToggleGroup
// (single, no looping): the arrows (and the d-pad, which nav.ts hands to it) move the focus along
// the options without choosing; A, Enter, Space or a press choose. Past the last option nav.ts
// moves on. A value is always chosen: a press on the chosen option keeps it.
// `block`: the whole width, the options sharing it; with `fit`, on the phone, each option its words'
// width and an equal part of the room left (variants.ts), for options with long words.
import { ToggleGroupRoot } from 'reka-ui'
import { SEGMENTED } from './variants'

defineProps<{ label: string; block?: boolean; fit?: boolean }>()
const model = defineModel<string>({ required: true })

function choose(value: unknown) {
  if (typeof value === 'string' && value !== '') model.value = value
}
</script>

<template>
  <!-- as-child: Reka's root names itself `group`, the child's own role wins over it. -->
  <ToggleGroupRoot
    as-child
    type="single"
    orientation="horizontal"
    :loop="false"
    :model-value="model"
    @update:model-value="choose"
  >
    <div
      data-slot="ed-seg"
      data-ring="group"
      role="radiogroup"
      :aria-label="label"
      :data-block="block ? '' : undefined"
      :data-fit="block && fit ? '' : undefined"
      :class="SEGMENTED"
    >
      <slot />
    </div>
  </ToggleGroupRoot>
</template>
