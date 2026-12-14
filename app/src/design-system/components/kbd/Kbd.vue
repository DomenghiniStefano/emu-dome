<script setup lang="ts">
// A key of the keyboard or of the controller in a hint (Kit «Kbd»): a <kbd>, its shape the object's
// (KbdShape), its size the density's. Its words come from the caller (a key name, or the connected
// controller's glyph: lib/padGlyphs.ts names it); `icon` draws a glyph instead (the d-pad's arrows,
// PlayStation's shapes), and then the caller names it with `aria-label`.
import type { Component, HTMLAttributes } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { KBD_ICON, KbdShape, KbdTone, kbdVariants } from './variants'

const props = withDefaults(
  defineProps<{
    shape?: KbdShape
    tone?: KbdTone
    /** A Lucide glyph instead of words. */
    icon?: Component
    class?: HTMLAttributes['class']
  }>(),
  { shape: KbdShape.Key, tone: KbdTone.Default },
)
</script>

<template>
  <kbd data-slot="kbd" :class="cn(kbdVariants({ shape, tone }), props.class)">
    <component :is="icon" v-if="icon" :class="KBD_ICON" aria-hidden="true" />
    <slot v-else />
  </kbd>
</template>
