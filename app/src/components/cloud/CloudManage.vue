<script setup lang="ts">
// «Gestisci» of the Cloud section's account line (#190), compact: the title with its X, the Google
// account (a round initial, name and email) with «Esci» in danger ink, EmuDome's folder on Drive
// (CloudFolderRow: Rinomina, Cambia, Apri in Drive) and the Drive space as last measured
// (CloudSpace). A sheet rising from the bottom on the phone, a dialog elsewhere
// (DialogSize.Sheet); the X, B, Esc and a tap outside close it. The section keeps the saves'
// status, the games and the sync settings.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { LogOut, User, X } from '@lucide/vue'
import type { CloudStatus } from '@/emu'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogSize,
  DialogTitle,
} from '@/design-system-legacy/components/dialog'
import CloudFolderRow from './CloudFolderRow.vue'
import CloudSpace from './CloudSpace.vue'
import { accountInitial } from './cloud'

const props = defineProps<{ status: CloudStatus; signingOut: boolean }>()
const emit = defineEmits<{ close: []; signOut: []; changeFolder: [] }>()
const { t } = useI18n()
const streamer = useStreamerMode()

const account = computed(() => props.status.account)
const initial = computed(() => (streamer.on.value ? null : accountInitial(account.value)))
/** The first line: the name, else the email, else «il tuo account»; streamer mode: «Account Google». */
const name = computed(() => streamer.account(account.value))
/** The second line: the email, when the first one is the name; none in streamer mode. */
const email = computed(() =>
  !streamer.on.value && account.value?.name ? account.value.email : null,
)
</script>

<template>
  <Dialog :open="true" @update:open="open => open || emit('close')">
    <DialogContent :size="DialogSize.Sheet">
      <div class="flex items-center justify-between gap-legacy-8">
        <DialogTitle>{{ t('cloud.account.title') }}</DialogTitle>
        <DialogClose as-child>
          <Button
            :variant="ButtonVariant.Ghost"
            :size="ButtonSize.IconRow"
            :icon="X"
            :label="t('cloud.links.close')"
            data-nav-initial
          />
        </DialogClose>
      </div>
      <DialogDescription as="div" class="flex flex-col gap-legacy-12 text-legacy-label">
        <div class="flex items-center gap-legacy-8">
          <span
            class="flex size-legacy-control-sm flex-none items-center justify-center rounded-full bg-legacy-surface-raised text-legacy-caption font-legacy-semibold text-legacy-ink"
            aria-hidden="true"
          >
            <template v-if="initial">{{ initial }}</template>
            <User v-else :size="14" :stroke-width="1.75" />
          </span>
          <span class="flex min-w-legacy-0 flex-1 flex-col">
            <span class="truncate text-legacy-body text-legacy-ink">{{ name }}</span>
            <span v-if="email" class="truncate text-legacy-caption text-legacy-ink-muted">{{
              email
            }}</span>
          </span>
          <Button
            :variant="ButtonVariant.Danger"
            :size="ButtonSize.RowTool"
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
        <CloudSpace :status="status" />
      </DialogDescription>
    </DialogContent>
  </Dialog>
</template>
