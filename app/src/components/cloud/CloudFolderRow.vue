<script setup lang="ts">
// EmuDome's folder on Google Drive (docs/decisions.md, «EmuDome's folder on Drive»), in «Cosa
// sincronizzare»: one row with its name (Drive's: renamed or moved there, it is still found;
// hidden in streamer mode), then its actions, Low and side by side: «Rinomina» (a Dialog with the
// name), «Cambia» (the folder question again: another folder found, or a new one; nothing is
// deleted) and «Apri in Drive» (the system browser, turning until it opened; not offered where the
// system opens no link).
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ExternalLink, Folder, FolderSync, Pencil } from '@lucide/vue'
import type { CloudFolderRef } from '@/emu'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { List, ListItem } from '@/design-system/components/list'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { uiMode } from '@/composables/useUiMode'
import CloudFolderRename from './CloudFolderRename.vue'
import { useFolderRow } from './useCloudFolder'
import { FOLDER_ACTIONS } from './variants'

defineProps<{ folder: CloudFolderRef; opensLinks: boolean }>()
const emit = defineEmits<{ change: [] }>()
const { t } = useI18n()
const streamer = useStreamerMode()
const row = useFolderRow()
const renaming = ref(false)
const size = computed(() => (uiMode.tv ? ButtonSize.Medium : ButtonSize.Small))

async function rename(name: string) {
  if (await row.rename(name)) renaming.value = false
}
</script>

<template>
  <List>
    <ListItem
      as="div"
      :icon="Folder"
      :title="streamer.on.value ? t('cloud.folder.hidden') : folder.name"
      :sub="t('cloud.folder.label')"
    />
  </List>
  <div :class="FOLDER_ACTIONS">
    <Button :emphasis="ButtonEmphasis.Low" :size :icon="Pencil" @click="renaming = true">{{
      t('cloud.folder.rename')
    }}</Button>
    <Button :emphasis="ButtonEmphasis.Low" :size :icon="FolderSync" @click="emit('change')">{{
      t('cloud.folder.change')
    }}</Button>
    <Button
      v-if="opensLinks"
      :emphasis="ButtonEmphasis.Low"
      :size
      :icon="ExternalLink"
      :busy="row.opening.value"
      @click="row.open"
      >{{ t('cloud.folder.open') }}</Button
    >
  </div>
  <CloudFolderRename
    v-if="renaming"
    :name="streamer.on.value ? '' : folder.name"
    :busy="row.busy.value"
    @rename="rename"
    @cancel="renaming = false"
  />
</template>
