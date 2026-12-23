<script setup lang="ts">
// «Account Google collegato» and «Esci» (frames r10-y02): in the page's head on the desktop, a row
// across the page on the phone, beside the tabs in TV (CloudView places it). Under the frame's
// words, which account it is: its name and email (not in the frames; the old «Gestisci» showed
// them), none of it in streamer mode (`accountLine`) nor in TV, where the line keeps the frame's
// words only so the third tab beside it is not cut (UX decision 58). «Esci» forgets the sign-in on
// this device and turns while it runs.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { LogOut } from '@lucide/vue'
import type { CloudAccount } from '@/emu'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { CardText, CardTextKind } from '@/design-system/components/card'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { uiMode } from '@/composables/useUiMode'
import { accountLine } from './cloud'
import { ACCOUNT, ACCOUNT_ID, ACCOUNT_ROW, ACCOUNT_WHO } from './variants'

const props = defineProps<{
  account: CloudAccount | null
  signingOut: boolean
  row?: boolean
}>()
const emit = defineEmits<{ signOut: [] }>()
const { t } = useI18n()
const streamer = useStreamerMode()
const place = computed(() => (props.row ? ACCOUNT_ROW : ACCOUNT))
const who = computed(() => (uiMode.tv ? null : accountLine(props.account, streamer.on.value)))
</script>

<template>
  <div :class="place">
    <div :class="ACCOUNT_WHO">
      <CardText>{{ t('cloud.page.account') }}</CardText>
      <CardText v-if="who" :kind="CardTextKind.Value" :class="ACCOUNT_ID">{{ who }}</CardText>
    </div>
    <Button
      :emphasis="ButtonEmphasis.Low"
      :size="uiMode.tv ? ButtonSize.Medium : ButtonSize.Small"
      :icon="LogOut"
      :busy="signingOut"
      @click="emit('signOut')"
      >{{ t('cloud.header.signOut') }}</Button
    >
  </div>
</template>
