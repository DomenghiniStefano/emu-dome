<script setup lang="ts">
// A choice card (Kit «Card», `ed-card--choice`): one of a few options understood better with a
// picture or a long description, or a device laid as a row (`ChoiceCardLayout.Row`). It is a
// <button> with no behaviour of its own: the caller puts it `as-child` under Reka's
// RadioGroupItem inside a `ChoiceGroup`, which gives it the role, `aria-checked`, `data-state`
// and the native `disabled`. The d-pad moves the focus over the grid and A chooses (Kit
// ChoiceRow «La croce sposta il focus, A sceglie»): ChoiceGroup sets no orientation, so nav.ts
// steps spatially and confirms with a click. Chosen (`data-state="checked"`): `selected` and the check in the corner. Unavailable:
// everything fades but the description, which says why (a Badge «Prossimamente» for what will
// come, in the default slot).
//
// - `media` slot: the 16:9 preview on top (Stack only), its content filling it.
// - `icon`: a Row's Lucide icon (`gamepad-2`, `keyboard`).
// - default slot: the description, in place of `text`.
import type { Component, HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { Check } from '@lucide/vue'
import { cn } from '@/design-system/lib/cn'
import {
  CHOICE_CHECK_GLYPH,
  CHOICE_ICON,
  CHOICE_MEDIA,
  CHOICE_ROW_TEXTS,
  CHOICE_ROW_TITLE,
  CHOICE_TEXT,
  CHOICE_TITLE,
  ChoiceCardLayout,
  choiceCardVariants,
  choiceCheckVariants,
} from './variants'

const props = withDefaults(
  defineProps<{
    title: string
    /** The description (or the default slot). */
    text?: string
    layout?: ChoiceCardLayout
    /** A Row's icon. */
    icon?: Component
    class?: HTMLAttributes['class']
  }>(),
  { layout: ChoiceCardLayout.Stack },
)
const row = computed(() => props.layout === ChoiceCardLayout.Row)
</script>

<template>
  <button
    type="button"
    data-slot="ed-card"
    data-card="choice"
    data-ring
    :title="row ? title : undefined"
    :class="cn(choiceCardVariants({ layout }), props.class)"
  >
    <span v-if="!row && $slots.media" data-slot="ed-card__media" :class="CHOICE_MEDIA">
      <slot name="media" />
    </span>
    <component :is="icon" v-if="row && icon" :class="CHOICE_ICON" aria-hidden="true" />
    <span :class="row ? CHOICE_ROW_TEXTS : 'contents'">
      <span data-slot="ed-card__title" :class="cn(CHOICE_TITLE, row && CHOICE_ROW_TITLE)">{{
        title
      }}</span>
      <span v-if="text || $slots.default" data-slot="ed-card__text" :class="CHOICE_TEXT">
        <slot>{{ text }}</slot>
      </span>
    </span>
    <span data-slot="ed-card__check" :class="choiceCheckVariants({ layout })" aria-hidden="true">
      <Check :class="CHOICE_CHECK_GLYPH" />
    </span>
  </button>
</template>
