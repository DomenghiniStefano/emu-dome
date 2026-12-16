<script setup lang="ts">
// The search in the top bar on the desktop (Kit «Input», Ricerca, `ed-input--trigger`): a button
// that looks like the search field and opens the search everywhere. Nothing is typed here: the lens,
// the placeholder in `ink-muted` (cut with an ellipsis) and, in the slot, the keys that open it too
// (a KbdRow: Ctrl K). A native <button>: nav.ts reaches it and clicks it on `confirm`.
import { Search } from '@lucide/vue'
import { FIELD_ICON } from '@/design-system/components/fieldBox'
import { INPUT_TRIGGER, INPUT_TRIGGER_TEXT } from './variants'

defineProps<{ placeholder: string }>()
</script>

<template>
  <button type="button" data-slot="ed-input" data-input="trigger" data-ring :class="INPUT_TRIGGER">
    <Search :class="FIELD_ICON" aria-hidden="true" />
    <span :class="INPUT_TRIGGER_TEXT">{{ placeholder }}</span>
    <slot />
  </button>
</template>
