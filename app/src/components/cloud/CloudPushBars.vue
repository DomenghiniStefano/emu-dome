<script setup lang="ts">
// The saves of a closed game going up to Google Drive (#195; frames r04-g14-invio-a-google-drive-
// dopo-l-uscita-d / -p): a Snackbar in the shell's Snackbar place, never over the game (it lives in
// the shell, which a game hides). One per game, one under the other; the toasts sit above them
// (toastLift.ts), never on top. Each is `lasting`: its action and × in every form, TV included.
// - going up, once the push lasted PUSH_BAR_DELAY_MS (or at once after «Riprova»): the turning
//   wheel, «Invio dei salvataggi a Google Drive · puoi continuare», then how much went up
//   («· 3,2 MB di 19 MB») once its first byte did; after «Riprova» its button turns and the ×
//   stays;
// - done: «Salvataggi su Google Drive · {title} · puoi continuare su un altro dispositivo», for a moment;
// - failed: an error, «Salvataggi non caricati · why», «Riprova» (the push again) and its ×; it
//   stays until closed or a later push of that game went through.
// Controller: inside the shell's nav scope, its buttons reached by the normal spatial steps, no
// focus taken when it appears. The Cloud's state in the shell (CloudStatus `sync`) stays for the
// other transfers.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { cn } from '@/design-system/lib/cn'
import {
  Snackbar,
  SnackbarHostForm,
  SnackbarTone,
  type SnackbarAction,
} from '@/design-system/components/snackbar'
import { snackbarHostVariants } from '@/design-system/components/snackbar/variants'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'
import { ShellNav } from '@/lib/phoneLayout'
import { errorText, sizeLabel } from '@/i18n/labels'
import { toastLift } from '@/components/toasts/toastLift'
import {
  cloud,
  dismissPushBar,
  pushProgress,
  retryPush,
  schedulePushBars,
  tidyPushBars,
} from './cloudState'
import {
  PUSH_BARS,
  PUSH_BARS_GAP,
  barShown,
  failReasonKey,
  nextChange,
  pushAmount,
  type PushBar,
} from './pushBar'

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

const shown = computed(() => cloud.pushBars.filter(b => barShown(b, now.value)))

// The shell's Snackbar place (ToastStack's, outside the game).
const form = computed(() => {
  if (uiMode.tv) return SnackbarHostForm.Tv
  if (!layout.touchDensity.value) return SnackbarHostForm.Desk
  return layout.nav.value === ShellNav.Column ? SnackbarHostForm.PhoneLand : SnackbarHostForm.Phone
})
const host = computed(() => cn(snackbarHostVariants({ form: form.value }), PUSH_BARS))

// The column's height lifts the toasts above it (toastLift.ts).
const root = ref<HTMLElement | null>(null)
let watcher: ResizeObserver | null = null
function measure() {
  const h = root.value?.offsetHeight ?? 0
  toastLift.value = h > 0 ? h + PUSH_BARS_GAP : 0
}
onMounted(() => {
  measure()
  if (typeof ResizeObserver === 'undefined' || !root.value) return
  watcher = new ResizeObserver(measure)
  watcher.observe(root.value)
})
onBeforeUnmount(() => {
  schedulePushBars(null, tick)
  watcher?.disconnect()
  toastLift.value = 0
})

function text(b: PushBar): string {
  switch (b.state) {
    case 'pushing': {
      const p = pushAmount(pushProgress(b.id))
      return p
        ? t('cloud.pushBar.sendingAmount', { done: sizeLabel(p.done), total: sizeLabel(p.total) })
        : t('cloud.pushBar.sending')
    }
    case 'done':
      return `${t('cloud.pushBar.done')} · ${t('cloud.pushBar.doneText', { title: b.title })}`
    case 'failed': {
      const key = failReasonKey(b.error)
      return `${t('cloud.pushBar.failed')} · ${key ? t(key) : errorText(b.error)}`
    }
  }
}
/** «Riprova» on a failed bar, and turning on one pushing again after it. */
function retry(b: PushBar): SnackbarAction | undefined {
  if (b.state !== 'failed' && !b.retrying) return undefined
  return {
    label: t('cloud.pushBar.retry'),
    busy: b.state === 'pushing',
    run: () => retryPush(b.id),
  }
}
</script>

<template>
  <!-- Always there, so a reader hears the first bar. -->
  <div ref="root" data-slot="ed-snackbar-host" role="status" :class="host">
    <Snackbar
      v-for="b in shown"
      :key="b.id"
      :text="text(b)"
      :tone="b.state === 'failed' ? SnackbarTone.Error : SnackbarTone.Neutral"
      :busy="b.state === 'pushing'"
      :action="retry(b)"
      :form
      lasting
      @action="retry(b)?.run()"
      @close="dismissPushBar(b.id)"
    />
  </div>
</template>
