<script setup lang="ts">
// The Cloud section's head once signed in (Trello #31): «Cloud» with the Google account and
// «Esci» on the right; under it EmuDome's folder on Google Drive (CloudFolderRow: Cambia
// cartella, Rinomina, Apri in Google Drive), once Drive named it.
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { LogOut } from '@lucide/vue'
import type { CloudAccount, CloudFolderRef } from '@/emu'
import { Button, ButtonSize, ButtonVariant } from '@/design-system/components/button'
import { Heading } from '@/design-system/components/heading'
import CloudFolderRow from './CloudFolderRow.vue'

const props = defineProps<{
  account: CloudAccount | null
  folder: CloudFolderRef | null
  opensLinks: boolean
  signingOut: boolean
}>()
const emit = defineEmits<{ signOut: []; changeFolder: [] }>()
const { t } = useI18n()

const name = computed(
  () => props.account?.name ?? props.account?.email ?? t('cloud.header.accountUnknown'),
)
</script>

<template>
  <header class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center justify-between gap-x-12 gap-y-4">
      <Heading as="h1">{{ t('shell.cloud') }}</Heading>
      <div class="flex max-w-full items-center gap-8 text-caption text-ink-muted">
        <span class="min-w-0 wrap-anywhere">{{ t('cloud.header.account', { name }) }}</span>
        <Button
          :variant="ButtonVariant.Link"
          :size="ButtonSize.Text"
          :icon="LogOut"
          :loading="signingOut"
          @click="emit('signOut')"
        >
          {{ t('cloud.header.signOut') }}
        </Button>
      </div>
    </div>
    <CloudFolderRow
      v-if="folder"
      :folder="folder"
      :opens-links="opensLinks"
      @change="emit('changeFolder')"
    />
  </header>
</template>
