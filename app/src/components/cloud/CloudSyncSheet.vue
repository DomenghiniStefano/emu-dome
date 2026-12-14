<script setup lang="ts">
// G14 tapped on the phone (#212, owner 2026-12-03): the small cloud of the top bar said nothing
// when touched. Now a sheet rises from the bottom (DialogSize.Sheet) with the saves' status, the
// Cloud section's own card (CloudStatusCard): which game goes up, which of how many, how far
// with its bar, «Annulla» where the transfer can be stopped (a sync; a push of saves never is),
// and once it ended «Salvataggi al sicuro» with when. Its «Gestisci» leads to the Cloud section.
// The X, B, Esc and a tap outside close it.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { X } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogSize,
  DialogTitle,
} from '@/design-system-legacy/components/dialog'
import { useShellJump } from '@/components/shell/useShellJump'
import CloudStatusCard from './CloudStatusCard.vue'
import { cloud, gameTitle } from './cloudState'
import { useCloudSync } from './useCloudSync'

const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const sync = useCloudSync()
const jump = useShellJump()
const status = computed(() => cloud.status)

function manage() {
  emit('close')
  jump?.('cloudGames')
}
</script>

<template>
  <Dialog :open="true" @update:open="open => open || emit('close')">
    <DialogContent :size="DialogSize.Sheet">
      <div class="flex items-center justify-between gap-legacy-8">
        <DialogTitle>{{ t('cloud.sheet.title') }}</DialogTitle>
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
      <DialogDescription as="div">
        <CloudStatusCard
          v-if="status"
          :status="status"
          :progress="cloud.progress"
          :title-of="gameTitle"
          :choosing="sync.choosingId.value"
          @choose="sync.choose"
          @cancel="sync.cancel"
          @manage="manage"
        />
      </DialogDescription>
    </DialogContent>
  </Dialog>
</template>
