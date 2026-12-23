<script setup lang="ts">
// The slots to choose one from (Kit «SlotTile» as a choice, SlotTiles): a row of five on the first
// level, every slot in the panel's grid on «Tutti gli slot». The quick slot carries «Rapido» on the
// phone (frame r06-g08-tutti-gli-slot-p). The chosen one is the menu's first focus. A slot's time
// as the Saves board writes it, «Oggi, 11:04» (r06-g07).
import { computed } from 'vue'
import { RadioGroupItem } from 'reka-ui'
import type { SlotInfo } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { whenLabel } from '@/i18n/labels'
import { useSay } from '@/i18n/message'
import { Badge, BadgeTone } from '@/design-system/components/badge'
import { ChoiceGroup } from '@/design-system/components/card'
import {
  SlotTile,
  SlotTiles,
  SlotTilesForm,
  SlotTileUse,
} from '@/design-system/components/slot-tile'
import { slotName } from './slots'
import { FocusMark } from './view'

const props = defineProps<{
  slots: SlotInfo[]
  chosen: number
  /** Every slot, in the panel's grid. */
  all?: boolean
  /** The quick slot, marked «Rapido»; none: no mark. */
  quick?: number
}>()
const emit = defineEmits<{ pick: [number] }>()

const { t } = useI18n()
const say = useSay()

const model = computed({
  get: () => String(props.chosen),
  set: v => emit('pick', Number(v)),
})
const form = computed(() => (props.all ? SlotTilesForm.Panel : SlotTilesForm.Strip))
/** The chosen slot: the menu's first focus when it opens, and where a page goes back to. */
const chosenMarks = { [FocusMark.ChosenSlot]: '', [FocusMark.SubInitial]: '' }
</script>

<template>
  <ChoiceGroup v-model="model" :aria-label="t('qm.sec.saves')" as-child>
    <SlotTiles :form="form">
      <RadioGroupItem
        v-for="s in slots"
        :key="s.slot"
        :value="String(s.slot)"
        as-child
        v-bind="s.slot === chosen ? chosenMarks : {}"
      >
        <SlotTile
          :use="SlotTileUse.Choice"
          :name="say(slotName(s.slot))"
          :when="s.savedAt === null ? undefined : whenLabel(s.savedAt)"
          :empty="s.savedAt === null"
        >
          <template v-if="s.thumbUrl" #shot><img :src="s.thumbUrl" alt="" /></template>
          <template v-if="s.slot === quick" #badge
            ><Badge :tone="BadgeTone.Cover">{{ t('qm.quickBadge') }}</Badge></template
          >
        </SlotTile>
      </RadioGroupItem>
    </SlotTiles>
  </ChoiceGroup>
</template>
