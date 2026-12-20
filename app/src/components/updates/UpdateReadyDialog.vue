<script setup lang="ts">
// X06 on the phone (owner, 2026-12-04; Ridisegno 27: the Kit's Dialog, the sheet, composed with the
// Kit's density rules: the frame draws the desktop only): a new version ready to install opens it
// over the shell, «EmuDome <versione> è pronto», with «Aggiorna l’app» (High, the first focus)
// and «Più tardi». The desktop and TV keep the Banner at the bottom right (UpdateReadyCard); the
// bell's notice carries the same button. It lives in the shell only, so it never shows in game.
// «Aggiorna l’app» turns at once (`busy`) while the update starts (useUpdateOffer); meanwhile the
// quiet action only closes the Dialog («Chiudi»): the update goes on, its notice in the bell still
// shows it working. On Android it opens EmuDome's page in Google Play, where the user updates
// (#215, the note says so: `store`), and the offer is put off like «Più tardi».
// Controller: the Dialog's nav scope; B, Esc, the scrim and the sheet's handle are the quiet action.
import { computed, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Clock, RefreshCw, X } from '@lucide/vue'
import { ButtonEmphasis } from '@/design-system/components/button'
import { Dialog, type DialogAction } from '@/design-system/components/dialog'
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

const open = computed({
  get: () => shown.value && !closed.value && layout.touchDensity.value,
  // Every way out of the Dialog is the quiet action.
  set: now => {
    if (!now) void quiet()
  },
})

const actions = computed<DialogAction[]>(() => [
  {
    label: busy.value ? t('updates.close') : t('updates.later'),
    icon: busy.value ? X : Clock,
    emphasis: ButtonEmphasis.Medium,
    run: () => void quiet(),
  },
  {
    label: busy.value
      ? t('updates.installing')
      : store.value
        ? t('updates.restartStore')
        : t('updates.restart'),
    icon: RefreshCw,
    emphasis: ButtonEmphasis.High,
    busy: pressed.value,
    run: () => void restart(),
  },
])
</script>

<template>
  <Dialog
    v-model:open="open"
    :title="t('updates.ready', { version })"
    :text="store ? t('updates.noteStore') : t('updates.note')"
    :actions
  />
</template>
