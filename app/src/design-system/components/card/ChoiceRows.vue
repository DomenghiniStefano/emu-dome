<script setup lang="ts">
// The grid of choice cards laid as rows (Kit `ed-choicerows`): columns of 240 on the desktop, one
// column on the phone, 480 in TV. The caller makes it the radio group (Reka's RadioGroupRoot
// `as-child` over it, with its name).
import type { HTMLAttributes } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { CHOICE_ROWS } from './variants'

const props = defineProps<{ class?: HTMLAttributes['class'] }>()
</script>

<template>
  <div data-slot="ed-choicerows" :class="cn(CHOICE_ROWS, props.class)">
    <slot />
  </div>
</template>
