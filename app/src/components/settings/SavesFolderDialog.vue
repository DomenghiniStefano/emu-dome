<script setup lang="ts">
// «Cartella dei salvataggi» (`saves.savedir`, #511): the Dialog its row opens. The frames
// (a11-037 / a11-038) draw only the row; the Dialog is the design system's own patterns:
// - where the saves are (a List row: the folder, «Cartella di EmuDome» when it is EmuDome's own),
//   «Riporta nella cartella di EmuDome» when it is not, a move that did not finish in the note;
//   «Annulla» / «Scegli una cartella…», which opens the system's folder dialog;
// - «Spostare i salvataggi?», what the move does, «Scegli un’altra cartella» to pick again;
//   «Annulla» / «Sposta i salvataggi»; a refusal or a failure goes back to the first step, said
//   in its note (`errorText`);
// - while the saves move, locked (no way out: the copy is checked file by file), the High busy, a
//   Progress with the files in figures. A move that ended closes it and says so in a toast.
// When the saves cannot be used where they are said to be (`SavesFolderMode.Find`: their folder
// gone, the file saying where they are unreadable), the first step says why in its note and asks
// where they are: «Scegli dove sono…», or «Usa la cartella di EmuDome»; then «Usare questa
// cartella?», nothing copied, «Usa questa cartella». A move refused because the folder holds
// EmuDome saves of its own (Adopt) offers «Usare i salvataggi di questa cartella?», nothing
// copied, «Usa questi salvataggi», or «Scegli un’altra cartella».
import { computed } from 'vue'
import { Folder, FolderInput, FolderOpen } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { errorText } from '@/i18n/labels'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { ButtonEmphasis } from '@/design-system/components/button'
import { Dialog, type DialogAction } from '@/design-system/components/dialog'
import { NoteTone } from '@/design-system/components/field'
import { Link, LinkPlacement } from '@/design-system/components/link'
import { List, ListItem } from '@/design-system/components/list'
import { Progress } from '@/design-system/components/progress'
import type { SavesLocation, SavesMoveProgress } from '@/emu'
import { moveBar, SavesFolderMode, SavesFolderStep } from './savesFolder'

const props = defineProps<{
  location: SavesLocation | null
  step: SavesFolderStep
  mode: SavesFolderMode
  /** The folder asked for; null: EmuDome's own. */
  target: string | null
  picking: boolean
  /** The folder chosen is being taken as where the saves are. */
  finding: boolean
  progress: SavesMoveProgress | null
  failed: unknown
}>()
const emit = defineEmits<{ pick: []; home: []; move: [] }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const streamer = useStreamerMode()

const moving = computed(() => props.step === SavesFolderStep.Moving)
const where = computed(() => props.step === SavesFolderStep.Where)
const adopt = computed(() => props.step === SavesFolderStep.Adopt)
const find = computed(() => props.mode === SavesFolderMode.Find)
const bar = computed(() => moveBar(props.progress))

const title = computed(() => {
  if (where.value) return t('settings.saves.savedir.name')
  if (adopt.value) return t('savesFolder.adoptTitle')
  if (!find.value) return t('savesFolder.confirmTitle')
  return props.target === null ? t('savesFolder.findHomeTitle') : t('savesFolder.findTitle')
})
const text = computed(() => {
  if (where.value) return find.value ? undefined : t('savesFolder.where')
  if (adopt.value) {
    const folder = props.target ? streamer.folder(props.target) : ''
    return t('savesFolder.adoptText', { folder })
  }
  if (find.value) {
    return props.target === null
      ? t('savesFolder.findHomeText')
      : t('savesFolder.findText', { folder: streamer.folder(props.target) })
  }
  return props.target === null
    ? t('savesFolder.confirmHome')
    : t('savesFolder.confirmText', { folder: streamer.folder(props.target) })
})
const confirmLabel = computed(() => {
  if (adopt.value) return t('savesFolder.adopt')
  return find.value ? t('savesFolder.use') : t('savesFolder.move')
})
const note = computed(() => {
  if (props.failed) return { text: errorText(props.failed), tone: NoteTone.Error }
  const problem = props.location?.problem
  if (where.value && problem) return { text: errorText(problem), tone: NoteTone.Error }
  const unfinished = props.location?.unfinished
  if (where.value && unfinished) {
    return {
      text: t('savesFolder.unfinished', { folder: streamer.folder(unfinished) }),
      tone: NoteTone.Warning,
    }
  }
  return null
})

const actions = computed<DialogAction[]>(() => [
  {
    label: t('savesFolder.cancel'),
    emphasis: ButtonEmphasis.Low,
    disabled: moving.value || props.finding,
    run: () => (open.value = false),
  },
  where.value
    ? {
        label: find.value ? t('savesFolder.find') : t('savesFolder.choose'),
        icon: FolderOpen,
        emphasis: ButtonEmphasis.High,
        busy: props.picking,
        run: () => emit('pick'),
      }
    : {
        label: confirmLabel.value,
        icon: FolderInput,
        emphasis: ButtonEmphasis.High,
        busy: moving.value || props.finding,
        run: () => emit('move'),
      },
])
</script>

<template>
  <Dialog
    v-model:open="open"
    :title="title"
    :text="text"
    :actions="actions"
    :locked="moving || finding"
    :note="note?.text"
    :note-tone="note?.tone"
  >
    <Progress
      v-if="moving"
      :label="t('savesFolder.moving')"
      :value="bar.value"
      :max="bar.max"
      :detail="t('savesFolder.count', { files: bar.files, total: bar.total }, bar.total)"
    />
    <template v-else-if="where">
      <List v-if="location && (!find || location.custom)">
        <ListItem
          as="div"
          :icon="Folder"
          :title="location.custom ? streamer.folder(location.folder) : t('savesFolder.default')"
          :sub="location.custom ? undefined : streamer.folder(location.folder)"
        />
      </List>
      <Link
        v-if="find || location?.custom"
        :placement="LinkPlacement.Standalone"
        :disabled="picking"
        @click="emit('home')"
        >{{ find ? t('savesFolder.findHome') : t('savesFolder.home') }}</Link
      >
    </template>
    <Link v-else :placement="LinkPlacement.Standalone" :disabled="picking" @click="emit('pick')">{{
      t('savesFolder.other')
    }}</Link>
  </Dialog>
</template>
