<script setup lang="ts">
// A row of a list (Kit «ListItem»): a setting that opens a page, a game, a file, an action. A
// <button> by default, so nav.ts reaches it (the whole row is the focus' unit) and clicks it on
// `confirm`; `as="div"` for a row that does nothing itself (its tail holds its own control, which
// has its own area and does not open the row).
//
// - `title`, `sub`: one line each, cut with the ellipsis; the default slot instead is running
//   text (a `Text`), the icon aligned to its first line.
// - `icon` (or the `lead` slot, a small cover): the head.
// - `value`, then the `trail` slot (a Badge, a Switch, an icon button), then `trail` (`Page`:
//   chevron-right, the package's `ed-item--go` (Ridisegno 2 · 03: a row with only ›, `as="a"`
//   where it leads to a page); `Jump` with `section`: the section's name and arrow-up-right, part
//   of the row's name; r11 «Cloud» -d: a Badge stands before the section).
// - `disabled`: `aria-disabled`, never `disabled` (it keeps its place for a screen reader; nav.ts
//   skips it); a press stops before any of the caller's listeners. The reason goes in `sub`.
// - `checked` (Ridisegno 26, Kit: «una Checkbox» in coda): the row is a checkbox (`role`,
//   `aria-checked`, `mixed` for a group partly chosen), the Checkbox's box at its end; the
//   caller's press toggles it (Spazio's quick saves).
import type { Component, HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { ArrowUpRight, ChevronRight } from '@lucide/vue'
import { cn } from '@/design-system/lib/cn'
import { CheckboxMark } from '@/design-system/components/checkbox'
import { FOUND, useFound } from '@/design-system/components/setting'
import {
  ITEM_LEAD,
  ITEM_LEAD_ICON,
  ITEM_SUB,
  ITEM_TEXT,
  ITEM_TRAIL_ICON,
  ListItemTone,
  ListItemTrail,
  itemTrailVariants,
  listItemVariants,
} from './variants'
import ListItemTitle from './ListItemTitle.vue'

const props = withDefaults(
  defineProps<{
    title?: string
    sub?: string
    icon?: Component
    value?: string
    trail?: ListItemTrail
    /** `Jump`: the name of the section the row leads to. */
    section?: string
    tone?: ListItemTone
    as?: string
    disabled?: boolean
    checked?: boolean | 'mixed'
    /** Ridisegno 2 · 03 (`is-found`): the row opened from a search result, an ink edge for 2 s. */
    found?: boolean
    class?: HTMLAttributes['class']
  }>(),
  // `checked` stays undefined when absent (a boolean prop would be cast to false).
  { trail: ListItemTrail.None, tone: ListItemTone.Neutral, as: 'button', checked: undefined },
)
const slots = defineSlots<{
  default?: () => unknown
  lead?: () => unknown
  trail?: () => unknown
  /** Ridisegno 11: the title drawn with parts in bold (the search's found part, `<mark>`). */
  title?: () => unknown
  /** Ridisegno 23: under the sub (the Cloud's place badge on the phone, frame r10-y02 p); the
   * caller lays it out (the frame's `display: flex; margin-top: spacing-1`). */
  below?: () => unknown
}>()

const interactive = computed(() => props.as !== 'div')
const lit = useFound(() => props.found)
const arrow = computed(() =>
  props.trail === ListItemTrail.Page
    ? ChevronRight
    : props.trail === ListItemTrail.Jump
      ? ArrowUpRight
      : undefined,
)
const check = computed(() =>
  props.checked === undefined
    ? undefined
    : props.checked === 'mixed'
      ? 'mixed'
      : props.checked
        ? 'on'
        : 'off',
)
const hasTrail = computed(
  () =>
    props.value !== undefined ||
    arrow.value !== undefined ||
    slots.trail !== undefined ||
    check.value !== undefined,
)

// A press while unavailable stops here, before any listener of the caller's (Button's guard).
function guard(e: MouseEvent) {
  if (!props.disabled) return
  e.preventDefault()
  e.stopImmediatePropagation()
}
</script>

<template>
  <component
    :is="as"
    :type="as === 'button' ? 'button' : undefined"
    data-slot="ed-item"
    :data-ring="interactive ? 'inset' : undefined"
    :data-tone="tone"
    :aria-disabled="disabled ? 'true' : undefined"
    :role="check ? 'checkbox' : undefined"
    :aria-checked="
      check ? (check === 'on' ? 'true' : check === 'off' ? 'false' : 'mixed') : undefined
    "
    :class="
      cn(
        listItemVariants({ interactive, text: title === undefined && !!$slots.default }),
        lit && FOUND,
        props.class,
      )
    "
    @click.capture="guard"
  >
    <span v-if="icon || $slots.lead" data-slot="ed-item__lead" :class="ITEM_LEAD">
      <slot name="lead"><component :is="icon" :class="ITEM_LEAD_ICON" aria-hidden="true" /></slot>
    </span>
    <span data-slot="ed-item__text" :class="ITEM_TEXT">
      <slot>
        <ListItemTitle
          ><slot name="title">{{ title }}</slot></ListItemTitle
        >
        <span v-if="sub" data-slot="ed-item__sub" :class="ITEM_SUB">{{ sub }}</span>
        <slot name="below" />
      </slot>
    </span>
    <span v-if="hasTrail" data-slot="ed-item__trail" :class="itemTrailVariants({ trail })">
      <span v-if="value !== undefined">{{ value }}</span>
      <slot name="trail" />
      <span v-if="trail === ListItemTrail.Jump && section">{{ section }}</span>
      <CheckboxMark v-if="check" :state="check" />
      <component :is="arrow" v-if="arrow" :class="ITEM_TRAIL_ICON" aria-hidden="true" />
    </span>
  </component>
</template>
