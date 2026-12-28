<script setup lang="ts">
// The strip of slots in the base on the computer and in TV (frame a06-240, DS.md «SlotStrip»):
// Automatico and the quick slot by date, then the free slot (slots.ts `stripSlots`: the chosen one
// always among them), the quick slot tagged «Rapido», then «Tutti gli slot»; after a save the cells
// move to their new places (SlotStrip's FLIP). A radio group named «Slot»; the chosen cell is the menu's first focus.
import { computed } from 'vue'
import type { SlotInfo } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { whenLabel } from '@/i18n/labels'
import { useSay } from '@/i18n/message'
import { ChoiceGroup } from '@/design-system/components/card'
import { SlotCell, SlotStrip, SlotTag, SlotTagKind } from '@/design-system/components/slot-tile'
import { slotName } from './slots'
import { FocusMark, openerMark } from './view'

const props = defineProps<{
  slots: SlotInfo[]
  chosen: number
  /** The quick slot (the controller shortcuts' and F1 / F4's), tagged «Rapido». */
  quick: number
}>()
const emit = defineEmits<{ pick: [number]; all: [] }>()

const { t } = useI18n()
const say = useSay()
const model = computed({
  get: () => String(props.chosen),
  set: v => emit('pick', Number(v)),
})
const chosenMarks = { [FocusMark.ChosenSlot]: '', [FocusMark.SubInitial]: '' }
</script>

<template>
  <ChoiceGroup v-model="model" :aria-label="t('qm.slotsLabel')" as-child>
    <SlotStrip :order="slots.map(s => s.slot)">
      <SlotCell
        v-for="s in slots"
        :key="s.slot"
        v-bind="s.slot === chosen ? chosenMarks : {}"
        :value="String(s.slot)"
        :name="say(slotName(s.slot))"
        :when="s.savedAt === null ? undefined : whenLabel(s.savedAt)"
        :empty="s.savedAt === null"
        :tags="s.slot === quick ? t('qm.quickBadge') : undefined"
      >
        <template v-if="s.thumbUrl" #shot><img :src="s.thumbUrl" alt="" /></template>
        <template v-if="s.slot === quick" #tag
          ><SlotTag :kind="SlotTagKind.Quick">{{ t('qm.quickBadge') }}</SlotTag></template
        >
      </SlotCell>
      <SlotCell more v-bind="openerMark('all-slots')" @open="emit('all')">{{
        t('qm.allSlots')
      }}</SlotCell>
    </SlotStrip>
  </ChoiceGroup>
</template>
