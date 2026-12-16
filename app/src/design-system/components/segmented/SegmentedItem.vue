<script setup lang="ts">
// An option of a Segmented: its words in the slot, or `icon` with `label` for an icon alone (a pair
// that is plain to see: Lista · Griglia; `label` is its name and its tooltip). `role="radio"` with
// `aria-checked`; chosen, the `selected` fill and the tick before the words.
// `disabled`: this option only, Reka's `disabled` (a native disabled button): the arrows pass over it
// (Reka's roving focus) and so does the controller (nav.ts skips `:disabled`), a press does nothing;
// the reason under the group tied with `aria-describedby` (Unavailable gives the id).
import type { Component } from 'vue'
import { computed } from 'vue'
import { ToggleGroupItem, injectToggleGroupRootContext } from 'reka-ui'
import { Check } from '@lucide/vue'
import { cn } from '@/design-system/lib/cn'
import { SEGMENTED_ICON, SEGMENTED_ICON_ONLY, SEGMENTED_OPTION, SEGMENTED_TICK } from './variants'

const props = defineProps<{
  value: string
  icon?: Component
  /** With `icon`: the icon alone, this its name and tooltip. */
  label?: string
  disabled?: boolean
}>()

const group = injectToggleGroupRootContext()
const chosen = computed(() => group.modelValue.value === props.value)
const iconOnly = computed(() => props.icon !== undefined && props.label !== undefined)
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
    :title="iconOnly ? label : undefined"
    :class="cn(SEGMENTED_OPTION, iconOnly && SEGMENTED_ICON_ONLY)"
  >
    <Check v-if="chosen" :class="SEGMENTED_TICK" aria-hidden="true" />
    <component :is="icon" v-if="icon" :class="SEGMENTED_ICON" aria-hidden="true" />
    <slot v-if="!iconOnly" />
  </ToggleGroupItem>
</template>
