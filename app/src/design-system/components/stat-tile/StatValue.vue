<script setup lang="ts">
// Ridisegno 26: a StatTile's value on its own (`ed-stat__value`), where a card leads with one
// figure and says the rest in its own lines (Spazio's «38,4 GB liberi» over its meter). The words
// already written for the language by the caller, in the slot.
import { cn } from '@/design-system/lib/cn'
import { STAT_VALUE, STAT_VALUE_ALONE } from './variants'

withDefaults(defineProps<{ as?: string }>(), { as: 'p' })
</script>

<template>
  <component :is="as" data-slot="ed-stat__value" :class="cn(STAT_VALUE, STAT_VALUE_ALONE)"
    ><slot
  /></component>
</template>
