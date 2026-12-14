<script setup lang="ts">
// The phone pause's foot (#381; owner, 2026-11-22, proposal «A»): the strip of the switches the
// phone has no keys for («Accelera», «Silenzia», «Cattura», «Chiudi il gioco» in danger ink), then
// «Salva rapido», «Carica rapido» on the quick slot and «Riprendi», the sheet's only amber, under
// the thumbs, upright and on its side. Above them, while there is one, the line of a save made
// here or of a load that can be undone (PhoneNotice: out of the panel's flow). What each does is QuickMenu.vue's.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Play, RotateCcw, Save } from '@lucide/vue'
import type { SlotInfo, StateLoadBlock } from '@/emu'
import { slotTimeLabel, stateLoadBlockText } from '@/i18n/labels'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import PhoneNotice from './PhoneNotice.vue'
import SavedLine from './SavedLine.vue'
import UndoLoadBanner from './UndoLoadBanner.vue'
import type { StripButton, StripId } from './phoneMenu'
import { isEmptySlot } from './slots'
import { FocusMark } from './view'

const props = defineProps<{
  /** On its side (300 px): the tiles' short names, so each fits whole. */
  side?: boolean
  /** The quick slot (Rust's current slot) and what it holds (undefined: not listed). */
  quickSlot: number
  quickInfo: SlotInfo | undefined
  /** Why loading is off for this game (Trello #93): «Carica rapido» disabled, the reason under. */
  loadBlock: StateLoadBlock | null
  strip: StripButton[]
  /** A save made here, while its «Annulla» is offered. */
  saved: { slot: number; thumb: string | null } | null
  /** A load that can be undone («Caricato lo slot 2»), else null. */
  undoLoadText: string | null
  /** A save asked here is not written yet («Salva rapido» turns); a load is running («Carica
   * rapido» turns); the «Annulla» of a save and of a load are running. */
  saving?: boolean
  loading?: boolean
  undoing?: boolean
  undoingLoad?: boolean
}>()
const emit = defineEmits<{
  quickSave: []
  quickLoad: []
  resume: []
  undoSave: []
  undoLoad: []
  strip: [StripId, Event]
}>()

const { t } = useI18n()

const empty = computed(() => isEmptySlot(props.quickInfo))
const loadOff = computed(() => empty.value || props.loadBlock !== null)
const loadLine = computed(() =>
  empty.value
    ? t('qm.emptySlot', { slot: props.quickSlot })
    : t('qm.slotWhen', {
        slot: props.quickSlot,
        when: slotTimeLabel(props.quickInfo?.savedAt ?? 0),
      }),
)
/** «Riprendi»: the focus starts there (#381, B1). */
const resumeMark = { 'data-nav-initial': '', [FocusMark.Resume]: '' }
</script>

<template>
  <PhoneNotice v-if="undoLoadText || saved" :side="side">
    <UndoLoadBanner
      v-if="undoLoadText"
      :text="undoLoadText"
      :undoing="undoingLoad"
      @undo="emit('undoLoad')"
    />
    <SavedLine
      v-else-if="saved"
      :saved="saved.slot"
      :thumb="saved.thumb"
      :undoing="undoing"
      @undo="emit('undoSave')"
    />
  </PhoneNotice>

  <nav class="flex gap-legacy-4" :aria-label="t('qm.toolsTitle')">
    <Button
      v-for="b in strip"
      :key="b.id"
      :variant="b.danger ? ButtonVariant.StripDanger : ButtonVariant.Strip"
      :size="ButtonSize.Strip"
      :icon="b.icon"
      :aria-pressed="b.pressed"
      :aria-label="b.name ? t(b.name) : undefined"
      @click="emit('strip', b.id, $event)"
    >
      <span class="max-w-full truncate">{{ t(b.label) }}</span>
    </Button>
  </nav>

  <div class="grid grid-cols-3 gap-legacy-8">
    <Button
      v-bind="{ [FocusMark.ChosenSlot]: '' }"
      :variant="ButtonVariant.Soft"
      :size="ButtonSize.QuickTile"
      :icon="Save"
      :loading="saving"
      @click="emit('quickSave')"
    >
      <span v-if="side" class="truncate font-legacy-semibold">{{ t('qm.save') }}</span>
      <span v-else class="flex max-w-full min-w-legacy-0 flex-col">
        <span class="truncate font-legacy-semibold">{{ t('qm.quickSave') }}</span>
        <span class="truncate text-legacy-fine text-legacy-ink-muted">{{
          t('qm.slot', { slot: quickSlot })
        }}</span>
      </span>
    </Button>
    <Button
      :variant="ButtonVariant.Soft"
      :size="ButtonSize.QuickTile"
      :icon="RotateCcw"
      :disabled="loadOff"
      :loading="loading"
      @click="emit('quickLoad')"
    >
      <span v-if="side" class="truncate font-legacy-semibold">{{ t('qm.load') }}</span>
      <span v-else class="flex max-w-full min-w-legacy-0 flex-col">
        <span class="truncate font-legacy-semibold">{{ t('qm.quickLoad') }}</span>
        <span class="truncate text-legacy-fine text-legacy-ink-muted tabular-nums">{{
          loadLine
        }}</span>
      </span>
    </Button>
    <Button
      v-bind="resumeMark"
      :variant="ButtonVariant.Primary"
      :size="ButtonSize.QuickTile"
      :icon="Play"
      icon-filled
      @click="emit('resume')"
    >
      <span class="truncate">{{ t('qm.resumeShort') }}</span>
    </Button>
  </div>

  <span v-if="loadBlock !== null" class="text-legacy-caption text-legacy-ink-muted">
    {{ stateLoadBlockText(loadBlock) }}
  </span>
</template>
