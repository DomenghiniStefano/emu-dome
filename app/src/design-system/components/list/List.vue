<script setup lang="ts">
// A group of rows (Kit `ed-list`): ListItems (and later the settings' rows) with the separators
// between them, set in from the text.
import type { HTMLAttributes } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { ListShape, listVariants } from './variants'

const props = withDefaults(defineProps<{ shape?: ListShape; class?: HTMLAttributes['class'] }>(), {
  shape: ListShape.Grouped,
})
</script>

<template>
  <div data-slot="ed-list" :class="cn(listVariants({ shape }), props.class)">
    <slot />
  </div>
</template>
