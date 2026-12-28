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
  CHOICE_SHOT,
  CHOICE_SHOT_SOFT,
  CHOICE_TEXT,
  CHOICE_TEXT_FADES,
  CHOICE_TEXTS,
  CHOICE_TITLE,
  CHOICE_WHY,
  ChoiceCardLayout,
  choiceCardVariants,
  choiceCheckVariants,
} from './variants'

const props = withDefaults(
  defineProps<{
    /** Ridisegno 26: none on a picture told by its caption alone (a screenshot and its date,
     * r12-t01-spazio-p): the caller names the card with `aria-label`. */
    title?: string
    /** The description (or the default slot). */
    text?: string
    layout?: ChoiceCardLayout
    /** A Row's icon. */
    icon?: Component
    /** Ridisegno 26: a card of a choice of several (Kit `ed-card--choice` holding a checkbox,
     * Spazio's screenshots): set, the card is a checkbox itself (`role`, `aria-checked`, the
     * chosen look); the caller's press toggles it. Unset under a ChoiceGroup's RadioGroupItem. */
    checked?: boolean
    /** Ridisegno 2 · 03 (`img.ed-card__media--shot`): the address of the effect's real preview,
     * 3:2, in place of the `media` slot. */
    shot?: string
    /** `ed-card__media--soft`: the preview blurred, the smoothing's. */
    soft?: boolean
    /** Ridisegno 2 · 03 (`ed-card__why`): why the card is unavailable, at full opacity. */
    why?: string
    class?: HTMLAttributes['class']
  }>(),
  { layout: ChoiceCardLayout.Stack, checked: undefined },
)
const row = computed(() => props.layout === ChoiceCardLayout.Row)
// Only when set, so a RadioGroupItem's own role and state reach the button untouched.
const checkbox = computed(() =>
  props.checked === undefined
    ? {}
    : {
        role: 'checkbox',
        'aria-checked': props.checked,
        'data-state': props.checked ? 'checked' : 'unchecked',
      },
)
</script>

<template>
  <button
    type="button"
    data-slot="ed-card"
    data-card="choice"
    data-ring
    v-bind="checkbox"
    :title="row ? title : undefined"
    :class="cn(choiceCardVariants({ layout }), props.class)"
  >
    <img
      v-if="!row && shot"
      data-slot="ed-card__media"
      data-media="shot"
      :src="shot"
      alt=""
      :class="cn(CHOICE_SHOT, soft && CHOICE_SHOT_SOFT)"
    />
    <span v-else-if="!row && $slots.media" data-slot="ed-card__media" :class="CHOICE_MEDIA">
      <slot name="media" />
    </span>
    <component :is="icon" v-if="row && icon" :class="CHOICE_ICON" aria-hidden="true" />
    <span data-slot="ed-choices__text" :class="row ? CHOICE_ROW_TEXTS : CHOICE_TEXTS">
      <span
        v-if="title"
        data-slot="ed-card__title"
        :class="cn(CHOICE_TITLE, row && CHOICE_ROW_TITLE)"
        >{{ title }}</span
      >
      <span
        v-if="text || $slots.default"
        data-slot="ed-card__text"
        :class="why ? CHOICE_TEXT_FADES : CHOICE_TEXT"
      >
        <slot>{{ text }}</slot>
      </span>
      <span v-if="why" data-slot="ed-card__why" :class="CHOICE_WHY">{{ why }}</span>
    </span>
    <span data-slot="ed-card__check" :class="choiceCheckVariants({ layout })" aria-hidden="true">
      <Check :class="CHOICE_CHECK_GLYPH" />
    </span>
  </button>
</template>
