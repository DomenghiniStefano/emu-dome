<script setup lang="ts">
// Carica · Salva in the menu's base (frames a06-000, a06-004, a06-042, a06-240): each a command
// with the chosen slot in its note («Slot 1 · ieri, 13:15», «Sullo slot 1», «Slot libero»), the
// key that does the same after it (not on the phone). While a load can be undone, «Annulla» takes
// Carica's place («Il caricamento»; on the computer and in TV «Annulla il caricamento», the slot
// under it). A game whose core cannot load states keeps Carica unavailable with the reason; the
// automatic slot is written only by EmuDome, so Salva is unavailable with it chosen.
import { computed } from 'vue'
import { Save, Undo2, Upload } from '@lucide/vue'
import { isAutoSlot, type SlotInfo, type StateLoadBlock } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { stateLoadBlockText, whenLabel } from '@/i18n/labels'
import { useSay } from '@/i18n/message'
import { Unavailable } from '@/design-system/components/field'
import { QuickMenuAction, QuickMenuActions } from '@/design-system/components/quick-menu'
import ShortcutKeys from '@/components/controls/ShortcutKeys.vue'
import type { MenuHints } from './hints'
import { slotName } from './slots'
import { FocusMark } from './view'

const props = defineProps<{
  chosen: number
  info: SlotInfo | undefined
  loadBlock: StateLoadBlock | null
  /** A load that can be undone: its slot, else null. */
  undoLoad: number | null
  /** The phone: short words, no keys. */
  phone: boolean
  /** The phone on its side: the time alone under Carica. */
  row?: boolean
  saving?: boolean
  loading?: boolean
  undoing?: boolean
  hints?: MenuHints
}>()
const emit = defineEmits<{ load: []; save: []; undoLoad: [] }>()

const { t } = useI18n()
const say = useSay()
const auto = computed(() => isAutoSlot(props.chosen))
const empty = computed(() => !props.info || props.info.savedAt === null)
const name = computed(() => say(slotName(props.chosen)))

/** «Slot 1 · ieri, 13:15»; on its side «Ieri, 13:15»; empty «Slot libero». */
const loadNote = computed(() => {
  const at = props.info?.savedAt
  if (at === null || at === undefined) return t('qm.slotFree')
  const when = whenLabel(at)
  if (props.row) return when
  return t('qm.loadNote', {
    name: name.value,
    when: when.charAt(0).toLocaleLowerCase() + when.slice(1),
  })
})
const saveNote = computed(() =>
  auto.value
    ? t('qm.slotAuto')
    : empty.value
      ? t('qm.slotFree')
      : t('qm.saveOn', { slot: props.chosen }),
)
const undoName = computed(() =>
  props.undoLoad === null
    ? ''
    : isAutoSlot(props.undoLoad)
      ? t('qm.undoLoadNameAuto')
      : t('qm.undoLoadName', { slot: props.undoLoad }),
)
const loadMark = { [FocusMark.Load]: '' }
const loadReason = computed(() => (props.loadBlock ? stateLoadBlockText(props.loadBlock) : ''))
</script>

<template>
  <QuickMenuActions>
    <QuickMenuAction
      v-if="undoLoad !== null"
      :icon="Undo2"
      :label="phone ? t('qm.undoShort') : t('qm.undoLoad')"
      :note="phone ? t('qm.undoLoadNote') : say(slotName(undoLoad))"
      v-bind="loadMark"
      :aria-label="undoName"
      :busy="undoing"
      @click="emit('undoLoad')"
    />
    <Unavailable v-else-if="loadBlock" v-slot="{ reasonId }" :reason="loadReason">
      <QuickMenuAction
        :icon="Upload"
        :label="t('qm.load')"
        :note="loadNote"
        disabled
        :aria-describedby="reasonId"
      />
    </Unavailable>
    <QuickMenuAction
      v-else
      :icon="Upload"
      :label="t('qm.load')"
      :note="loadNote"
      v-bind="loadMark"
      :disabled="empty"
      :busy="loading"
      @click="emit('load')"
      ><ShortcutKeys v-if="!phone && hints?.load" :keys="hints.load"
    /></QuickMenuAction>
    <Unavailable v-if="auto" v-slot="{ reasonId }" :reason="t('qm.autoNote')">
      <QuickMenuAction
        :icon="Save"
        :label="t('qm.save')"
        :note="saveNote"
        disabled
        :aria-describedby="reasonId"
      />
    </Unavailable>
    <QuickMenuAction
      v-else
      :icon="Save"
      :label="t('qm.save')"
      :note="saveNote"
      :aria-label="empty ? t('qm.saveSlot', { slot: chosen }) : undefined"
      :busy="saving"
      @click="emit('save')"
      ><ShortcutKeys v-if="!phone && hints?.save" :keys="hints.save"
    /></QuickMenuAction>
  </QuickMenuActions>
</template>
