<script setup lang="ts">
// The folder of «Gestisci» (docs/decisions.md, «EmuDome's folder on Drive»): one line with the
// name of EmuDome's folder on Google Drive (Drive's: renamed or moved there, it is still found),
// then one row of equal actions, neutral: «Rinomina» (a small dialog with the name), «Cambia»
// (the folder question again: another folder found, or a new one; nothing is deleted) and «Apri
// in Drive» (the system browser; not offered where the system opens no link).
import { ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { ExternalLink, Folder, FolderSync, Pencil } from '@lucide/vue'
import type { CloudFolderRef } from '@/emu'
import { Button, ButtonSize } from '@/design-system-legacy/components/button'
import CloudFolderRename from './CloudFolderRename.vue'
import { useFolderRow } from './useCloudFolder'

defineProps<{ folder: CloudFolderRef; opensLinks: boolean }>()
const emit = defineEmits<{ change: [] }>()
const { t } = useI18n()
const streamer = useStreamerMode()
const row = useFolderRow()
const renaming = ref(false)

async function rename(name: string) {
  if (await row.rename(name)) renaming.value = false
}
</script>

<template>
  <div class="flex flex-col gap-legacy-6">
    <div class="flex min-w-legacy-0 items-center gap-legacy-6">
      <Folder
        class="flex-none text-legacy-ink-muted"
        :size="16"
        :stroke-width="1.75"
        aria-hidden="true"
      />
      <span class="flex-none text-legacy-ink-muted">{{ t('cloud.folder.label') }}</span>
      <span class="min-w-legacy-0 truncate text-legacy-ink">{{
        streamer.on.value ? t('cloud.folder.hidden') : folder.name
      }}</span>
    </div>
    <!-- Equal shares of the row; one whose words need more takes them, never cut. -->
    <div class="flex gap-legacy-6">
      <Button
        class="flex-1 basis-legacy-0"
        :size="ButtonSize.RowTool"
        :icon="Pencil"
        @click="renaming = true"
      >
        {{ t('cloud.folder.rename') }}
      </Button>
      <Button
        class="flex-1 basis-legacy-0"
        :size="ButtonSize.RowTool"
        :icon="FolderSync"
        @click="emit('change')"
      >
        {{ t('cloud.folder.change') }}
      </Button>
      <Button
        v-if="opensLinks"
        class="flex-1 basis-legacy-0"
        :size="ButtonSize.RowTool"
        :icon="ExternalLink"
        :loading="row.opening.value"
        @click="row.open"
      >
        {{ t('cloud.folder.open') }}
      </Button>
    </div>
    <CloudFolderRename
      v-if="renaming"
      :name="streamer.on.value ? '' : folder.name"
      :busy="row.busy.value"
      @rename="rename"
      @cancel="renaming = false"
    />
  </div>
</template>
