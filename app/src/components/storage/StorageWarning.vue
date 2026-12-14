<script setup lang="ts">
// E13 «Telefono quasi pieno» (Trello #29, the owner's option C): a warning at the top of the
// shell, «Spazio quasi finito: 380 MB liberi», with «Gestisci lo spazio», which opens that
// screen (StoragePage, in Settings › Salvataggi, through the shell's jump). The phone only (the
// shell mounts it there); the room is asked again whenever the shell shows (useStorageStatus.ts).
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { ArrowDown, ArrowRight, HardDrive } from '@lucide/vue'
import { Button } from '@/design-system-legacy/components/button'
import { useShellJump } from '@/components/shell/useShellJump'
import { sizeLabel } from '@/i18n/labels'
import { useStorageStatus } from './useStorageStatus'

// On «Gestisci lo spazio» itself (the computer, where the shell does not mount it) `freeUp` is the
// page's own action, taking the user to what frees room there; elsewhere the button opens the page.
const props = defineProps<{ freeUp?: () => void }>()
const { t } = useI18n()
const { status } = useStorageStatus()
// Mounted inside the shell, which provides the jump; elsewhere the button stays disabled.
const jump = useShellJump()

const free = computed(() => (status.value?.low ? sizeLabel(status.value.free) : null))
</script>

<template>
  <div
    v-if="free"
    class="flex flex-none items-center gap-legacy-8 rounded-legacy-card border border-legacy-warning-edge bg-legacy-warning-tint px-legacy-10 py-legacy-6"
    :class="props.freeUp ? '' : 'mx-legacy-12 mt-legacy-8'"
    role="status"
  >
    <HardDrive
      class="flex-none text-legacy-warning"
      :size="18"
      :stroke-width="1.75"
      aria-hidden="true"
    />
    <span class="min-w-legacy-0 flex-1">{{ t('storage.low', { free }) }}</span>
    <Button v-if="props.freeUp" :icon="ArrowDown" @click="props.freeUp()">
      {{ t('storage.freeUp') }}
    </Button>
    <Button v-else :icon="ArrowRight" :disabled="!jump" @click="jump?.('manageSpace')">
      {{ t('storage.manage') }}
    </Button>
  </div>
</template>
