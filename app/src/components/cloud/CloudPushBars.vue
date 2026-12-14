<script setup lang="ts">
// The saves of a closed game going up to Google Drive (#195): a bar at the bottom of the shell,
// never over the game (it lives in the shell, which a game hides). One per game:
// - going up, once the push lasted PUSH_BAR_DELAY_MS: «Caricamento dei salvataggi di {title}», then
//   «Preparazione dei file» with a sweeping band until the first byte went up, then how much of how
//   much and a thin bar following each piece (its own push's progress, `pushProgress`);
// - done: «Salvataggi su Drive» · «{title} · puoi continuare su un altro dispositivo», for a
//   moment;
// - failed: «Salvataggi non caricati» and why, «Riprova» (the push again) and its X; it stays
//   until closed or a later push of that game went through.
// On the phone it sits where the toasts do, above the tab bar (the room the shell reports); on
// the desktop at the bottom centre, clear of the toasts (left) and the update card (right).
// Controller: inside the shell's nav scope, its buttons reached by the normal spatial steps (as
// UpdateReadyCard), no focus taken when it appears. The small sign in the top bar
// (CloudSyncSign) stays for the other transfers.
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { CloudCheck, CloudOff, CloudUpload, RefreshCw, X } from '@lucide/vue'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Progress } from '@/design-system-legacy/components/progress'
import { errorText, sizeLabel } from '@/i18n/labels'
import { toastAreaStyle } from '@/components/toasts/toasts'
import { useShellArea } from '@/components/shell/useShellArea'
import { transferShare } from './cloud'
import {
  cloud,
  dismissPushBar,
  pushProgress,
  retryPush,
  schedulePushBars,
  tidyPushBars,
} from './cloudState'
import { barShown, failReasonKey, nextChange, pushAmount, type PushBar } from './pushBar'

const { t } = useI18n()
const area = useShellArea()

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
const placeStyle = computed(() => (area.value ? toastAreaStyle(area.value) : undefined))

/** How much of the push went up, once its first byte did (null before: getting ready). */
const amount = (b: PushBar) => pushAmount(pushProgress(b.id))

function line(b: PushBar): string {
  switch (b.state) {
    case 'pushing': {
      const p = amount(b)
      return p
        ? t('cloud.pushBar.amount', { done: sizeLabel(p.done), total: sizeLabel(p.total) })
        : t('cloud.pushBar.starting')
    }
    case 'done':
      return t('cloud.pushBar.doneText', { title: b.title })
    case 'failed': {
      const key = failReasonKey(b.error)
      return key ? t(key) : errorText(b.error)
    }
  }
}

function heading(b: PushBar): string {
  switch (b.state) {
    case 'pushing':
      return t('cloud.pushBar.pushing', { title: b.title })
    case 'done':
      return t('cloud.pushBar.done')
    case 'failed':
      return t('cloud.pushBar.failed')
  }
}

const ICON = { pushing: CloudUpload, done: CloudCheck, failed: CloudOff } as const
const ICON_CLASS = {
  pushing: 'text-legacy-ink-muted',
  done: 'text-legacy-success',
  failed: 'text-legacy-danger',
} as const
</script>

<template>
  <div
    v-if="shown.length"
    :class="[
      'pointer-events-none fixed z-legacy-toast flex flex-col items-center gap-legacy-8',
      area
        ? 'px-legacy-section-x'
        : 'bottom-legacy-12 left-1/2 -translate-x-1/2 tv:bottom-legacy-tv-over-bar',
    ]"
    :style="placeStyle"
  >
    <section
      v-for="b in shown"
      :key="b.id"
      class="pointer-events-auto flex w-full max-w-legacy-toast items-center gap-legacy-8 rounded-legacy-card p-legacy-card-pad legacy-glass-thick"
      role="status"
      aria-live="polite"
    >
      <component
        :is="ICON[b.state]"
        :class="['flex-none', ICON_CLASS[b.state]]"
        :size="20"
        aria-hidden="true"
      />
      <div class="flex min-w-legacy-0 flex-1 flex-col gap-legacy-4">
        <span class="font-legacy-medium">{{ heading(b) }}</span>
        <span class="text-legacy-caption text-legacy-ink-muted">{{ line(b) }}</span>
        <Progress
          v-if="b.state === 'pushing'"
          :value="transferShare(amount(b))"
          :label="heading(b)"
        />
      </div>
      <template v-if="b.state === 'failed' || b.retrying">
        <Button
          :variant="ButtonVariant.Soft"
          :size="ButtonSize.RowTool"
          :icon="RefreshCw"
          :loading="b.state === 'pushing'"
          @click="retryPush(b.id)"
        >
          {{ t('cloud.pushBar.retry') }}
        </Button>
        <Button
          :variant="ButtonVariant.Ghost"
          :size="ButtonSize.RowAction"
          :icon="X"
          :label="t('cloud.pushBar.dismiss')"
          @click="dismissPushBar(b.id)"
        />
      </template>
    </section>
  </div>
</template>
