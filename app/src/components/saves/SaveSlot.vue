<script setup lang="ts">
// One quick-save slot of a game in Saves (r08-v02, r08-v03): the SlotTile (the picture of the
// moment, the name, when, «Potrebbe non caricarsi» when an older core made it) with its Low icons
// «Gioca da qui: …» and «Altre azioni: …». An empty slot shows «Vuoto» and no actions.
// - «…» on a slot: the Menu «Esporta…», then «Elimina lo slot…» (Danger), which asks X04 first
//   while `general.confirmdel` is on (askBeforeDelete.ts); a deleted slot cannot be recovered, so
//   the Snackbar says it with no «Annulla».
// - «…» on Automatico, which cannot be deleted (EmuDome fills it by itself): its details (V03
//   «Slot automatico»): the picture, when and how big, «Si aggiorna da solo mentre giochi.»,
//   «Esporta…» and «Gioca da qui».
// Controller / keyboard: the Menu and the Dialogs open their own nav scope; B / Esc close them and
// the focus goes back to the «…».
// Ridisegno 2 · 08 (`row`): the same slot as a SlotRow in the game details' SlotList (package
// SCHERMATE.md «L04 / L05»): the whole row opens its details (V03, for every slot: the automatic
// one with its sentence), then «Gioca da qui» and the same «…»; Start in TV (nav.ts's
// `contextmenu`) opens the «…» too. `hidden`: past the list's 3 newest while it is closed.
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Ellipsis, Play, Trash2, Upload } from '@lucide/vue'
import { emu, isAutoSlot, type LibraryGame, type QuickSave } from '@/emu'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { sizeLabel, whenLabel } from '@/i18n/labels'
import { Button, ButtonEmphasis, ButtonSize, ButtonTone } from '@/design-system/components/button'
import { Dialog, DialogTone } from '@/design-system/components/dialog'
import { CoverSize, GameCover } from '@/design-system/components/game-cover'
import { Menu, MenuItem, MenuItemTone, MenuSeparator } from '@/design-system/components/menu'
import { SlotRow, SlotTile } from '@/design-system/components/slot-tile'
import { askBeforeDelete } from './askBeforeDelete'
import { coverOf } from '@/components/cover/coverOf'
import SlotShot from './SlotShot.vue'
import { useSlotName } from './useSlotName'

const props = defineProps<{
  game: LibraryGame
  quick: QuickSave
  /** Where the slot is deleted from, for X04's sentence. */
  device: 'desk' | 'phone' | 'tv'
  /** A SlotRow in the game details' list, not a SlotTile. */
  row?: boolean
  hidden?: boolean
}>()
const emit = defineEmits<{
  /** «Gioca da qui»: open the game on this slot. */
  play: [slot: number]
  /** The slot was deleted: the saves shown are out of date. */
  deleted: [slot: number]
}>()

const { t } = useI18n()
const toasts = useToasts()
const fail = useErrorSink()
const slotName = useSlotName()

const name = computed(() => slotName(props.quick.slot))
const auto = computed(() => isAutoSlot(props.quick.slot))
const empty = computed(() => props.quick.savedAt === null)
const when = computed(() => (props.quick.savedAt !== null ? whenLabel(props.quick.savedAt) : ''))
/** Why the slot might not load, as the note of its «…» (item 36): on the phone and in TV the
 * triangle has no Tooltip, so this is where every device reads it. */
const outdatedNote = computed(() =>
  props.quick.outdated && !empty.value ? t('saves.quick.mightNotLoadWhy') : undefined,
)

const menu = ref(false)
const details = ref(false)
const confirm = ref(false)
/** Where the actions go: a tile's `actions` (with «Gioca da qui»), a row's `more`. */
const actionsSlot = computed(() => (props.row ? 'more' : 'actions'))
/** Start in TV on a row (nav.ts's `contextmenu`): the «…». */
function more(e: Event) {
  e.preventDefault()
  if (auto.value) details.value = true
  else menu.value = true
}

/** The export is running: its button turns (the «…» for the Menu's item, the Automatico Dialog's
 * «Esporta…»), a second press is ignored. */
const exporting = ref(false)
/** The delete is running: a second press is ignored. */
let deleting = false

async function exportIt() {
  if (exporting.value) return
  exporting.value = true
  try {
    if (await emu.saves.export(props.game.id, { kind: 'quick', slot: props.quick.slot }))
      toasts.notify(t('saves.exported'))
  } catch (e) {
    fail(e)
  } finally {
    exporting.value = false
  }
}

