<script setup lang="ts">
// The quick menu's row of slots on the computer and in TV (DS.md §4, `ed-slotstrip`): the newest
// three (the automatic one and the quick one among them) and «Tutti gli slot», as SlotCells. The
// caller makes it its radio group (a ChoiceGroup `as-child`, «Slot»). `reordering`: the FLIP's
// 280 after a save, no taps (the cells move as SlotList's rows; the strip only blocks).
import type { HTMLAttributes } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { SLOT_STRIP } from './variants'

const props = defineProps<{ reordering?: boolean; class?: HTMLAttributes['class'] }>()
</script>

<template>
  <div
    data-slot="ed-slotstrip"
    :class="cn(SLOT_STRIP, reordering && 'pointer-events-none', props.class)"
  >
    <slot />
  </div>
</template>
