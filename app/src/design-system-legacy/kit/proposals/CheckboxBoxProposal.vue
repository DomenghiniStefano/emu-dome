<script setup lang="ts">
// Kit proposal (Checkbox): the box drawn once, with a tick when checked, instead of the span each
// screen writes by hand. Shown on the Kit page only; if the owner takes it, it becomes a part of
// design-system/components/checkbox (on Reka's CheckboxIndicator) and the screens drop their own span.
import { Check } from '@lucide/vue'

defineProps<{ checked: boolean }>()
</script>

<template>
  <span
    class="inline-flex size-legacy-14 shrink-0 items-center justify-center rounded-legacy-badge"
    :class="checked ? 'bg-legacy-accent-text' : 'border border-legacy-line-strong'"
    aria-hidden="true"
  >
    <!-- The stroke set on the icon itself: the Menu Button paints every svg inside it ink-muted. -->
    <Check v-if="checked" class="stroke-legacy-bg" :size="12" :stroke-width="3" />
  </span>
</template>
