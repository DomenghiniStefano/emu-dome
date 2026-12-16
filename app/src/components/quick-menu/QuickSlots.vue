<script setup lang="ts">
// The quick saves on the desktop and the TV (frames r06-g07-menu-rapido-d / -t, r06-g08-tutti-gli-
// slot-d / -t): the slots to choose from (a row of five on the first level, every slot on «Tutti
// gli slot»), then Carica and Salva for the chosen one with their keys (TV: beside the row,
// QuickMenuSaves). A game whose core cannot load states (Trello #93) keeps Carica unavailable with
// the reason under it; with the automatic slot chosen Salva goes and a note says why.
import { computed } from 'vue'
import { History, Save } from '@lucide/vue'
import { RadioGroupItem } from 'reka-ui'
import type { SlotInfo, StateLoadBlock } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { slotDateLabel, stateLoadBlockText } from '@/i18n/labels'
import { useSay } from '@/i18n/message'
import { Button } from '@/design-system/components/button'
import { ChoiceGroup } from '@/design-system/components/card'
import { FieldNote, Unavailable } from '@/design-system/components/field'
import { Kbd } from '@/design-system/components/kbd'
import {
  QuickMenuActions,
  QuickMenuSaves,
  QuickMenuShort,
} from '@/design-system/components/quick-menu'
import {
  SlotTile,
  SlotTiles,
  SlotTilesForm,
  SlotTileUse,
} from '@/design-system/components/slot-tile'
import type { MenuHints } from './hints'
import { slotName } from './slots'
import { FocusMark } from './view'

const props = defineProps<{
  slots: SlotInfo[]
  chosen: number
  chosenEmpty: boolean
  autoChosen: boolean
  /** Why loading is off for this game (`GameInfo.stateLoadBlock`): Carica unavailable, the
   * reason under it; Salva still works. */
  loadBlock: StateLoadBlock | null
  /** «Tutti gli slot»: every slot in the panel grid. */
  all?: boolean
  /** A save asked here is not written yet (Salva turns); a load is running (Carica turns). */
  saving?: boolean
  loading?: boolean
  /** The keys of Carica and Salva with the input in use (G12). */
  hints?: MenuHints
}>()
const emit = defineEmits<{ pick: [number]; load: []; save: [] }>()

const { t } = useI18n()
const say = useSay()

const model = computed({
  get: () => String(props.chosen),
  set: v => emit('pick', Number(v)),
})
const form = computed(() => (props.all ? SlotTilesForm.Panel : SlotTilesForm.Strip))
const loadTail = computed(() =>
  props.autoChosen ? t('qm.loadTailAuto') : t('qm.loadTail', { slot: props.chosen }),
)
const loadReason = computed(() => (props.loadBlock ? stateLoadBlockText(props.loadBlock) : ''))
/** The chosen slot: the menu's first focus when it opens, and where a page goes back to. */
const chosenMarks = { [FocusMark.ChosenSlot]: '', [FocusMark.SubInitial]: '' }
</script>

<template>
  <QuickMenuSaves>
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
            :when="s.savedAt === null ? undefined : slotDateLabel(s.savedAt)"
            :empty="s.savedAt === null"
          >
            <template v-if="s.thumbUrl" #shot><img :src="s.thumbUrl" alt="" /></template>
          </SlotTile>
        </RadioGroupItem>
      </SlotTiles>
    </ChoiceGroup>
    <QuickMenuActions>
      <Unavailable v-if="loadBlock" v-slot="{ reasonId }" :reason="loadReason">
        <Button :icon="History" disabled :aria-describedby="reasonId"
          >{{ t('qm.load') }}<QuickMenuShort> {{ loadTail }}</QuickMenuShort></Button
        >
      </Unavailable>
      <Button v-else :icon="History" :disabled="chosenEmpty" :busy="loading" @click="emit('load')"
        >{{ t('qm.load') }}<QuickMenuShort> {{ loadTail }}</QuickMenuShort
        ><Kbd v-if="hints?.load">{{ hints.load }}</Kbd></Button
      >
      <Button v-if="!autoChosen" :icon="Save" :busy="saving" @click="emit('save')"
        >{{ t('qm.save') }}<QuickMenuShort> {{ t('qm.saveTail', { slot: chosen }) }}</QuickMenuShort
        ><Kbd v-if="hints?.save">{{ hints.save }}</Kbd></Button
      >
      <FieldNote v-else>{{ t('qm.autoNote') }}</FieldNote>
    </QuickMenuActions>
  </QuickMenuSaves>
</template>
