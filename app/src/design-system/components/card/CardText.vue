<script setup lang="ts">
// A line of a card: a description, a data card's value, or a path with its size.
import type { HTMLAttributes } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { CardTextKind, cardTextVariants } from './variants'

const props = withDefaults(
  defineProps<{ kind?: CardTextKind; as?: string; class?: HTMLAttributes['class'] }>(),
  { kind: CardTextKind.Text, as: 'p' },
)
</script>

<template>
  <component
    :is="as"
    :data-slot="`ed-card__${kind}`"
    :class="cn(cardTextVariants({ kind }), props.class)"
  >
    <slot />
  </component>
</template>
