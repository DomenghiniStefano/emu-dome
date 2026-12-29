<script setup lang="ts">
// An empty state (Kit «EmptyState», DS.md §4). The title says what is going on («Ancora nessun
// salvataggio»), the text what to do, in two lines at most. `actions` slot: at most two Buttons;
// the one that solves it may be the High if the view has no other. `foot` slot: what can be
// imported. Framed: `dropping` while a drag is over it (the drag itself is the caller's).
// Ridisegno 21: the `text` slot in place of the `text` prop, for a text holding Kbds (E03's «L3 R»).
// Ridisegno 2 · 04: `illo` (one of the 10 scenes, Illo.vue) in place of the icon, which is
// superseded (`ed-empty__icon`) and kept only until the screens move; the compact shape at one
// scale (title 18/600, text 14, 48 below the bar), its actions allowed; the `list` slot
// (`ed-empty__list`), a full-width list before the actions.
import type { Component, HTMLAttributes } from 'vue'
import { computed, useSlots } from 'vue'
import { cn } from '@/design-system/lib/cn'
import Illo from './Illo.vue'
import {
  ED_EMPTY,
  ED_EMPTY_COMPACT,
  ED_EMPTY_DROP,
  EMPTY_ACTIONS,
  EMPTY_FOOT,
  EMPTY_ICON,
  EMPTY_ICON_TILE,
  EMPTY_ILLO_COMPACT,
  EMPTY_LIST,
  EMPTY_LIST_THEN_ACTIONS,
  EMPTY_TEXT,
  EMPTY_TEXT_COMPACT,
  EMPTY_TITLE,
  EMPTY_TITLE_AFTER_ILLO,
  EMPTY_TITLE_COMPACT,
  EmptyStateShape,
  emptyStateVariants,
} from './variants'
import type { IlloScene, IlloSize } from './variants'

const props = withDefaults(
  defineProps<{
    title: string
    text?: string
    /** The illustrated scene (Domì with its object). */
    illo?: IlloScene
    illoSize?: IlloSize
    /** The illustration still: another scene on the screen is already moving. */
    still?: boolean
    /** A Lucide icon: superseded by `illo` (not in the compact shape). */
    icon?: Component
    shape?: EmptyStateShape
    dropping?: boolean
    class?: HTMLAttributes['class']
  }>(),
  { shape: EmptyStateShape.Page },
)
const slots = useSlots()
const compact = computed(() => props.shape === EmptyStateShape.Compact)
const rootClass = computed(() =>
  cn(
    ED_EMPTY,
    compact.value && ED_EMPTY_COMPACT,
    props.dropping && ED_EMPTY_DROP,
    emptyStateVariants({ shape: props.shape }),
    props.class,
  ),
)
const titleClass = computed(() =>
  cn(compact.value ? EMPTY_TITLE_COMPACT : EMPTY_TITLE, props.illo && EMPTY_TITLE_AFTER_ILLO),
)
const actionsClass = computed(() => cn(EMPTY_ACTIONS, slots.list && EMPTY_LIST_THEN_ACTIONS))
</script>

<template>
  <div data-slot="ed-empty" :data-dropping="dropping ? '' : undefined" :class="rootClass">
    <Illo
      v-if="illo"
      :scene="illo"
      :size="illoSize"
      :still="still"
      :class="compact ? EMPTY_ILLO_COMPACT : undefined"
    />
    <span v-else-if="icon && !compact" data-slot="ed-empty__icon" :class="EMPTY_ICON_TILE">
      <component :is="icon" :class="EMPTY_ICON" aria-hidden="true" />
    </span>
    <p data-slot="ed-empty__title" :class="titleClass">{{ title }}</p>
    <p
      v-if="text || $slots.text"
      data-slot="ed-empty__text"
      :class="compact ? EMPTY_TEXT_COMPACT : EMPTY_TEXT"
    >
      <slot name="text">{{ text }}</slot>
    </p>
    <div v-if="$slots.list" data-slot="ed-empty__list" :class="EMPTY_LIST">
      <slot name="list" />
    </div>
    <div v-if="$slots.actions" data-slot="ed-empty__actions" :class="actionsClass">
      <slot name="actions" />
    </div>
    <p v-if="$slots.foot" data-slot="ed-empty__foot" :class="EMPTY_FOOT"><slot name="foot" /></p>
  </div>
</template>
