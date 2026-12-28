<script setup lang="ts">
// The Cloud page before the sign-in (a10-000 … a10-002): the «Collega Google Drive» card: what
// the sync does in three points and «Accedi con Google» (High) with «EmuDome vede solo i file che
// crea.», the button across the card on the phone. A build without the Google client
// (`configured` false) or a system that cannot sign in yet (`supported` false) keeps the button
// unavailable and says why under it (`cloudNotConfigured` / `cloudSignInUnsupported`); the last
// failure (an expired access, say) is said there too, as a warning. While the browser is open the
// button turns and the line under it says to finish there.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Check, LogIn } from '@lucide/vue'
import type { CloudStatus, ErrorCode } from '@/emu'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { Card, CardText } from '@/design-system/components/card'
import { FieldNote, NoteTone, Unavailable } from '@/design-system/components/field'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { Text, TextTone } from '@/design-system/components/text'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'
import { errorText } from '@/i18n/labels'
import {
  SIGNED_OUT,
  SIGNED_OUT_ACT,
  SIGNED_OUT_ICON,
  SIGNED_OUT_POINT,
  SIGNED_OUT_POINTS,
} from './variants'

const props = defineProps<{ status: CloudStatus; signingIn: boolean }>()
const emit = defineEmits<{ signIn: [] }>()
const { t } = useI18n()
const { touchDensity } = useDeviceLayout()

/** Why the button cannot be used, else null. */
const blocked = computed<ErrorCode | null>(() => {
  if (!props.status.configured) return { code: 'cloudNotConfigured' }
  if (!props.status.supported) return { code: 'cloudSignInUnsupported' }
  return null
})
/** The last failure (an expired access, say), when the button can be used. */
const failure = computed(() => (blocked.value ? null : props.status.error))
const POINTS = ['saves', 'settings', 'games'] as const
/** The settings point's «this phone» / «this computer». */
const here = computed(() =>
  t(touchDensity.value && !uiMode.tv ? 'cloud.here.phone' : 'cloud.here.desk'),
)
</script>

<template>
  <Card :class="SIGNED_OUT">
    <LabelledBlock :title="t('cloud.signedOut.title')">
      <Text :tone="TextTone.Muted">{{ t('cloud.signedOut.lead') }}</Text>
    </LabelledBlock>
    <ul :class="SIGNED_OUT_POINTS">
      <li v-for="p in POINTS" :key="p" :class="SIGNED_OUT_POINT">
        <Check :class="SIGNED_OUT_ICON" aria-hidden="true" />
        <Text>{{ t(`cloud.signedOut.${p}`, { here }) }}</Text>
      </li>
    </ul>
    <div :class="SIGNED_OUT_ACT">
      <Unavailable v-if="blocked" v-slot="{ reasonId }" :reason="errorText(blocked)">
        <Button
          :emphasis="ButtonEmphasis.High"
          :icon="LogIn"
          :block="touchDensity"
          disabled
          :aria-describedby="reasonId"
          >{{ t('cloud.signedOut.signIn') }}</Button
        >
      </Unavailable>
      <Button
        v-else
        :emphasis="ButtonEmphasis.High"
        :icon="LogIn"
        :block="touchDensity"
        :busy="signingIn"
        data-nav-initial
        @click="emit('signIn')"
        >{{ t('cloud.signedOut.signIn') }}</Button
      >
      <CardText>{{
        signingIn ? t('cloud.signedOut.signingIn') : t('cloud.signedOut.privacy')
      }}</CardText>
    </div>
    <FieldNote v-if="failure" :tone="NoteTone.Warning" role="alert">{{
      errorText(failure)
    }}</FieldNote>
  </Card>
</template>
