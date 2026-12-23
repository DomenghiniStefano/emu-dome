<script setup lang="ts">
// The phone's first level (frames r06-g07-menu-rapido-p / -l): Carica · Salva on the quick slot
// and «Riprendi» (the one High; on its side the panel puts it last, at the bottom), then the tools
// («Riavvolgi», «Veloce», «Muto», «Chiudi», «Altro») and below them the slot (the changes «in
// prova»). A save's or a load's outcome is a Snackbar
// (QuickMenu.vue). What each control does is QuickMenu.vue's.
import { computed } from 'vue'
import { History, Play, Save } from '@lucide/vue'
import type { SlotInfo, StateLoadBlock } from '@/emu'
import { useI18n } from '@/i18n/typed'
import { useSay } from '@/i18n/message'
import { stateLoadBlockText } from '@/i18n/labels'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { FieldNote } from '@/design-system/components/field'
import { QuickMenuActions, QuickMenuTile } from '@/design-system/components/quick-menu'
import { ToolTile, ToolTiles, ToolTilesColumns } from '@/design-system/components/tool-tiles'
import type { StripButton, StripId } from './phoneMenu'
import { isEmptySlot, slotName } from './slots'
import { FocusMark, openerMark } from './view'

const props = defineProps<{
  /** The phone on its side: «Riprendi» out of the tiles, last in the panel. */
  side?: boolean
  /** The quick slot (Rust's current slot) and what it holds (undefined: not listed). */
  quickSlot: number
  quickInfo: SlotInfo | undefined
  loadBlock: StateLoadBlock | null
  strip: StripButton[]
  saving?: boolean
  loading?: boolean
}>()
const emit = defineEmits<{
  quickSave: []
  quickLoad: []
  resume: []
  strip: [StripId, Event]
}>()

const { t } = useI18n()
const say = useSay()

const slotNote = computed(() => say(slotName(props.quickSlot)))
const loadOff = computed(() => isEmptySlot(props.quickInfo) || props.loadBlock !== null)
const columns = computed(() =>
  props.strip.length === 5 ? ToolTilesColumns.Five : ToolTilesColumns.Four,
)
/** «Riprendi»: the focus starts there (#381, B1). */
const resumeMarks = { 'data-nav-initial': '', [FocusMark.Resume]: '' }
</script>

<template>
  <QuickMenuActions tiles>
    <QuickMenuTile
      :icon="History"
      :label="t('qm.load')"
      :note="slotNote"
      :disabled="loadOff"
      :busy="loading"
      @click="emit('quickLoad')"
    />
    <QuickMenuTile
      :icon="Save"
      :label="t('qm.save')"
      :note="slotNote"
      :busy="saving"
      @click="emit('quickSave')"
    />
    <QuickMenuTile
      v-if="!side"
      v-bind="resumeMarks"
      :icon="Play"
      :label="t('qm.resumeShort')"
      high
      @click="emit('resume')"
    />
  </QuickMenuActions>
  <FieldNote v-if="loadBlock">{{ stateLoadBlockText(loadBlock) }}</FieldNote>
  <ToolTiles :columns="columns" :aria-label="t('qm.sec.tools')">
    <ToolTile
      v-for="b in strip"
      :key="b.id"
      v-bind="openerMark(b.id)"
      :icon="b.icon"
      :label="t(b.label)"
      :aria-label="b.name ? t(b.name) : undefined"
      :pressed="b.pressed"
      @click="emit('strip', b.id, $event)"
    />
  </ToolTiles>
  <!-- Below the tools (frame r06-g07-menu-rapido-p): the changes «in prova», when there are any. -->
  <slot />
  <!-- On its side «Riprendi» is the panel's last child: the Side form puts it at the bottom. -->
  <Button
    v-if="side"
    v-bind="resumeMarks"
    :emphasis="ButtonEmphasis.High"
    :icon="Play"
    @click="emit('resume')"
    >{{ t('qm.resumeShort') }}</Button
  >
</template>
