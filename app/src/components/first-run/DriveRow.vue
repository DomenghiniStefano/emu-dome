<script setup lang="ts">
// S06's Google Drive row (#112), a SettingRow: «Accedi con Google» signs in as the Cloud section's
// button does (useCloudAccount: the system browser, its waiting line meanwhile, a failure told
// through failCloud); signed in, the account and a Success badge. Where sign-in is not possible
// (a build without the Google client, Android) the button stays unavailable with the reason
// (driveRow.ts). The frame (r01-s06) draws one line under the name, the description: the status
// takes its place, as the import rows' found / imported line does. Optional: the first run
// finishes without it.
import { computed, onMounted } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { LogIn } from '@lucide/vue'
import { Badge, BadgeTone } from '@/design-system/components/badge'
import { Button, ButtonSize } from '@/design-system/components/button'
import { SettingRow } from '@/design-system/components/setting-row'
import { cloud, failCloud, loadStatus } from '@/components/cloud/cloudState'
import { useCloudAccount } from '@/components/cloud/useCloudAccount'
import { errorText } from '@/i18n/labels'
import { driveRow } from './driveRow'

const { t } = useI18n()
const streamer = useStreamerMode()
const account = useCloudAccount()
const row = computed(() => driveRow(cloud.status, account.signingIn.value))

/** The line in place of the description: why not, the browser waiting, or the account. */
const line = computed(() => {
  const r = row.value
  switch (r.kind) {
    case 'blocked':
      return errorText(r.reason)
    case 'signingIn':
      return t('cloud.signedOut.signingIn')
    case 'signedIn':
      return streamer.on.value
        ? t('settings.cloud.acct.name')
        : t('cloud.header.account', { name: r.name ?? t('cloud.header.accountUnknown') })
    case 'unknown':
    case 'signedOut':
      return undefined
  }
  return undefined
})

// The app reads the status at startup (useCloudEvents); asked here too if it has not answered.
onMounted(async () => {
  if (cloud.status) return
  try {
    await loadStatus()
  } catch (e) {
    failCloud(e)
  }
})
</script>

<template>
  <SettingRow
    v-slot="{ describedby }"
    :title="t('firstRun.ready.drive')"
    :desc="line ?? t('firstRun.ready.driveDesc')"
  >
    <Badge v-if="row.kind === 'signedIn'" :tone="BadgeTone.Success">{{
      t('firstRun.ready.driveDone')
    }}</Badge>
    <Button
      v-else
      :size="ButtonSize.Small"
      :icon="LogIn"
      :busy="row.kind === 'signingIn'"
      :disabled="row.kind !== 'signedOut' && row.kind !== 'signingIn'"
      :aria-describedby="describedby"
      @click="account.signIn"
    >
      {{ t('firstRun.ready.driveSignIn') }}
    </Button>
  </SettingRow>
</template>
