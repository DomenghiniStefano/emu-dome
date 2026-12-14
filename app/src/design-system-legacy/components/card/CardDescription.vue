<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from '@/design-system-legacy/lib/cn'

const props = defineProps<{ class?: HTMLAttributes['class'] }>()
</script>

<template>
  <span
    data-slot="card-description"
    :class="cn('text-legacy-caption text-legacy-ink-muted', props.class)"
  >
    <slot />
  </span>
</template>
