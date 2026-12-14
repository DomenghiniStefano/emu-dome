<script setup lang="ts">
// E01: a library folder is not reachable; its games stay listed, faded. «Scegli un'altra
// cartella» replaces it. A picked Android folder whose read permission Android took back (#138:
// the app uninstalled with its data kept) says so instead, and «Scegli di nuovo la cartella»
// picks it again (the same folder keeps its place and its games). One that Android no longer lets
// an app pick at all (`blocked`: Download, a storage's root) says to move the games into a
// subfolder and choose that, or to choose the files one by one: «Scegli i file», then «Scegli
// un'altra cartella». In a narrow window the buttons go under the text, on the right.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { FilePlus, FolderOpen, FolderX } from '@lucide/vue'
import { Button } from '@/design-system-legacy/components/button'
import LibraryBanner from './LibraryBanner.vue'
import type { UnreachableFolder } from './libraryView'

// `replacing`: the folder picker is open for this folder; `addingFiles`: the files picker is
// open. Their buttons turn.
const props = defineProps<{
  folder: UnreachableFolder
  replacing?: boolean
  addingFiles?: boolean
}>()
const emit = defineEmits<{ replace: []; addFiles: [] }>()

const { t } = useI18n()
const streamer = useStreamerMode()

const name = computed(() => streamer.folder(props.folder.name ?? t('library.folderUnnamed')))
const text = computed(() => {
  const { access, count } = props.folder
  if (access === 'blocked') return t('library.blocked.text', { path: name.value })
  if (access === 'permissionLost') return t('library.permissionLost.text', { path: name.value })
  return t('library.unreachable.text', { path: name.value, count }, count)
})
const replaceLabel = computed(() =>
  t(
    props.folder.access === 'permissionLost'
      ? 'library.permissionLost.choose'
      : 'library.unreachable.choose',
  ),
)
</script>

<template>
  <LibraryBanner warning>
    <span class="flex min-w-legacy-0 grow basis-legacy-menu-min items-start gap-legacy-8">
      <FolderX
        class="flex-none text-legacy-warning"
        :size="18"
        :stroke-width="1.75"
        aria-hidden="true"
      />
      <span class="min-w-legacy-0 wrap-anywhere">{{ text }}</span>
    </span>
    <span class="ml-auto flex flex-wrap justify-end gap-legacy-8">
      <Button
        v-if="folder.access === 'blocked'"
        :icon="FilePlus"
        :loading="addingFiles"
        @click="emit('addFiles')"
      >
        {{ t('library.blocked.files') }}
      </Button>
      <Button :icon="FolderOpen" :loading="replacing" @click="emit('replace')">
        {{ replaceLabel }}
      </Button>
    </span>
  </LibraryBanner>
</template>
