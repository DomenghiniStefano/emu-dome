<script setup lang="ts">
// The search in the top bar on the desktop (Kit «Input», Ricerca, `ed-input--trigger`): a button
// that looks like the search field and opens the search everywhere. Nothing is typed here: the lens,
// the placeholder in `ink-muted` (cut with an ellipsis) and, in the slot, the keys that open it too
// (a KbdRow: Ctrl K). A native <button>: nav.ts reaches it and clicks it on `confirm`.
import { Search } from '@lucide/vue'
import { FIELD_ICON, FieldBoxKind, fieldBoxVariants } from '@/design-system/components/fieldBox'
import { cn } from '@/design-system/lib/cn'

defineProps<{ placeholder: string }>()
</script>

<template>
  <button
    type="button"
    data-slot="input--trigger"
    data-ring
    :class="
      cn(
        fieldBoxVariants({ kind: FieldBoxKind.Search }),
        'cursor-pointer px-3 text-ink-muted touch:px-4 tv:px-6',
      )
    "
  >
    <Search :class="FIELD_ICON" aria-hidden="true" />
    <span class="min-w-0 flex-1 truncate">{{ placeholder }}</span>
    <slot />
  </button>
</template>
