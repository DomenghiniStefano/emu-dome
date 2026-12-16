<script setup lang="ts">
// A card's heading (`ed-card__title`, or `ed-card__overline` for a data card). `as`: its heading
// level in the page.
import type { HTMLAttributes } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { CardTitleKind, cardTitleVariants } from './variants'

const props = withDefaults(
  defineProps<{ kind?: CardTitleKind; as?: string; class?: HTMLAttributes['class'] }>(),
  { kind: CardTitleKind.Title, as: 'h3' },
)
</script>

<template>
  <component
    :is="as"
    :data-slot="kind === CardTitleKind.Overline ? 'ed-card__overline' : 'ed-card__title'"
    :class="cn(cardTitleVariants({ kind }), props.class)"
  >
    <slot />
  </component>
</template>
