<script setup lang="ts">
// E04: the game's in-game save cannot be read (the backend set it aside). With a backup: use it,
// or play without a save; without one: play without a save, or close.
// On the desktop a quiet third action opens the folder with the saves in the file manager.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ArchiveRestore, FolderOpen, Play } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { DialogTone } from '@/design-system-legacy/components/dialog'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { dateTimeLabel } from '@/i18n/labels'
import FlowDialog from './FlowDialog.vue'
import { canOpenSaveFolder } from './saveBroken'

defineProps<{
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
</script>

<template>
  <FlowDialog
    :title="t('flow.brokenTitle', { title })"
    :tone="DialogTone.Warning"
    @back="emit('close')"
  >
    <p v-if="backupAt !== null" class="m-legacy-0">
      {{ t('flow.brokenText', { game: title, date: dateTimeLabel(backupAt) }) }}
    </p>
    <p v-else class="m-legacy-0">{{ t('flow.brokenNoBackup', { game: title }) }}</p>
    <template #actions>
      <template v-if="backupAt !== null">
        <Button
          :size="ButtonSize.Medium"
          :icon="Play"
          icon-filled
          :disabled="busy"
          @click="emit('play')"
        >
          {{ t('flow.brokenPlay') }}
        </Button>
        <Button
          :variant="ButtonVariant.Primary"
          :size="ButtonSize.Medium"
          :icon="ArchiveRestore"
          :loading="busy"
          data-nav-initial
          @click="emit('use')"
        >
          {{ t('flow.brokenUse') }}
        </Button>
      </template>
      <template v-else>
        <Button :size="ButtonSize.Medium" @click="emit('close')">{{ t('flow.close') }}</Button>
        <Button
          :variant="ButtonVariant.Primary"
          :size="ButtonSize.Medium"
          :icon="Play"
          icon-filled
          data-nav-initial
          @click="emit('play')"
        >
          {{ t('flow.brokenPlay') }}
        </Button>
      </template>
      <Button
        v-if="folderShown"
        :variant="ButtonVariant.Ghost"
        :size="ButtonSize.Medium"
        :icon="FolderOpen"
        :loading="opening"
        @click="emit('folder')"
      >
        {{ t('storage.page.openFolder') }}
      </Button>
    </template>
  </FlowDialog>
</template>
