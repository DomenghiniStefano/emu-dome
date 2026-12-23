<script setup lang="ts">
// Running text (Kit `ed-text`): a paragraph that is read, in `ink` (or `ink-muted` for a
// description). `as`: its element, a <p> unless the caller needs another.
import type { HTMLAttributes } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { TextTone, textVariants } from './variants'

const props = withDefaults(
  defineProps<{ tone?: TextTone; as?: string; class?: HTMLAttributes['class'] }>(),
  { tone: TextTone.Default, as: 'p' },
)
</script>

<template>
  <component :is="as" data-slot="ed-text" :class="cn(textVariants({ tone }), props.class)">
    <slot />
  </component>
</template>
