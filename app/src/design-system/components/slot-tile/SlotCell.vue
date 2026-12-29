<script setup lang="ts">
// A slot in the quick menu's strip (DS.md §4, `ed-slotcell`): the picture with its tag on it (the
// `tag` slot), the name, when, cut to one line (two in TV). A radio (`value`, Reka's
// RadioGroupItem inside the strip's ChoiceGroup); chosen: the `selected` veil and the 2 `ink` edge.
// `empty`: an outlined frame, «Libero». `more`: the last cell, «Tutti gli slot» (the default
// slot's words) with its grid icon, a button that opens the panel (`open`).
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { LayoutGrid } from '@lucide/vue'
import { RadioGroupItem } from 'reka-ui'
import { cn } from '@/design-system/lib/cn'
import { useDsTexts } from '@/design-system/lib/texts'
import {
  SLOT_CELL_MORE_ICON,
  SLOT_CELL_NAME,
  SLOT_CELL_TAG,
  SLOT_CELL_WHEN,
  slotCellPicVariants,
  slotCellShotVariants,
  slotCellVariants,
} from './variants'

const props = defineProps<{
  name?: string
  when?: string
  empty?: boolean
  value?: string
  more?: boolean
  /** The picture's top kept (a DS game's upper screen). */
  shotTop?: boolean
  /** Ridisegno 2 · 10: the words of the SlotTag in `tag` («Rapido»), said after the name. */
  tags?: string
  class?: HTMLAttributes['class']
}>()
const emit = defineEmits<{ open: [] }>()
const texts = useDsTexts()
const spoken = computed(() =>
  [props.name, props.tags, props.empty ? texts.value.slotFree : props.when]
    .filter(Boolean)
    .join(', '),
)
</script>

<template>
  <button
    v-if="more"
    type="button"
    data-slot="ed-slotcell"
    data-more=""
    :class="cn(slotCellVariants({ more: true }), props.class)"
    @click="emit('open')"
  >
    <LayoutGrid :class="SLOT_CELL_MORE_ICON" aria-hidden="true" /><span><slot /></span>
  </button>
  <RadioGroupItem
    v-else
    :value="value ?? ''"
    data-slot="ed-slotcell"
    :aria-label="spoken"
    :class="cn(slotCellVariants({ more: false }), props.class)"
  >
    <span data-slot="ed-slotcell__shot" :class="slotCellShotVariants({ empty })" aria-hidden="true">
      <span v-if="!empty" :class="slotCellPicVariants({ top: shotTop })"><slot name="shot" /></span>
      <span v-if="$slots.tag" data-slot="ed-slotcell__tag" :class="SLOT_CELL_TAG"
        ><slot name="tag"
      /></span>
    </span>
    <span data-slot="ed-slotcell__name" :class="SLOT_CELL_NAME" aria-hidden="true">{{ name }}</span>
    <span data-slot="ed-slotcell__when" :class="SLOT_CELL_WHEN" aria-hidden="true">{{
      empty ? texts.slotFree : when
    }}</span>
  </RadioGroupItem>
</template>
