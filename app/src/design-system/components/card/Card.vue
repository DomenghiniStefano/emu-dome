<script setup lang="ts">
// A card (Kit «Card»): a block of information on the page (the game folders, a controller, a data
// card such as «File del gioco»). `as`: its element (`section` for a data card, named by its
// title with `aria-labelledby`). Not focusable: what is in it is.
import type { HTMLAttributes } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { CARD } from './variants'

const props = withDefaults(defineProps<{ as?: string; class?: HTMLAttributes['class'] }>(), {
  as: 'div',
})
</script>

<template>
  <component :is="as" data-slot="ed-card" :class="cn(CARD, props.class)">
    <slot />
  </component>
</template>
