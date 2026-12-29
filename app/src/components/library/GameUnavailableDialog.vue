<script setup lang="ts">
// A game of the library that cannot start (useGameUnavailable, shown by AppShell; Kit «Dialog»,
// Warning): why, and the way back, by `unavailableReason`:
// - its folder is one Android no longer lets EmuDome read nor pick again (Download): «Scegli
//   un’altra cartella…», «Scegli i file» (the High);
// - its folder's permission was taken back: «Scegli di nuovo la cartella», the picker on it;
// - its folder cannot be reached (moved or deleted), or is on a disk or card that is not there:
//   «Scegli un’altra cartella…»;
// - its file is gone: «Aggiungi il file».
// Esc, B and the «×» are its safe way out. The dialog closes once the picker answered (the scan
// then says what it found, L11) and stays while it is open, the action that opened it busy and the
// other unavailable meanwhile; a failure is a toast.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { FilePlus, FolderOpen } from '@lucide/vue'
import { ButtonEmphasis } from '@/design-system/components/button'
import { Dialog, DialogTone, type DialogAction } from '@/design-system/components/dialog'
import { useAddGames } from '@/composables/useAddGames'
import type { LibraryGame } from '@/emu'
import { errorText } from '@/i18n/labels'
import { library, unavailableError, unavailableReason } from '@/lib/library'

const props = defineProps<{ game: LibraryGame }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const { busy, addFiles, replaceFolder } = useAddGames()

const reason = computed(() => unavailableReason(props.game, library.folders))
const text = computed(() =>
  errorText(unavailableError(props.game, library.folders, t('library.folderUnnamed'))),
)
const folderGone = computed(() => reason.value.kind !== 'missing')

async function chooseFiles() {
  await addFiles()
  emit('close')
}
async function chooseFolder(again: boolean) {
  const folder = reason.value.folder
  if (!folder) return
  await replaceFolder(folder.path, again)
  emit('close')
}

const actions = computed<DialogAction[]>(() => {
  // The action whose picker is open turns (busy); the other waits, unavailable.
  const running = busy.value?.kind
  const waiting = (mine: boolean) => ({ busy: mine, disabled: running !== undefined && !mine })
  const files = (emphasis: ButtonEmphasis, label: string): DialogAction => ({
    label,
    icon: FilePlus,
    emphasis,
    ...waiting(running === 'files'),
    run: () => void chooseFiles(),
  })
  const folder = (again: boolean, emphasis: ButtonEmphasis): DialogAction => ({
    label: t(again ? 'library.permissionLost.choose' : 'library.unreachable.choose'),
    icon: FolderOpen,
    emphasis,
    ...waiting(running === 'replace'),
    run: () => void chooseFolder(again),
  })
  const kind = reason.value.kind
  if (kind === 'blocked')
    return [
      folder(false, ButtonEmphasis.Medium),
      files(ButtonEmphasis.High, t('library.blocked.files')),
    ]
  if (kind === 'missing') return [files(ButtonEmphasis.High, t('library.unavailable.addFile'))]
  return [folder(kind === 'permissionLost', ButtonEmphasis.High)]
})

/** The safe way out (Esc, B, «×»): not while a picker is open. */
const open = computed({
  get: () => true,
  set: v => {
    if (!v && !busy.value) emit('close')
  },
})
</script>

<template>
  <Dialog
    v-model:open="open"
    :title="t(folderGone ? 'library.unavailable.titleFolder' : 'library.unavailable.titleMissing')"
    :text="text"
    :tone="DialogTone.Warning"
    :actions="actions"
  />
</template>
