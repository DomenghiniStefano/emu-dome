<script setup lang="ts">
// The grid of stat tiles (Kit `ed-stats`).
import type { HTMLAttributes } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { STAT_TILES } from './variants'

const props = defineProps<{ class?: HTMLAttributes['class'] }>()
</script>

<template>
  <div data-slot="ed-stats" :class="cn(STAT_TILES, props.class)">
    <slot />
  </div>
</template>
