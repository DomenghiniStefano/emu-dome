<script setup lang="ts">
// A choice card (Kit «Card», `ed-card--choice`): one of a few options understood better with a
// picture or a long description, or a device laid as a row (`ChoiceCardLayout.Row`). It is a
// <button> with no behaviour of its own: the caller puts it `as-child` under Reka's
// RadioGroupItem (or a Checkbox), which gives it the role, `aria-checked`, `data-state`, the
// arrows' roving focus and the native `disabled`; nav.ts reaches it and confirms it like any
// radio. Chosen (`data-state="checked"`): `selected` and the check in the corner. Unavailable:
// everything fades but the description, which says why (a Badge «Prossimamente» for what will
// come, in the default slot).
//
// - `media` slot: the 16:9 preview on top (Stack only), its content filling it.
// - `icon`: a Row's Lucide icon (`gamepad-2`, `keyboard`).
// - default slot: the description, in place of `text`.
import type { Component, HTMLAttributes } from 'vue'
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
const row = props.layout === ChoiceCardLayout.Row
</script>

<template>
  <button
    type="button"
    data-slot="card--choice"
    data-ring
    :title="row ? title : undefined"
    :class="cn(choiceCardVariants({ layout }), props.class)"
  >
    <span v-if="!row && $slots.media" data-slot="card__media" :class="CHOICE_MEDIA">
      <slot name="media" />
    </span>
    <component :is="icon" v-if="row && icon" :class="CHOICE_ICON" aria-hidden="true" />
    <span :class="row ? CHOICE_ROW_TEXTS : 'contents'">
      <span data-slot="card__title" :class="cn(CHOICE_TITLE, row && CHOICE_ROW_TITLE)">{{
        title
      }}</span>
      <span v-if="text || $slots.default" data-slot="card__text" :class="CHOICE_TEXT">
        <slot>{{ text }}</slot>
      </span>
    </span>
    <span data-slot="card__check" :class="choiceCheckVariants({ layout })" aria-hidden="true">
      <Check :class="CHOICE_CHECK_GLYPH" />
    </span>
  </button>
</template>
