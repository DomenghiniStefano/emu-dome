<script setup lang="ts">
// A game of the library that cannot start (useGameUnavailable, shown by AppShell): why, and the
// way back, by `unavailableReason`:
// - its folder is one Android no longer lets EmuDome read nor pick again (Download): «Scegli i
//   file» (the accent), «Scegli un'altra cartella»;
// - its folder's permission was taken back: «Scegli di nuovo la cartella», the picker on it;
// - its folder cannot be reached (moved, a disk unplugged): «Scegli un'altra cartella»;
// - its file is gone: «Aggiungi il file».
// «Annulla», the quiet way out, is B / Esc too. The dialog closes once the picker answered (the
// scan then says what it found, L11) and stays while it is open; a failure is a toast.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { FilePlus, FileX, FolderOpen, FolderX } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { DialogFooterLayout } from '@/design-system-legacy/components/dialog'
import FlowDialog from '@/components/game/FlowDialog.vue'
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
const back = () => busy.value || emit('close')
</script>

<template>
  <FlowDialog
    :title="t(folderGone ? 'library.unavailable.titleFolder' : 'library.unavailable.titleMissing')"
    :icon="folderGone ? FolderX : FileX"
    :footer="reason.kind === 'blocked' ? DialogFooterLayout.Stack : DialogFooterLayout.Row"
    escape-closes
    @back="back"
  >
    <p class="m-legacy-0 wrap-anywhere">{{ text }}</p>
    <template #actions>
      <Button
        :variant="ButtonVariant.Soft"
        :size="ButtonSize.Medium"
        :disabled="busy !== null"
        @click="emit('close')"
      >
        {{ t('library.unavailable.cancel') }}
      </Button>
      <template v-if="reason.kind === 'blocked'">
        <Button
          :size="ButtonSize.Medium"
          :icon="FolderOpen"
          :loading="busy?.kind === 'replace'"
          :disabled="busy?.kind === 'files'"
          @click="chooseFolder(false)"
        >
          {{ t('library.unreachable.choose') }}
        </Button>
        <Button
          :variant="ButtonVariant.Primary"
          :size="ButtonSize.Medium"
          :icon="FilePlus"
          :loading="busy?.kind === 'files'"
          :disabled="busy?.kind === 'replace'"
          data-nav-initial
          @click="chooseFiles"
        >
          {{ t('library.blocked.files') }}
        </Button>
      </template>
      <Button
        v-else-if="reason.kind === 'permissionLost' || reason.kind === 'unreachable'"
        :variant="ButtonVariant.Primary"
        :size="ButtonSize.Medium"
        :icon="FolderOpen"
        :loading="busy !== null"
        data-nav-initial
        @click="chooseFolder(reason.kind === 'permissionLost')"
      >
        {{
          t(
            reason.kind === 'permissionLost'
              ? 'library.permissionLost.choose'
              : 'library.unreachable.choose',
          )
        }}
      </Button>
      <Button
        v-else
        :variant="ButtonVariant.Primary"
        :size="ButtonSize.Medium"
        :icon="FilePlus"
        :loading="busy !== null"
        data-nav-initial
        @click="chooseFiles"
      >
        {{ t('library.unavailable.addFile') }}
      </Button>
    </template>
  </FlowDialog>
</template>
