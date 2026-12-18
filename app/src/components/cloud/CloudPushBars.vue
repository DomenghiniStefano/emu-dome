<script setup lang="ts">
// The saves of a closed game going up to Google Drive (#195; frames r04-g14-invio-a-google-drive-
// dopo-l-uscita-d / -p): a Snackbar in the shell's Snackbar place, never over the game (it lives in
// the shell, which a game hides). One per game, one under the other:
// - going up, once the push lasted PUSH_BAR_DELAY_MS (or at once after «Riprova»): an outcome in
//   progress, the turning wheel, «Invio dei salvataggi a Google Drive · puoi continuare»;
// - done: «Salvataggi su Drive · {title} · puoi continuare su un altro dispositivo», for a moment;
// - failed: an error, «Salvataggi non caricati · why», «Riprova» (the push again) and its ×; it
//   stays until closed or a later push of that game went through.
// Controller: inside the shell's nav scope, its buttons reached by the normal spatial steps, no
// focus taken when it appears. The small sign in the top bar (CloudSyncSign) stays for the other
// transfers.
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { cn } from '@/design-system/lib/cn'
import { Snackbar, SnackbarHostForm, SnackbarTone } from '@/design-system/components/snackbar'
import { snackbarHostVariants } from '@/design-system/components/snackbar/variants'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'
import { ShellNav } from '@/lib/phoneLayout'
import { errorText } from '@/i18n/labels'
import { cloud, dismissPushBar, retryPush, schedulePushBars, tidyPushBars } from './cloudState'
import { barShown, failReasonKey, nextChange, type PushBar } from './pushBar'

const { t } = useI18n()
const layout = useDeviceLayout()

// The clock the bars are shown by: moved when one shows or goes by itself.
const now = ref(Date.now())
function tick() {
  now.value = Date.now()
  tidyPushBars(now.value)
}
watch(
  () => cloud.pushBars,
  bars => {
    now.value = Date.now()
    schedulePushBars(nextChange(bars, now.value), tick)
  },
  { immediate: true },
)
watch(now, n => schedulePushBars(nextChange(cloud.pushBars, n), tick))
onBeforeUnmount(() => schedulePushBars(null, tick))

const shown = computed(() => cloud.pushBars.filter(b => barShown(b, now.value)))

// The shell's Snackbar place (ToastStack's, outside the game).
const form = computed(() => {
  if (uiMode.tv) return SnackbarHostForm.Tv
  if (!layout.touchDensity.value) return SnackbarHostForm.Desk
  return layout.nav.value === ShellNav.Column ? SnackbarHostForm.PhoneLand : SnackbarHostForm.Phone
})
const host = computed(() =>
  cn(snackbarHostVariants({ form: form.value }), 'fixed flex-col items-center gap-2'),
)

function text(b: PushBar): string {
  switch (b.state) {
    case 'pushing':
      return t('cloud.pushBar.sending')
    case 'done':
      return `${t('cloud.pushBar.done')} · ${t('cloud.pushBar.doneText', { title: b.title })}`
    case 'failed': {
      const key = failReasonKey(b.error)
      return `${t('cloud.pushBar.failed')} · ${key ? t(key) : errorText(b.error)}`
    }
  }
}
// A Snackbar outside a host only draws its action and says `action`: the bar's own listener runs it.
const retry = computed(() => ({ label: t('cloud.pushBar.retry'), run: () => undefined }))
</script>

<template>
  <!-- Always there, so a reader hears the first bar. -->
  <div data-slot="ed-snackbar-host" role="status" :class="host">
    <Snackbar
      v-for="b in shown"
      :key="b.id"
      :text="text(b)"
      :tone="b.state === 'failed' ? SnackbarTone.Error : SnackbarTone.Neutral"
      :busy="b.state === 'pushing'"
      :action="b.state === 'failed' ? retry : undefined"
      :form
      @action="retryPush(b.id)"
      @close="dismissPushBar(b.id)"
    />
  </div>
</template>
