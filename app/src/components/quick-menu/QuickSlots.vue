<script setup lang="ts">
// The quick saves on the desktop and the TV (frames r06-g07-menu-rapido-d / -t, r06-g08-tutti-gli-
// slot-d / -t): the slots to choose from (a row of five on the first level, every slot on «Tutti
// gli slot»), then Carica and Salva for the chosen one with their keys (TV: beside the row,
// QuickMenuSaves). A game whose core cannot load states (Trello #93) keeps Carica unavailable with
// the reason under it; with the automatic slot chosen Salva goes and a note says why. A label's
// words are one span, so the Button's gap stands only between them and the keys, and «Carica
// dallo slot 1» has one space, before the tail (a space at the start of a slot is dropped).
import { computed } from 'vue'
import { History, Save } from '@lucide/vue'
import type { SlotInfo, StateLoadBlock } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { stateLoadBlockText } from '@/i18n/labels'
import { Button } from '@/design-system/components/button'
import { FieldNote, Unavailable } from '@/design-system/components/field'
import ShortcutKeys from '@/components/controls/ShortcutKeys.vue'
import {
  QuickMenuActions,
  QuickMenuSaves,
  QuickMenuShort,
} from '@/design-system/components/quick-menu'
import type { MenuHints } from './hints'
import SlotChoices from './SlotChoices.vue'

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

const loadTail = computed(() =>
  props.autoChosen ? t('qm.loadTailAuto') : t('qm.loadTail', { slot: props.chosen }),
)
const loadReason = computed(() => (props.loadBlock ? stateLoadBlockText(props.loadBlock) : ''))
</script>

<template>
  <QuickMenuSaves>
    <SlotChoices :slots="slots" :chosen="chosen" :all="all" @pick="s => emit('pick', s)" />
    <QuickMenuActions>
      <Unavailable v-if="loadBlock" v-slot="{ reasonId }" :reason="loadReason">
        <Button :icon="History" disabled :aria-describedby="reasonId"
          ><span
            >{{ t('qm.load') }} <QuickMenuShort>{{ loadTail }}</QuickMenuShort></span
          ></Button
        >
      </Unavailable>
      <Button v-else :icon="History" :disabled="chosenEmpty" :busy="loading" @click="emit('load')"
        ><span
          >{{ t('qm.load') }} <QuickMenuShort>{{ loadTail }}</QuickMenuShort></span
        ><ShortcutKeys v-if="hints?.load" :keys="hints.load"
      /></Button>
      <Button v-if="!autoChosen" :icon="Save" :busy="saving" @click="emit('save')"
        ><span
          >{{ t('qm.save') }}
          <QuickMenuShort>{{ t('qm.saveTail', { slot: chosen }) }}</QuickMenuShort></span
        ><ShortcutKeys v-if="hints?.save" :keys="hints.save"
      /></Button>
      <FieldNote v-else>{{ t('qm.autoNote') }}</FieldNote>
    </QuickMenuActions>
  </QuickMenuSaves>
</template>
