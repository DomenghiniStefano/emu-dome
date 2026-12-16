<script setup lang="ts">
// A save slot (Kit «SlotTile»): the picture of the moment, the name, when. The same in the Saves,
// the game's details and the quick menu.
//
// - `use`: `Card` (an `article`, its actions in the `actions` slot: «Carica» Medium, «…» Low) or
//   `Choice` (the quick menu's row: a <button> the caller puts `as-child` under Reka's
//   RadioGroupItem in a ChoiceGroup, so the d-pad moves over the row and A chooses; chosen, the
//   check in the corner).
// - `shot` slot: the game's screen (an <img> or anything that fills the frame); without it the
//   `save` glyph. `badge` slot: a cover Badge on the picture («Rapido»).
// - `when`: already written for the language («Oggi, 18:32»). `empty`: the slot holds nothing: the
//   well with `plus`, and «Vuoto» in place of `when`.
// - `warning`: «Potrebbe non caricarsi», with the triangle, on as many lines as it needs.
import type { HTMLAttributes } from 'vue'
import { computed, useSlots } from 'vue'
import { Check, Plus, Save } from '@lucide/vue'
import { FieldNote, NoteTone } from '@/design-system/components/field'
import { cn } from '@/design-system/lib/cn'
import { useDsTexts } from '@/design-system/lib/texts'
import {
  SLOT_ACTIONS,
  SLOT_BADGE,
  SLOT_CHECK,
  SLOT_CHECK_GLYPH,
  SLOT_GLYPH,
  SLOT_NAME,
  SLOT_PICTURE,
  SLOT_WHEN,
  SlotTileUse,
  slotShotVariants,
  slotTileVariants,
} from './variants'

const props = withDefaults(
  defineProps<{
    name: string
    when?: string
    empty?: boolean
    warning?: string
    use?: SlotTileUse
    class?: HTMLAttributes['class']
  }>(),
  { use: SlotTileUse.Card },
)
const slots = useSlots()
const texts = useDsTexts()

const choice = computed(() => props.use === SlotTileUse.Choice)
const look = computed(() => (props.empty ? 'empty' : slots.shot ? 'picture' : 'none'))
</script>

<template>
  <component
    :is="choice ? 'button' : 'article'"
    :type="choice ? 'button' : undefined"
    data-slot="ed-slot"
    :data-ring="choice ? '' : undefined"
    :class="cn(slotTileVariants({ use }), props.class)"
  >
    <span data-slot="ed-slot__shot" :class="slotShotVariants({ look })" aria-hidden="true">
      <Plus v-if="empty" :class="SLOT_GLYPH" />
      <span v-else-if="$slots.shot" :class="SLOT_PICTURE"><slot name="shot" /></span>
      <Save v-else data-slot="ed-slot__glyph" :class="SLOT_GLYPH" />
      <span v-if="$slots.badge" :class="SLOT_BADGE"><slot name="badge" /></span>
    </span>
    <span v-if="choice" data-slot="ed-slot__check" :class="SLOT_CHECK" aria-hidden="true">
      <Check :class="SLOT_CHECK_GLYPH" />
    </span>
    <component :is="choice ? 'span' : 'h4'" data-slot="ed-slot__name" :class="SLOT_NAME">{{
      name
    }}</component>
    <span v-if="empty || when" data-slot="ed-slot__when" :class="SLOT_WHEN">{{
      empty ? texts.slotEmpty : when
    }}</span>
    <FieldNote v-if="warning" :as="choice ? 'span' : 'p'" :tone="NoteTone.Warning">{{
      warning
    }}</FieldNote>
    <div v-if="$slots.actions && !choice" data-slot="ed-slot__actions" :class="SLOT_ACTIONS">
      <slot name="actions" />
    </div>
  </component>
</template>
