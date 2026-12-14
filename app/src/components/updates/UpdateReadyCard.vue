<script setup lang="ts">
// X06 «Aggiornamento disponibile» (owner, 2026-11-22, Trello #32 / #44): when a new version is
// ready, a small glass card at the bottom right of the shell, never blocking: «EmuDome <versione>
// è qui · EmuDome si riavvia per aggiornarsi. I giochi e i salvataggi non cambiano.», «Più tardi»
// and the main action «Aggiorna l’app». It lives in the shell only, so it never shows in game (it
// waits until the library is back). Controller: inside the shell's nav scope, reached by the
// normal spatial steps (nav.ts), no focus taken when it appears. In TV mode it sits over the TV
// button bar (shell/TvButtonBar.vue), lined up with the bar's edge. Not on the phone: there it
// covered the tab bar (#212), and the phone has its popup instead (UpdateReadyDialog).
import { useI18n } from '@/i18n/typed'
import { Clock, RefreshCw } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useUpdateOffer } from '@/composables/useUpdateOffer'

const { t } = useI18n()
const layout = useDeviceLayout()
const { version, busy, pressed, shown, store, later, restart } = useUpdateOffer()
</script>

<template>
  <!-- The wrapper places the card (its edges are not zoomed); the card inside is shown `legacy-zoom-tv`
       larger in TV mode (#233). -->
  <div
    v-if="shown && !layout.touchDensity.value"
    class="pointer-events-none fixed right-legacy-12 bottom-legacy-12 z-legacy-toast tv:right-legacy-tv-edge tv:bottom-legacy-tv-over-bar"
  >
    <section
      class="pointer-events-auto flex max-w-legacy-toast flex-col gap-legacy-8 rounded-legacy-card p-legacy-card-pad legacy-glass-thick tv:legacy-zoom-tv"
      :aria-label="t('updates.title')"
      aria-live="polite"
    >
      <div class="flex flex-col gap-legacy-4">
        <span class="font-legacy-semibold">{{ t('updates.ready', { version }) }}</span>
        <span class="text-legacy-caption text-legacy-ink-muted">{{
          store ? t('updates.noteStore') : t('updates.note')
        }}</span>
      </div>
      <div class="flex items-center justify-end gap-legacy-8">
        <Button
          :variant="ButtonVariant.GhostRegular"
          :size="ButtonSize.Small"
          :icon="Clock"
          :disabled="busy"
          @click="later"
        >
          {{ t('updates.later') }}
        </Button>
        <Button
          :variant="ButtonVariant.Primary"
          :size="ButtonSize.Small"
          :icon="RefreshCw"
          :loading="pressed"
          @click="restart"
        >
          {{ busy ? t('updates.installing') : t('updates.restart') }}
        </Button>
      </div>
    </section>
  </div>
</template>
