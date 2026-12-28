<script setup lang="ts">
// «Tutti gli slot» (DS.md «SlotRow», frames a06-0xx): every slot from the newest, one «Slot libero»
// at the end (slots.ts `slotsByNewest`, `freeSlot`), a radio group named «Slot». The automatic slot tagged with
// its period («Ogni 5 minuti»), the quick one «Rapido»; the chosen full slot that is not the quick
// one offers «Rendi rapido». A slot just saved climbs to the top (SlotList's FLIP, 280).
import { computed } from 'vue'
import { Zap } from '@lucide/vue'
import { isAutoSlot, type SlotInfo } from '@/emu'
import { backendKey, useI18n } from '@/i18n/typed'
import { whenLabel } from '@/i18n/labels'
import { useSay } from '@/i18n/message'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { ChoiceGroup } from '@/design-system/components/card'
import { SlotList, SlotRow, SlotTag, SlotTagKind } from '@/design-system/components/slot-tile'
import { slotName, slotsByNewest } from './slots'
import { FocusMark } from './view'

const props = defineProps<{
  slots: SlotInfo[]
  chosen: number
  quick: number
  /** The one «Slot libero» (slots.ts `freeSlot`), null with none. */
  free: number | null
  /** `saves.autoq`'s option id («5min»): the automatic slot's tag; null when it is off. */
  autoEvery: string | null
  /** The phone's sheet and side panel: the compact rows. */
  compact?: boolean
}>()
const emit = defineEmits<{ pick: [number]; makeQuick: [] }>()

const { t } = useI18n()
const say = useSay()
const ordered = computed(() => slotsByNewest(props.slots, props.free))
const model = computed({
  get: () => String(props.chosen),
  set: v => emit('pick', Number(v)),
})
const autoTag = computed(() =>
  props.autoEvery ? t(backendKey(`settings.saves.autoq.option.${props.autoEvery}`)) : null,
)
const tagOf = (s: SlotInfo) =>
  isAutoSlot(s.slot) ? autoTag.value : s.slot === props.quick ? t('qm.quickBadge') : null
const canMakeQuick = (s: SlotInfo) =>
  s.slot === props.chosen && s.savedAt !== null && !isAutoSlot(s.slot) && s.slot !== props.quick
const chosenMarks = { [FocusMark.ChosenSlot]: '', [FocusMark.SubInitial]: '' }
</script>

<template>
  <ChoiceGroup v-model="model" :aria-label="t('qm.slotsLabel')" as-child>
    <SlotList :items="ordered" :item-key="s => s.slot" :compact="compact">
      <template #row="{ item: s }">
        <SlotRow
          v-bind="s.slot === chosen ? chosenMarks : {}"
          :value="String(s.slot)"
          :name="say(slotName(s.slot))"
          :when="s.savedAt === null ? undefined : whenLabel(s.savedAt)"
          :empty="s.savedAt === null"
          :tags="tagOf(s) ?? undefined"
        >
          <template v-if="s.thumbUrl" #shot><img :src="s.thumbUrl" alt="" /></template>
          <template v-if="tagOf(s)" #tags
            ><SlotTag :kind="isAutoSlot(s.slot) ? SlotTagKind.Auto : SlotTagKind.Quick">{{
              tagOf(s)
            }}</SlotTag></template
          >
          <template v-if="canMakeQuick(s)" #action>
            <Button
              :emphasis="ButtonEmphasis.Low"
              :size="ButtonSize.Small"
              :icon="Zap"
              @click="emit('makeQuick')"
              >{{ t('qm.makeQuick') }}</Button
            >
          </template>
        </SlotRow>
      </template>
    </SlotList>
  </ChoiceGroup>
</template>
