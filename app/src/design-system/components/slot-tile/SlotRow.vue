<script setup lang="ts">
// A save slot in a SlotList (DS.md §4, `ed-slotrow`): its picture, its name with its tags (the
// `tags` slot: SlotTags), when, and a warning; full rows 52 · 64 · 104 tall, empty ones low.
//
// - In the quick menu (`value`): a radio over the whole row (Reka's RadioGroupItem, inside the
//   caller's ChoiceGroup), named by the slot and its time; chosen: the `selected` veil, the 2 `ink`
//   edge, the check in `accent` at its end. `action` slot: «Rendi rapido», a Low under «quando» on
//   the chosen row.
// - In the game's details (the list's `Game` form): the whole row a button that opens the slot
//   (`open`, «Apri Slot 1, ieri, 13:15»), then «Gioca da qui» (`play`) and the `more` slot (the
//   screen's Menu behind «…», «Altre azioni: Slot 1»). Empty slots are not shown there.
// - `shot` slot: the game's screen (an <img>), its middle kept, its top with `shotTop`. `empty`: «Slot 3 · Vuoto» on one line.
// - `hidden`: past the game's list's 3 newest while it is closed (the list's `row` slot gives it).
import type { HTMLAttributes } from 'vue'
import { computed, inject, ref } from 'vue'
import { Check, Play, TriangleAlert } from '@lucide/vue'
import { RadioGroupItem } from 'reka-ui'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { named } from '@/design-system/components/game'
import { cn } from '@/design-system/lib/cn'
import { useDsTexts } from '@/design-system/lib/texts'
import { SLOT_LIST_FORM } from './slotList'
import {
  SLOT_ROW_CHECK,
  SLOT_ROW_CHECK_GLYPH,
  SLOT_ROW_HIT,
  SLOT_ROW_NAME,
  SLOT_ROW_WARN,
  SLOT_ROW_WARN_ICON,
  SLOT_ROW_WHEN,
  SlotListForm,
  slotRowTextVariants,
  slotRowShotVariants,
  slotRowTrailVariants,
  slotRowVariants,
} from './variants'

const props = defineProps<{
  name: string
  when?: string
  empty?: boolean
  warning?: string
  /** The radio's value in the quick menu's choice. */
  value?: string
  hidden?: boolean
  /** The picture's top kept (a DS game's upper screen). */
  shotTop?: boolean
  class?: HTMLAttributes['class']
}>()
const emit = defineEmits<{ open: []; play: [] }>()
const texts = useDsTexts()
const form = inject(SLOT_LIST_FORM, ref(SlotListForm.Menu))
const game = computed(() => form.value === SlotListForm.Game)
const choice = computed(() => !game.value && props.value !== undefined)
const spoken = computed(() =>
  [props.name, props.empty ? texts.value.slotEmpty : props.when, props.warning]
    .filter(Boolean)
    .join(', '),
)
</script>

<template>
  <div
    data-slot="ed-slotrow"
    :data-empty="empty ? '' : undefined"
    :role="game ? 'listitem' : undefined"
    :hidden="hidden || undefined"
    :class="cn(slotRowVariants({ empty, game }), hidden && 'hidden', props.class)"
  >
    <button
      v-if="game"
      type="button"
      data-slot="ed-slotrow__hit"
      :aria-label="named(texts.slotOpen, { name, when: when ?? '' })"
      :class="SLOT_ROW_HIT"
      @click="emit('open')"
    ></button>
    <RadioGroupItem v-else-if="choice" :value="value!" as-child>
      <button
        type="button"
        data-slot="ed-slotrow__hit"
        :aria-label="spoken"
        :class="SLOT_ROW_HIT"
      ></button>
    </RadioGroupItem>
    <span
      v-if="!empty"
      data-slot="ed-slotrow__shot"
      :class="slotRowShotVariants({ top: shotTop })"
      aria-hidden="true"
      ><slot name="shot"
    /></span>
    <span data-slot="ed-slotrow__text" :class="slotRowTextVariants({ empty })">
      <span data-slot="ed-slotrow__name" :class="SLOT_ROW_NAME"
        >{{ name }}<slot name="tags"
      /></span>
      <span data-slot="ed-slotrow__when" :class="SLOT_ROW_WHEN">{{
        empty ? texts.slotEmpty : when
      }}</span>
      <span v-if="warning" data-slot="ed-slotrow__warn" :class="SLOT_ROW_WARN"
        ><TriangleAlert :class="SLOT_ROW_WARN_ICON" aria-hidden="true" />{{ warning }}</span
      >
      <slot name="action" />
    </span>
    <span data-slot="ed-slotrow__trail" :class="slotRowTrailVariants({ game })">
      <template v-if="game">
        <Button
          :emphasis="ButtonEmphasis.Low"
          :icon="Play"
          :label="named(texts.slotPlayHere, { name })"
          @click="emit('play')"
        />
        <slot name="more" />
      </template>
      <span
        v-else-if="choice"
        data-slot="ed-slotrow__check"
        :class="SLOT_ROW_CHECK"
        aria-hidden="true"
        ><Check :class="SLOT_ROW_CHECK_GLYPH"
      /></span>
    </span>
  </div>
</template>
