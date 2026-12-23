<script setup lang="ts">
// E04 (frames r04-e04-salvataggio-danneggiato-d / -p): the game's in-game save cannot be read (the
// backend set it aside). A Danger Dialog.
// - With a backup: locked (no safe exit: no ×, B does nothing), «Gioca senza salvataggio» (Medium)
//   or «Usa il backup» (the High, the first focus; it turns while the backup is copied in, the
//   other waits).
// - Without one: «Torna alla libreria» (Low; B and the × too) or «Gioca senza salvataggio» (High).
// On the desktop a quiet «Apri la cartella» in the body opens the folder with the saves in the
// file manager (not in the frames; kept, as E11's «Copia i dettagli»). Esc does not close it.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { FolderOpen, History, Library, Play } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { Dialog, DialogTone, type DialogAction } from '@/design-system/components/dialog'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { saveOfWhenLabel } from '@/i18n/labels'
import { canOpenSaveFolder } from './saveBroken'
import { DIALOG_BODY_ACTION } from './scene'

const props = defineProps<{
  title: string
  /** Unix ms of the newest backup; null: there is none. */
  backupAt: number | null
  /** «Usa il backup» is copying the backup in: its button turns, the others wait. */
  busy?: boolean
  /** «Apri la cartella» is asking the file manager: its button turns. */
  opening?: boolean
}>()
const emit = defineEmits<{ use: []; play: []; close: []; folder: [] }>()
const { t } = useI18n()
const { device } = useDeviceLayout()
const folderShown = computed(() => canOpenSaveFolder(device.value))

// One answer only (two quick presses, or B and the × together): a failed «Usa il backup» ends
// this Dialog anyway (the session shows G02 in its place).
let answered = false
function answer(a: 'use' | 'play' | 'close') {
  if (answered) return
  answered = true
  if (a === 'use') emit('use')
  else if (a === 'play') emit('play')
  else emit('close')
}

const backup = computed(() => props.backupAt !== null)
const text = computed(() =>
  props.backupAt !== null
    ? t('flow.brokenText', { date: saveOfWhenLabel(props.backupAt) })
    : t('flow.brokenNoBackup'),
)
const actions = computed<DialogAction[]>(() =>
  backup.value
    ? [
        {
          label: t('flow.brokenPlay'),
          icon: Play,
          emphasis: ButtonEmphasis.Medium,
          disabled: props.busy,
          run: () => answer('play'),
        },
        {
          label: t('flow.brokenUse'),
          icon: History,
          emphasis: ButtonEmphasis.High,
          busy: props.busy,
          run: () => answer('use'),
        },
      ]
    : [
        {
          label: t('flow.backToLibrary'),
          icon: Library,
          emphasis: ButtonEmphasis.Low,
          run: () => answer('close'),
        },
        {
          label: t('flow.brokenPlay'),
          icon: Play,
          emphasis: ButtonEmphasis.High,
          run: () => answer('play'),
        },
      ],
)
</script>

<template>
  <Dialog
    :open="true"
    :title="t('flow.brokenTitle', { title })"
    :text
    :tone="DialogTone.Danger"
    :locked="backup"
    :actions
    over-game
    @update:open="open => !open && answer('close')"
  >
    <div v-if="folderShown" :class="DIALOG_BODY_ACTION">
      <Button
        :emphasis="ButtonEmphasis.Low"
        :size="ButtonSize.Small"
        :icon="FolderOpen"
        :busy="opening"
        @click="emit('folder')"
        >{{ t('storage.page.openFolder') }}</Button
      >
    </div>
  </Dialog>
</template>
