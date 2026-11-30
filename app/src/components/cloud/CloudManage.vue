<script setup lang="ts">
// «Gestisci» of the Cloud section's account line (#190): the Google account with «Esci», EmuDome's
// folder on Drive (CloudFolderRow: Cambia cartella, Rinomina, Apri in Google Drive) and the Drive
// space as last measured. A small dialog (B, Esc or «Chiudi» close it), so the section keeps the
// saves' status, the games and the sync settings.
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { LogOut } from '@lucide/vue'
import type { CloudStatus } from '@/emu'
import { Button, ButtonSize, ButtonVariant } from '@/design-system/components/button'
import FlowDialog from '@/components/game/FlowDialog.vue'
import { sizeLabel } from '@/i18n/labels'
import CloudFolderRow from './CloudFolderRow.vue'
import { spaceBar } from './cloud'

const props = defineProps<{ status: CloudStatus; signingOut: boolean }>()
const emit = defineEmits<{ close: []; signOut: []; changeFolder: [] }>()
const { t } = useI18n()

const name = computed(
  () =>
    props.status.account?.name ?? props.status.account?.email ?? t('cloud.header.accountUnknown'),
)

/** The Drive space in one line, once Drive measured it. */
const spaceLine = computed(() => {
  const bar = spaceBar(props.status)
  if (!bar) return t('cloud.space.unknown')
  const emudome = sizeLabel(bar.emudomeBytes)
  if (bar.limit === null || bar.free === null) return t('cloud.space.compactUnlimited', { emudome })
  return t('cloud.space.compact', {
    free: sizeLabel(bar.free),
    total: sizeLabel(bar.limit),
    emudome,
  })
})
</script>

<template>
  <FlowDialog :title="t('cloud.account.title')" escape-closes @back="emit('close')">
    <div class="flex flex-col gap-12">
      <div class="flex flex-wrap items-center justify-between gap-x-12 gap-y-4">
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
      <CloudFolderRow
        v-if="status.folder"
        :folder="status.folder"
        :opens-links="status.opensLinks"
        @change="emit('changeFolder')"
      />
      <span class="text-caption text-ink-muted tabular-nums">{{ spaceLine }}</span>
    </div>
    <template #actions>
      <Button :size="ButtonSize.Medium" data-nav-initial @click="emit('close')">
        {{ t('cloud.links.close') }}
      </Button>
    </template>
  </FlowDialog>
</template>
