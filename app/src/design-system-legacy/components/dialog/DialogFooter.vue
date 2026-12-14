<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from '@/design-system-legacy/lib/cn'
import { DialogFooterLayout, dialogFooterVariants } from './variants'

const props = withDefaults(
  defineProps<{ layout?: DialogFooterLayout; class?: HTMLAttributes['class'] }>(),
  { layout: DialogFooterLayout.Row, class: undefined },
)
</script>

<template>
  <div data-slot="dialog-footer" :class="cn(dialogFooterVariants({ layout }), props.class)">
    <slot />
  </div>
</template>
