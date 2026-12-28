<script setup lang="ts">
// The quick menu's row of slots on the computer and in TV (DS.md §4, `ed-slotstrip`): the newest
// three (the automatic one and the quick one among them) and «Tutti gli slot», as SlotCells. The
// caller makes it its radio group (a ChoiceGroup `as-child`, «Slot»). `order`: the cells' keys in
// the screen's order; when it changes after a save the cells move as SlotList's rows (FLIP 280,
// useSlotFlip.ts) and the strip takes no taps meanwhile (as with `reordering`).
import type { HTMLAttributes } from 'vue'
import { ref } from 'vue'
import { cn } from '@/design-system/lib/cn'
import { useSlotFlip } from './useSlotFlip'
import { SLOT_STRIP } from './variants'

const props = defineProps<{
  order?: readonly (string | number)[]
  reordering?: boolean
  class?: HTMLAttributes['class']
}>()
const root = ref<HTMLElement | null>(null)
const moving = useSlotFlip(root, () => props.order ?? [])
</script>

<template>
  <div
    ref="root"
    data-slot="ed-slotstrip"
    :class="cn(SLOT_STRIP, (reordering || moving) && 'pointer-events-none', props.class)"
  >
    <slot />
  </div>
</template>
