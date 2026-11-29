<script setup lang="ts">
// The Cloud section's folder row (docs/decisions.md, «EmuDome's folder on Drive»): the name of
// EmuDome's folder on Google Drive (Drive's: renamed or moved there, it is still found),
// «Cambia cartella» (the folder question again: another folder found, or a new one; nothing is
// deleted), «Rinomina» (a small dialog with the name) and «Apri in Google Drive» (the system
// browser; not offered where the system opens no link, Android).
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ExternalLink, FolderSync, Pencil } from '@lucide/vue'
import type { CloudFolderRef } from '@/emu'
import { Button, ButtonSize, ButtonVariant } from '@/design-system/components/button'
import CloudFolderRename from './CloudFolderRename.vue'
import { useFolderRow } from './useCloudFolder'

defineProps<{ folder: CloudFolderRef; opensLinks: boolean }>()
const emit = defineEmits<{ change: [] }>()
const { t } = useI18n()
const row = useFolderRow()
const renaming = ref(false)

async function rename(name: string) {
  if (await row.rename(name)) renaming.value = false
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-12 gap-y-4 text-caption text-ink-muted">
    <span class="min-w-0 wrap-anywhere">{{
      t('cloud.folder.current', { name: folder.name })
    }}</span>
    <Button
      :variant="ButtonVariant.Link"
      :size="ButtonSize.Text"
      :icon="FolderSync"
      @click="emit('change')"
    >
      {{ t('cloud.folder.change') }}
    </Button>
    <Button
      :variant="ButtonVariant.Link"
      :size="ButtonSize.Text"
      :icon="Pencil"
      @click="renaming = true"
    >
      {{ t('cloud.folder.rename') }}
    </Button>
    <Button
      v-if="opensLinks"
      :variant="ButtonVariant.Link"
      :size="ButtonSize.Text"
      :icon="ExternalLink"
      :loading="row.opening.value"
      @click="row.open"
    >
      {{ t('cloud.folder.open') }}
    </Button>
    <CloudFolderRename
      v-if="renaming"
      :name="folder.name"
      :busy="row.busy.value"
      @rename="rename"
      @cancel="renaming = false"
    />
  </div>
</template>
