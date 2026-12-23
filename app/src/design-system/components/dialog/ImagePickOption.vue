<script setup lang="ts">
// One image of an ImagePick: the cover 4:5 (default slot: the GameCover, no badge), the check on
// the chosen one, the caption and an optional `detail` under it (a screenshot's day and time).
// Reka's RadioGroupItem gives it the role, `aria-checked` and `data-state`; the focus ring is drawn
// on the cover (`data-ring="cover"`, styles/focus.css).
import { Check } from '@lucide/vue'
import { RadioGroupItem } from 'reka-ui'
import {
  IMAGEPICK_CAPTION,
  IMAGEPICK_CHECK,
  IMAGEPICK_CHECK_GLYPH,
  IMAGEPICK_COVER,
  IMAGEPICK_DETAIL,
  IMAGEPICK_OPTION,
} from './variants'

defineProps<{ value: string; caption: string; detail?: string }>()
</script>

<template>
  <RadioGroupItem :value data-slot="ed-imagepick__opt" data-ring="cover" :class="IMAGEPICK_OPTION">
    <span data-ring-target :class="IMAGEPICK_COVER" aria-hidden="true"><slot /></span>
    <span data-slot="ed-imagepick__check" :class="IMAGEPICK_CHECK" aria-hidden="true"
      ><Check :class="IMAGEPICK_CHECK_GLYPH"
    /></span>
    <span data-slot="ed-imagepick__cap" :class="IMAGEPICK_CAPTION">
      <span>{{ caption }}</span>
      <span v-if="detail" :class="IMAGEPICK_DETAIL">{{ detail }}</span>
    </span>
  </RadioGroupItem>
</template>
