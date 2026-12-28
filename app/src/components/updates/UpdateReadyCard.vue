<script setup lang="ts">
// X06 «Aggiornamento pronto» (Ridisegno 27, frame r13-x06-aggiornamento-pronto-d): when a new
// version is ready, the Kit's Banner floating at the bottom right of the shell, never blocking:
// «EmuDome <versione> è pronto», «I giochi e i salvataggi non cambiano.», «Riavvia e aggiorna»
// (Medium Small, it turns at once and says «Aggiornamento…» while the update goes on) and «Più
// tardi» (Low Small, unavailable meanwhile). It lives in the shell only, so it never shows in game
// (it waits until the library is back). Controller: inside the shell's nav scope, reached by the
// normal spatial steps (nav.ts), no focus taken when it appears. In TV it sits over the TV button
// bar, on the TV margin. Not on the phone: there it covered the tab bar (#212), and X06 is the
// desktop's only (Ridisegno 2 · 14): the phone updates through Google Play, the bell's update
// notice keeps its «Aggiorna».
import { useI18n } from '@/i18n/typed'
import { Clock, RefreshCw } from '@lucide/vue'
import { Banner } from '@/design-system/components/banner'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useUpdateOffer } from '@/composables/useUpdateOffer'
import { UPDATE_CARD } from './variants'

const { t } = useI18n()
const layout = useDeviceLayout()
const { version, busy, pressed, shown, store, later, restart } = useUpdateOffer()
</script>

<template>
  <div v-if="shown && !layout.touchDensity.value" :class="UPDATE_CARD">
    <Banner :title="t('updates.ready', { version })">
      {{ store ? t('updates.noteStore') : t('updates.note') }}
      <template #actions>
        <Button :size="ButtonSize.Small" :icon="RefreshCw" :busy="pressed" @click="restart">{{
          busy ? t('updates.installing') : store ? t('updates.restartStore') : t('updates.restart')
        }}</Button>
        <Button
          :emphasis="ButtonEmphasis.Low"
          :size="ButtonSize.Small"
          :icon="Clock"
          :disabled="busy"
          @click="later"
          >{{ t('updates.later') }}</Button
        >
      </template>
    </Banner>
  </div>
</template>
