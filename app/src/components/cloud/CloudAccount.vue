<script setup lang="ts">
// «Account Google collegato» and «Esci» (frames r10-y02): in the page's head on the desktop, a row
// across the page on the phone, beside the tabs in TV (CloudView places it). «Esci» forgets the
// sign-in on this device and turns while it runs. The account's name is never written here, so
// streamer mode has nothing to hide.
import { computed } from 'vue'
import { useI18n } from '@/i18n/typed'
import { LogOut } from '@lucide/vue'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { CardText } from '@/design-system/components/card'
import { uiMode } from '@/composables/useUiMode'
import { ACCOUNT, ACCOUNT_ROW } from './variants'

const props = defineProps<{ signingOut: boolean; row?: boolean }>()
const emit = defineEmits<{ signOut: [] }>()
const { t } = useI18n()
const place = computed(() => (props.row ? ACCOUNT_ROW : ACCOUNT))
</script>

<template>
  <div :class="place">
    <CardText>{{ t('cloud.page.account') }}</CardText>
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
