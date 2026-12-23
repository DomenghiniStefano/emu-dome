<script setup lang="ts">
// An empty state (Kit «EmptyState»). The title says what is going on («Ancora nessun
// salvataggio»), the text what to do, in two lines at most. `actions` slot: at most two Buttons;
// the one that solves it may be the High if the view has no other. `foot` slot: what can be
// imported. Framed: `dropping` while a drag is over it (the drag itself is the caller's).
// Ridisegno 21: the `text` slot in place of the `text` prop, for a text holding Kbds (E03's «L3 R»).
import type { Component, HTMLAttributes } from 'vue'
import { cn } from '@/design-system/lib/cn'
import {
  EMPTY_ACTIONS,
  EMPTY_FOOT,
  EMPTY_ICON,
  EMPTY_ICON_TILE,
  EMPTY_TEXT,
  EMPTY_TITLE,
  EmptyStateShape,
  emptyStateVariants,
} from './variants'

const props = withDefaults(
  defineProps<{
    title: string
    text?: string
    /** A Lucide icon (not in the compact shape). */
    icon?: Component
    shape?: EmptyStateShape
    dropping?: boolean
    class?: HTMLAttributes['class']
  }>(),
  { shape: EmptyStateShape.Page },
)
</script>

<template>
  <div
    data-slot="ed-empty"
    :data-dropping="dropping ? '' : undefined"
    :class="cn(emptyStateVariants({ shape }), props.class)"
  >
    <span
      v-if="icon && shape !== EmptyStateShape.Compact"
      data-slot="ed-empty__icon"
      :class="EMPTY_ICON_TILE"
    >
      <component :is="icon" :class="EMPTY_ICON" aria-hidden="true" />
    </span>
    <p data-slot="ed-empty__title" :class="EMPTY_TITLE">{{ title }}</p>
    <p v-if="text || $slots.text" data-slot="ed-empty__text" :class="EMPTY_TEXT">
      <slot name="text">{{ text }}</slot>
    </p>
    <div
      v-if="$slots.actions && shape !== EmptyStateShape.Compact"
      data-slot="ed-empty__actions"
      :class="EMPTY_ACTIONS"
    >
      <slot name="actions" />
    </div>
    <p v-if="$slots.foot" data-slot="ed-empty__foot" :class="EMPTY_FOOT"><slot name="foot" /></p>
  </div>
</template>
