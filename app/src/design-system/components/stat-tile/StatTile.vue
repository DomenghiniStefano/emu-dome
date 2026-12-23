<script setup lang="ts">
// A stat tile (Kit «StatTile»): `value` already written for the language by the caller (tabular
// figures, the thousands separator: «1.234»); null when not known, drawn «—». Whether zeros are
// shown is the caller's choice.
import type { HTMLAttributes } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { STAT_LABEL, STAT_TILE, STAT_VALUE, STAT_VALUE_UNKNOWN } from './variants'

const props = defineProps<{
  value: string | null
  label: string
  class?: HTMLAttributes['class']
}>()
</script>

<template>
  <div data-slot="ed-stat" :class="cn(STAT_TILE, props.class)">
    <span
      data-slot="ed-stat__value"
      :class="cn(STAT_VALUE, value === null && STAT_VALUE_UNKNOWN)"
      >{{ value ?? '—' }}</span
    >
    <span data-slot="ed-stat__label" :class="STAT_LABEL">{{ label }}</span>
  </div>
</template>
