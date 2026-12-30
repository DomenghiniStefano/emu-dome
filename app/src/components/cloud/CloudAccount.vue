<script setup lang="ts">
// «Account Google collegato» and «Esci» (a10-000 … a10-007), at the foot of the status card. Under
// the frame's words, which account it is: its name and email (not in the frames; the old «Gestisci»
// showed them), none of it in streamer mode (`accountLine`) nor in TV, where the line keeps the
// frame's words only. «Esci» forgets the sign-in on this device and turns while it runs.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { LogOut } from '@lucide/vue'
import type { CloudAccount } from '@/emu'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { CardText, CardTextKind } from '@/design-system/components/card'
import { useStreamerMode } from '@/composables/useStreamerMode'
import { uiMode } from '@/composables/useUiMode'
import { accountLine } from './cloud'
import { ACCOUNT_ID, ACCOUNT_WHO } from './variants'

const props = defineProps<{
  account: CloudAccount | null
  signingOut: boolean
}>()
const emit = defineEmits<{ signOut: [] }>()
const { t } = useI18n()
const streamer = useStreamerMode()
const who = computed(() => (uiMode.tv ? null : accountLine(props.account, streamer.on.value)))
</script>

<!-- The words and «Esci» are the foot's own children (`ed-banner__foot`), so it lays them out and
pulls «Esci» to the card's optical edge. -->
<template>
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
</template>
