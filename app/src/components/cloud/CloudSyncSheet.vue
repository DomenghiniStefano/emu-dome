<script setup lang="ts">
// G14 tapped on the phone (#212): the small cloud of the top bar said nothing when touched. A
// Dialog (on the phone the sheet from the bottom) with the saves' status, the Cloud section's own
// card (CloudStatusBanner): which game goes up, which of how many, how far with its bar, «Annulla»
// where the transfer can be stopped (a sync; a push of saves never is), else how things stand with
// «Sincronizza ora». «Apri Cloud» leads to the Cloud section; B, Esc, the × and a tap outside close
// it.
import { computed, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Cloud } from '@lucide/vue'
import { ButtonEmphasis } from '@/design-system/components/button'
import { Dialog, type DialogAction } from '@/design-system/components/dialog'
import { useShellJump } from '@/components/shell/useShellJump'
import CloudStatusBanner from './CloudStatusBanner.vue'
import { cloud, gameTitle } from './cloudState'
import { useCloudAccount } from './useCloudAccount'
import { useCloudSync } from './useCloudSync'

const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const sync = useCloudSync()
const account = useCloudAccount()
const jump = useShellJump()
const status = computed(() => cloud.status)
const open = ref(true)

const actions = computed<DialogAction[]>(() => [
  {
    label: t('cloud.sheet.manage'),
    icon: Cloud,
    emphasis: ButtonEmphasis.Low,
    run: () => {
      open.value = false
      jump?.('cloudGames')
    },
  },
])
</script>

<template>
  <Dialog
    v-model:open="open"
    :title="t('cloud.sheet.title')"
    :actions="actions"
    @closed="emit('close')"
  >
    <CloudStatusBanner
      v-if="status"
      :status="status"
      :progress="cloud.progress"
      :title-of="gameTitle"
      :syncing-now="sync.syncing.value"
      :choosing="sync.choosingId.value"
      :signing-in="account.signingIn.value"
      @sync-now="sync.syncNow"
      @choose="sync.choose"
      @cancel="sync.cancel"
      @sign-in="account.signIn"
    />
  </Dialog>
</template>
