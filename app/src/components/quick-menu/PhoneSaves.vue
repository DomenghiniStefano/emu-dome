<script setup lang="ts">
// The phone quick menu's «Altro › Tutti gli slot» (frames r06-g08-tutti-gli-slot-p): every slot in
// the panel's grid, the quick one marked «Rapido»; «Rendi rapido» for the chosen slot; where the
// in-game save's backups are; the two undos, always here, unavailable while there is nothing to
// undo; then Carica · Salva for the chosen slot in the action bar at the foot (with the automatic
// slot only «Carica dallo slot automatico»). Carica loads and resumes, like «Carica dallo slot rapido».
import { computed } from 'vue'
import { History, Save, Undo2, Zap } from '@lucide/vue'
import type { SlotInfo, StateLoadBlock } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { stateLoadBlockText } from '@/i18n/labels'
import { ActionBar } from '@/design-system/components/action-bar'
import { Button } from '@/design-system/components/button'
import { FieldNote } from '@/design-system/components/field'
import { ListItem } from '@/design-system/components/list'
import {
  QuickMenuActions,
  QuickMenuPages,
  QuickMenuSection,
  QuickMenuShort,
} from '@/design-system/components/quick-menu'
import BackupRow from './BackupRow.vue'
import { canMakeQuick } from './phoneMenu'
import SlotChoices from './SlotChoices.vue'

const props = defineProps<{
  slots: SlotInfo[]
  chosen: number
  chosenEmpty: boolean
  autoChosen: boolean
  /** The quick slot (Rust's current slot). */
  quickSlot: number
  loadBlock: StateLoadBlock | null
  /** The slot of a load that can be undone (`saves.undo` on), else null. */
  undoLoadSlot: number | null
  /** The slot of the last save that can be undone, else null. */
  lastSaved: number | null
  /** A save asked here is not written yet (Salva turns); a load is running (Carica turns); the
   * undo of a save and of a load are running. */
  saving?: boolean
  loading?: boolean
  undoing?: boolean
  undoingLoad?: boolean
}>()
const emit = defineEmits<{
  pick: [number]
  load: []
  save: []
  makeQuick: []
  undoSave: []
  undoLoad: []
}>()

const { t } = useI18n()

const nothingToUndo = computed(() => props.undoLoadSlot === null && props.lastSaved === null)
const loadOff = computed(() => props.chosenEmpty || props.loadBlock !== null)
</script>

<template>
  <!-- The level's title names it: the frame's section has no title of its own. -->
  <SlotChoices
    :slots="slots"
    :chosen="chosen"
    :quick="quickSlot"
    all
    @pick="s => emit('pick', s)"
  />
  <FieldNote v-if="autoChosen">{{ t('qm.autoNote') }}</FieldNote>
  <template v-else>
    <QuickMenuActions>
      <Button :icon="Zap" :disabled="!canMakeQuick(chosen, quickSlot)" @click="emit('makeQuick')">{{
        t('qm.makeQuick')
      }}</Button>
    </QuickMenuActions>
    <FieldNote v-if="chosen === quickSlot">{{ t('qm.alreadyQuick') }}</FieldNote>
  </template>
  <FieldNote v-if="loadBlock">{{ stateLoadBlockText(loadBlock) }}</FieldNote>
  <BackupRow />
  <!-- The rows set for the game here (the automatic save's period, #475). -->
  <slot />

  <QuickMenuSection :title="t('qm.sec.undo')">
    <QuickMenuPages>
      <ListItem
        :icon="Undo2"
        :title="t('qm.undoLoad')"
        :value="undoLoadSlot === null ? undefined : t('qm.slot', { slot: undoLoadSlot })"
        :disabled="undoLoadSlot === null || undoingLoad"
        @click="emit('undoLoad')"
      />
      <ListItem
        :icon="Undo2"
        :title="t('qm.undoSaveRow')"
        :value="lastSaved === null ? undefined : t('qm.slot', { slot: lastSaved })"
        :disabled="lastSaved === null || undoing"
        @click="emit('undoSave')"
      />
    </QuickMenuPages>
    <FieldNote v-if="nothingToUndo">{{ t('qm.nothingToUndo') }}</FieldNote>
  </QuickMenuSection>

  <ActionBar>
    <Button
      v-if="autoChosen"
      :icon="History"
      :disabled="loadOff"
      :busy="loading"
      @click="emit('load')"
      >{{ t('qm.loadAuto') }}</Button
    >
    <template v-else>
      <Button
        :icon="History"
        :disabled="loadOff"
        :busy="loading"
        :aria-label="t('qm.loadSlot', { slot: chosen })"
        @click="emit('load')"
        >{{ t('qm.load')
        }}<QuickMenuShort> {{ t('qm.loadTail', { slot: chosen }) }}</QuickMenuShort></Button
      >
      <Button
        :icon="Save"
        :busy="saving"
        :aria-label="t('qm.saveSlot', { slot: chosen })"
        @click="emit('save')"
        >{{ t('qm.save')
        }}<QuickMenuShort> {{ t('qm.saveTail', { slot: chosen }) }}</QuickMenuShort></Button
      >
    </template>
  </ActionBar>
</template>
