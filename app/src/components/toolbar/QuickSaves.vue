<script setup lang="ts">
// Quick saves (G07 on the main screen, G08 «Altri slot e salvataggi»): the slots to choose from,
// Carica and Salva for the chosen one, the line a save made here leaves with its «Annulla», and on
// G08 where the in-game save's backups are. A game whose core cannot load states (Trello #93)
// keeps Carica disabled with the reason.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ArchiveRestore, RotateCcw, Save, Undo2 } from '@lucide/vue'
import type { SlotInfo, StateLoadBlock } from '@/emu'
import { stateLoadBlockText } from '@/i18n/labels'
import {
  Button,
  ButtonFade,
  ButtonSize,
  ButtonVariant,
} from '@/design-system-legacy/components/button'
import { Kbd, KbdSize, KbdVariant } from '@/design-system-legacy/components/kbd'
import type { MenuHints } from '@/components/quick-menu/hints'
import PageRow from './PageRow.vue'
import QuickSlotTile from './QuickSlotTile.vue'
import { loadLabel } from '@/components/quick-menu/slots'
import { useSay } from '@/i18n/message'
import { FocusMark, QuickMenuView, openerMark } from '@/components/quick-menu/view'
import { LabelledBlock } from '@/design-system-legacy/components/labelled-block'

const props = defineProps<{
  slots: SlotInfo[]
  chosen: number
  chosenEmpty: boolean
  autoChosen: boolean
  /** The slot a save made here went to, while its «Annulla» is offered. */
  savedSlot: number | null
  /** Why loading is off for this game (`GameInfo.stateLoadBlock`, Trello #93): Carica disabled
   * with the reason under it; Salva still works. */
  loadBlock: StateLoadBlock | null
  /** G08: every slot, and the backups' row. */
  all?: boolean
  touch?: boolean
  /** A save asked here is not written yet (Salva turns); a load is running (Carica turns); the
   * «Annulla» of a save is running. */
  saving?: boolean
  loading?: boolean
  undoing?: boolean
  /** The keys at the right of Carica, Salva and the slots, with the input in use (G12). */
  hints?: MenuHints
}>()
const emit = defineEmits<{
  pick: [number]
  more: [Event]
  load: []
  save: []
  undoSave: []
}>()

const { t } = useI18n()
const say = useSay()
/** Every slot (G08) in rows of four, the main screen's five in one row; three on the phone. */
const columns = computed(() => (props.all ? 'grid-cols-4' : 'grid-cols-5'))
const moreMark = { [FocusMark.MoreSlots]: '', ...openerMark(QuickMenuView.Slots) }
</script>

<template>
  <LabelledBlock :title="all ? undefined : t('qm.savesTitle')" :aria-label="t('qm.savesTitle')">
    <template v-if="!all" #aside>
      <Kbd v-if="hints?.slots" :variant="KbdVariant.Hint" :size="KbdSize.Small">
        {{ hints.slots }}
      </Kbd>
      <Button
        v-bind="moreMark"
        :variant="ButtonVariant.Text"
        :size="ButtonSize.LabelLink"
        @click="emit('more', $event)"
      >
        {{ touch ? t('qm.moreShort') : t('qm.more') }}
      </Button>
    </template>
    <div
      class="grid gap-legacy-8 touch:grid-cols-3"
      :class="columns"
      role="radiogroup"
      :aria-label="t('qm.slotsLabel')"
    >
      <QuickSlotTile
        v-for="s in slots"
        :key="s.slot"
        :info="s"
        :chosen="s.slot === chosen"
        @pick="emit('pick', s.slot)"
      />
    </div>
    <div class="grid grid-cols-[1fr_1fr] gap-legacy-8">
      <Button
        :variant="ButtonVariant.Soft"
        :size="ButtonSize.Menu"
        :fade="ButtonFade.Dim"
        class="min-w-legacy-0"
        :disabled="chosenEmpty || loadBlock !== null"
        :icon="RotateCcw"
        :loading="loading"
        @click="emit('load')"
      >
        {{ say(loadLabel(chosen, chosenEmpty)) }}
        <Kbd v-if="hints?.load" :variant="KbdVariant.Hint" :size="KbdSize.Small">
          {{ hints.load }}
        </Kbd>
      </Button>
      <span
        v-if="autoChosen"
        class="flex items-center justify-center self-stretch rounded-legacy-control border border-dashed border-legacy-line-strong px-legacy-8 text-center text-legacy-caption-inline text-legacy-ink-muted"
      >
        {{ t('qm.autoUpdates') }}
      </span>
      <Button
        v-else
        :variant="ButtonVariant.Soft"
        :size="ButtonSize.Menu"
        class="min-w-legacy-0"
        :icon="Save"
        :loading="saving"
        @click="emit('save')"
      >
        {{ t('qm.saveSlot', { slot: chosen }) }}
        <Kbd v-if="hints?.save" :variant="KbdVariant.Hint" :size="KbdSize.Small">
          {{ hints.save }}
        </Kbd>
      </Button>
    </div>
    <span v-if="loadBlock !== null" class="text-legacy-caption text-legacy-ink-muted">
      {{ stateLoadBlockText(loadBlock) }}
    </span>
    <div
      v-if="savedSlot !== null"
      class="flex min-h-legacy-20 items-center gap-legacy-8 font-legacy-medium text-legacy-success"
      role="status"
    >
      {{ t('qm.saved', { slot: savedSlot }) }}
      <Button
        :variant="ButtonVariant.Link"
        :size="ButtonSize.Text"
        class="mx-legacy-4"
        :icon="Undo2"
        :loading="undoing"
        @click="emit('undoSave')"
      >
        {{ t('qm.undoSave') }}
      </Button>
    </div>
    <!-- G08: the in-game save's backups live in Saves (V04), with the game closed. -->
    <template v-if="all">
      <PageRow :icon="ArchiveRestore" :label="t('qm.backup')" disabled />
      <span class="text-legacy-caption text-legacy-ink-muted">{{ t('qm.backupNotHere') }}</span>
    </template>
  </LabelledBlock>
</template>
