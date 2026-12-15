<script setup lang="ts">
// The choice of an image (Kit «Dialog», `ed-imagepick`, was CoverPicker), in a Dialog's body
// (`DialogSize.Fit`): its ImagePickOptions in a choice group named by the dialog's title (`label`),
// then, outside the group, the `add` slot (ImagePickAdd, the place for one's own image). As every
// choice card (ChoiceGroup): the d-pad moves the focus, A chooses.
import { ChoiceGroup } from '@/design-system/components/card'
import { IMAGEPICK, IMAGEPICK_GROUP, IMAGEPICK_OPTION } from './variants'

defineProps<{ label: string }>()
const model = defineModel<string>({ required: true })
</script>

<template>
  <div data-slot="ed-imagepick" :class="IMAGEPICK">
    <ChoiceGroup v-model="model" :aria-label="label" :class="IMAGEPICK_GROUP">
      <slot />
    </ChoiceGroup>
    <div v-if="$slots.add" :class="IMAGEPICK_OPTION"><slot name="add" /></div>
  </div>
</template>
