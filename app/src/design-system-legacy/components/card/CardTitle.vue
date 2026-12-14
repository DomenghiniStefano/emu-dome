<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from '@/design-system-legacy/lib/cn'

const props = defineProps<{ class?: HTMLAttributes['class'] }>()
</script>

<template>
  <span data-slot="card-title" :class="cn('text-legacy-heading text-legacy-ink', props.class)">
    <slot />
  </span>
</template>
