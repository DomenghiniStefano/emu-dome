<script setup lang="ts">
// Ridisegno 26: the Checkbox's box alone (`ed-check`), in a ListItem's tail (Kit «ListItem»: «una
// Checkbox» in coda; Spazio's quick saves): the row is the control (`role="checkbox"`,
// `aria-checked`, the press toggles it), this box only draws its state, hidden from the screen
// reader. Same box, tick and dash as Checkbox.
import { Check, Minus } from '@lucide/vue'
import { cn } from '@/design-system/lib/cn'
import { CHOICE_BOX } from '@/design-system/components/choice'
import { CHECK_BOX, CHECK_GLYPH, CHECK_MARK_ON } from './variants'

defineProps<{ state: 'on' | 'off' | 'mixed' }>()
</script>

<template>
  <span
    data-slot="ed-check"
    :data-state="state"
    aria-hidden="true"
    :class="cn(CHOICE_BOX, CHECK_BOX, CHECK_MARK_ON)"
  >
    <Check v-if="state === 'on'" :class="CHECK_GLYPH" />
    <Minus v-else-if="state === 'mixed'" :class="CHECK_GLYPH" />
  </span>
</template>
