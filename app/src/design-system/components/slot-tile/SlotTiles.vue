<script setup lang="ts">
// The slots laid out (Kit `ed-slots`): the Saves' grid, the quick menu's row (`Strip`) or «Tutti
// gli slot» in its panel (`Panel`). For the quick menu's choice the caller makes it the radio group
// (a ChoiceGroup `as-child` over it, with its name).
import type { HTMLAttributes } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { SlotTilesForm, slotTilesVariants } from './variants'

const props = withDefaults(
  defineProps<{ form?: SlotTilesForm; class?: HTMLAttributes['class'] }>(),
  { form: SlotTilesForm.Grid },
)
</script>

<template>
  <div
    data-slot="ed-slots"
    :data-slots="form"
    :class="cn(slotTilesVariants({ form }), props.class)"
  >
    <slot />
  </div>
</template>
