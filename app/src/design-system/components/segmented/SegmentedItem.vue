<script setup lang="ts">
// An option of a Segmented: its words in the slot, or `icon` with `label` for an icon alone (a pair
// that is plain to see: Lista · Griglia; `label` is its name and its Kit Tooltip, for the mouse at
// rest and for the keyboard's and the controller's focus, as an icon Button's). `role="radio"` with
// `aria-checked`; chosen, the `selected` fill and the tick before the words.
// `disabled`: this option only, Reka's `disabled` (a native disabled button): the arrows pass over it
// (Reka's roving focus) and so does the controller (nav.ts skips `:disabled`), a press does nothing;
// the reason under the group tied with `aria-describedby` (Unavailable gives the id).
import type { Component } from 'vue'
import { computed } from 'vue'
import { ToggleGroupItem, injectToggleGroupRootContext } from 'reka-ui'
import { Check } from '@lucide/vue'
import { cn } from '@/design-system/lib/cn'
import { Tooltip, useTooltip } from '@/design-system/components/tooltip'
import {
  SEGMENTED_COUNT,
  SEGMENTED_ICON,
  SEGMENTED_ICON_ONLY,
  SEGMENTED_OPTION,
  SEGMENTED_TICK,
} from './variants'

const props = defineProps<{
  value: string
  icon?: Component
  /** With `icon`: the icon alone, this its name and tooltip. */
  label?: string
  disabled?: boolean
  /** Ridisegno 2 · 03 (`ed-seg__count`): a count after the words («Non lette 3»). */
  count?: number
}>()

const group = injectToggleGroupRootContext()
const chosen = computed(() => group.modelValue.value === props.value)
const iconOnly = computed(() => props.icon !== undefined && props.label !== undefined)
const tip = useTooltip()
const tipOpen = tip.open
const tipAnchor = tip.anchor
const listeners = computed(() => (iconOnly.value ? tip.on : {}))
</script>

<template>
  <ToggleGroupItem
    data-slot="ed-seg__opt"
    data-ring="inset"
    role="radio"
    :value="value"
    :aria-checked="chosen ? 'true' : 'false'"
    :aria-pressed="undefined"
    :disabled="disabled"
    :aria-label="iconOnly ? label : undefined"
    :class="cn(SEGMENTED_OPTION, iconOnly && SEGMENTED_ICON_ONLY)"
    v-on="listeners"
  >
    <Check v-if="chosen" :class="SEGMENTED_TICK" aria-hidden="true" />
    <component :is="icon" v-if="icon" :class="SEGMENTED_ICON" aria-hidden="true" />
    <slot v-if="!iconOnly" />
    <span
      v-if="count !== undefined && !iconOnly"
      data-slot="ed-seg__count"
      :class="SEGMENTED_COUNT"
      >{{ count }}</span
    >
    <Tooltip
      v-if="iconOnly && tipOpen && tipAnchor && label"
      :anchor="tipAnchor"
      :text="label"
      @close="tip.hide"
    />
  </ToggleGroupItem>
</template>
