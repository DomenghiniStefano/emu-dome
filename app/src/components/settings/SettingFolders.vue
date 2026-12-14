<script setup lang="ts">
// The game folders (`folders`, `library.folders`): changed through the library, which rescans
// and updates the setting.
import { ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { Folder, FolderPlus, X } from '@lucide/vue'
import {
  Button,
  ButtonFade,
  ButtonSize,
  ButtonVariant,
} from '@/design-system-legacy/components/button'
import { emu } from '@/emu'
import { useErrorSink } from '@/composables/useToasts'
import { folderLabel, library } from '@/lib/library'

defineProps<{ folders: string[]; addText: string; disabled: boolean }>()
const { t } = useI18n()
const streamer = useStreamerMode()
const failWith = useErrorSink()
/** The folder picker is open: «Aggiungi cartella» turns. */
const adding = ref(false)
/** The folder being removed: its button turns. */
const removing = ref<string | null>(null)

async function remove(path: string) {
  if (removing.value !== null) return
  removing.value = path
  try {
    await emu.library.removeFolder(path)
  } catch (e) {
    failWith(e)
  } finally {
    removing.value = null
  }
}
async function add() {
  if (adding.value) return
  adding.value = true
  try {
    await emu.library.chooseFolder()
  } catch (e) {
    failWith(e)
  } finally {
    adding.value = false
  }
}
</script>

<template>
  <div class="flex flex-col gap-legacy-4">
    <div
      v-for="path in folders"
      :key="path"
      class="flex min-h-legacy-control items-center gap-legacy-8 rounded-legacy-control bg-legacy-surface-raised pr-legacy-2 pl-legacy-8"
    >
      <Folder :size="16" :stroke-width="1.75" aria-hidden="true" />
      <span class="min-w-legacy-0 flex-1 truncate">{{
        streamer.folder(folderLabel(library.folders, path, t('library.folderUnnamed')))
      }}</span>
      <!-- Repeated on every folder: the icon alone (#104), the touch minimum on the phone. -->
      <Button
        :variant="ButtonVariant.GhostRegular"
        :fade="ButtonFade.None"
        :size="ButtonSize.IconRow"
        :icon="X"
        :label="t('settings.library.folders.value.remove')"
        :disabled="disabled"
        :loading="removing === path"
        @click="remove(path)"
      />
    </div>
    <Button
      :variant="ButtonVariant.Soft"
      :fade="ButtonFade.None"
      class="self-start"
      :icon="FolderPlus"
      :disabled="disabled"
      :loading="adding"
      @click="add"
    >
      {{ addText }}
    </Button>
  </div>
</template>
