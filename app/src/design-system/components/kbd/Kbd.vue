<script setup lang="ts">
// A key of the keyboard or of the controller in a hint (Kit «Kbd»): a <kbd>, its shape the object's
// (KbdShape), its size the density's. Its words come from the caller (a key name, or the connected
// controller's glyph: lib/padGlyphs.ts names it); `icon` draws a glyph instead (the d-pad's arrows,
// PlayStation's shapes), and `label` names it as text a screen reader reads and the eye does not
// see (an `aria-label` on a <kbd>, which has no role, is not read everywhere).
import type { Component, HTMLAttributes } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { TAG_ICON } from '@/design-system/components/tag'
import { KbdShape, KbdTone, kbdVariants } from './variants'

const props = withDefaults(
  defineProps<{
    shape?: KbdShape
    tone?: KbdTone
    /** A Lucide glyph instead of words. */
    icon?: Component
    /** With `icon`: the glyph's name, for a screen reader only. */
    label?: string
    class?: HTMLAttributes['class']
  }>(),
  { shape: KbdShape.Key, tone: KbdTone.Default },
)
</script>

<template>
  <kbd data-slot="ed-kbd" :class="cn(kbdVariants({ shape, tone }), props.class)">
    <template v-if="icon">
      <component :is="icon" :class="TAG_ICON" aria-hidden="true" />
      <span v-if="label" class="sr-only">{{ label }}</span>
    </template>
    <slot v-else />
  </kbd>
</template>
