<script setup lang="ts">
// «Cartella dei salvataggi» (`saves.savedir`, #511): the Dialog its row opens. The frames
// (a11-037 / a11-038) draw only the row; the Dialog is the design system's own patterns:
// - where the saves are (a List row: the folder, «Cartella di EmuDome» when it is EmuDome's own),
//   «Riporta nella cartella di EmuDome» when it is not, a move that did not finish in the note;
//   «Annulla» / «Scegli una cartella…», which opens the system's folder dialog;
// - «Spostare i salvataggi?», what the move does, «Scegli un’altra cartella» to pick again;
//   «Annulla» / «Sposta i salvataggi»; a refusal or a failure in the note (`errorText`), the High
//   retrying it;
// - while the saves move, locked (no way out: the copy is checked file by file), the High busy, a
//   Progress with the files in figures. A move that ended closes it and says so in a toast.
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
import { moveBar, SavesFolderStep } from './savesFolder'

const props = defineProps<{
  location: SavesLocation | null
  step: SavesFolderStep
  /** The folder asked for; null: back to EmuDome's own. */
  target: string | null
  picking: boolean
  progress: SavesMoveProgress | null
  failed: unknown
}>()
const emit = defineEmits<{ pick: []; home: []; move: [] }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const streamer = useStreamerMode()

const moving = computed(() => props.step === SavesFolderStep.Moving)
const where = computed(() => props.step === SavesFolderStep.Where)
const bar = computed(() => moveBar(props.progress))

const title = computed(() =>
  where.value ? t('settings.saves.savedir.name') : t('savesFolder.confirmTitle'),
)
const text = computed(() => {
  if (where.value) return t('savesFolder.where')
  return props.target === null
    ? t('savesFolder.confirmHome')
    : t('savesFolder.confirmText', { folder: streamer.folder(props.target) })
})
const note = computed(() => {
  if (props.failed) return { text: errorText(props.failed), tone: NoteTone.Error }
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
    disabled: moving.value,
    run: () => (open.value = false),
  },
  where.value
    ? {
        label: t('savesFolder.choose'),
        icon: FolderOpen,
        emphasis: ButtonEmphasis.High,
        busy: props.picking,
        run: () => emit('pick'),
      }
    : {
        label: t('savesFolder.move'),
        icon: FolderInput,
        emphasis: ButtonEmphasis.High,
        busy: moving.value,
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
    :locked="moving"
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
      <List v-if="location">
        <ListItem
          as="div"
          :icon="Folder"
          :title="location.custom ? streamer.folder(location.folder) : t('savesFolder.default')"
          :sub="location.custom ? undefined : streamer.folder(location.folder)"
        />
      </List>
      <Link
        v-if="location?.custom"
        :placement="LinkPlacement.Standalone"
        :disabled="picking"
        @click="emit('home')"
        >{{ t('savesFolder.home') }}</Link
      >
    </template>
    <Link v-else :placement="LinkPlacement.Standalone" :disabled="picking" @click="emit('pick')">{{
      t('savesFolder.other')
    }}</Link>
  </Dialog>
</template>