/** «Elimina lo slot…»: X04 first, unless `general.confirmdel` is off. */
async function startDelete() {
  if (await askBeforeDelete()) confirm.value = true
  else await deleteIt()
}

async function deleteIt() {
  if (deleting) return
  deleting = true
  confirm.value = false
  try {
    await emu.saves.deleteQuick(props.game.id, props.quick.slot)
    toasts.notify(t('saves.slot.deleted', { slot: props.quick.slot }))
    emit('deleted', props.quick.slot)
  } catch (e) {
    fail(e)
  } finally {
    deleting = false
  }
}

function playFromDetails() {
  details.value = false
  emit('play', props.quick.slot)
}

const detailActions = computed(() => [
  {
    label: t('saves.export'),
    icon: Upload,
    emphasis: ButtonEmphasis.Medium,
    busy: exporting.value,
    run: () => void exportIt(),
  },
  {
    label: t('saves.quick.load'),
    icon: Play,
    emphasis: ButtonEmphasis.High,
    run: playFromDetails,
  },
])
const deleteActions = computed(() => [
  {
    label: t('saves.quick.cancel'),
    emphasis: ButtonEmphasis.Medium,
    run: () => (confirm.value = false),
  },
  {
    label: t('saves.slot.deleteConfirm'),
    icon: Trash2,
    emphasis: ButtonEmphasis.High,
    tone: ButtonTone.Danger,
    loses: true,
    run: () => void deleteIt(),
  },
])
</script>

<template>
  <!-- The row draws «Gioca da qui» itself and takes the «…» in its `more` slot. -->
  <component
    :is="row ? SlotRow : SlotTile"
    :data-save-slot="quick.slot"
    :name="name"
    :when="empty ? undefined : when"
    :empty="empty"
    :warning="quick.outdated && !empty ? t('saves.quick.mightNotLoad') : undefined"
    :hidden="row ? hidden : undefined"
    @open="details = true"
    @play="emit('play', quick.slot)"
    @contextmenu="(e: Event) => row && more(e)"
  >
    <template v-if="quick.thumbUrl && !empty" #shot>
      <img :src="quick.thumbUrl" alt="" />
    </template>
    <template v-if="!empty" #[actionsSlot]>
      <Button
        v-if="!row"
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="Play"
        :label="t('saves.slot.play', { name })"
        @click="emit('play', quick.slot)"
      />
      <Button
        v-if="auto"
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="Ellipsis"
        :label="t('saves.slot.more', { name })"
        aria-haspopup="dialog"
        @click="details = true"
      />
      <Menu
        v-else
        v-model:open="menu"
        :label="t('saves.slot.menu', { name })"
        :title="name"
        :meta="t('saves.slot.menuMeta', { game: game.title, when })"
        :note="outdatedNote"
      >
        <template #trigger>
          <!-- no-action: the Menu's trigger, it opens the Menu on its click -->
          <Button
            :emphasis="ButtonEmphasis.Low"
            :size="ButtonSize.Small"
            :icon="Ellipsis"
            :label="t('saves.slot.more', { name })"
            :busy="exporting"
          />
        </template>
        <template #thumb>
          <GameCover v-bind="coverOf(game)" :size="CoverSize.List" />
        </template>
        <MenuItem :icon="Upload" @select="exportIt">{{ t('saves.export') }}</MenuItem>
        <MenuSeparator />
        <MenuItem :icon="Trash2" :tone="MenuItemTone.Danger" @select="startDelete">
          {{ t('saves.slot.delete') }}
        </MenuItem>
      </Menu>
    </template>
  </component>

  <!-- V03 «Slot automatico» (and, from a row, any slot's details) -->
  <Dialog
    v-if="auto || row"
    v-model:open="details"
    :title="name"
    :meta="t('saves.slot.meta', { when, size: sizeLabel(quick.size) })"
    :text="auto ? t('saves.slot.autoText') : undefined"
    :note="outdatedNote"
    :actions="detailActions"
  >
    <SlotShot :src="quick.thumbUrl" />
  </Dialog>

  <!-- X04 «Eliminare lo slot N?» -->
  <Dialog
    v-if="!auto"
    v-model:open="confirm"
    :title="t('saves.slot.deleteTitle', { slot: quick.slot })"
    :text="t(`saves.slot.deleteText.${device}`, { when })"
    :tone="DialogTone.Danger"
    :icon="false"
    :actions="deleteActions"
  />
</template>
