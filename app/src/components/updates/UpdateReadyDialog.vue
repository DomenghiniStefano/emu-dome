<script setup lang="ts">
// X06 on the phone (owner, 2026-12-04): a new version ready to install opens a popup over the
// shell, «EmuDome <versione> è qui», with «Aggiorna l'app» (the main action, first focus) and
// «Più tardi». The desktop and TV keep the card at the bottom right (UpdateReadyCard); the bell's
// notice carries the same button on the phone's notifications page. It lives in the shell only,
// so it never shows in game.
// «Aggiorna l'app» turns at once (Button `loading`) while the update starts (useUpdateOffer);
// meanwhile the quiet button only closes the popup («Chiudi»): the update goes on, its notice in
// the bell still shows it working. On Android it opens EmuDome's page in Google Play, where the
// user updates (#215, the note says so: `store`), and the offer is put off like «Più tardi».
// Controller: FlowDialog's own nav scope; B and Esc are the quiet button.
import { ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Clock, RefreshCw, X } from '@lucide/vue'
import FlowDialog from '@/components/game/FlowDialog.vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useUpdateOffer } from '@/composables/useUpdateOffer'

const { t } = useI18n()
const layout = useDeviceLayout()
const { version, busy, pressed, shown, store, later, restart } = useUpdateOffer()

/** Closed while the update goes on; a newer version offered opens it again. */
const closed = ref(false)
watch(version, () => (closed.value = false))

async function quiet() {
  if (busy.value) {
    closed.value = true
    return
  }
  await later()
}
</script>

<template>
  <FlowDialog
    v-if="shown && !closed && layout.touchDensity.value"
    :title="t('updates.ready', { version })"
    escape-closes
    @back="quiet"
  >
    <p class="m-legacy-0">{{ store ? t('updates.noteStore') : t('updates.note') }}</p>
    <template #actions>
      <Button
        :variant="ButtonVariant.Primary"
        :size="ButtonSize.Medium"
        :icon="RefreshCw"
        :loading="pressed"
        data-nav-initial
        @click="restart"
      >
        {{ busy ? t('updates.installing') : t('updates.restart') }}
      </Button>
      <Button :size="ButtonSize.Medium" :icon="busy ? X : Clock" @click="quiet">
        {{ busy ? t('updates.close') : t('updates.later') }}
      </Button>
    </template>
  </FlowDialog>
</template>
