<script setup lang="ts">
// The Cloud section's one status line (Trello #31): always says what it refers to.
// - Something moving: what and for which game («Carico Pokémon Platino su Drive · 45 %»), a bar
//   only once its size is known (never an empty one), and an X for what the user can stop (a sync,
//   a game file going up or down: `cancellable`).
// - Otherwise how things stand: a failure (E07 / E08 / E09… in their own texts), the games with two
//   versions with a link to choose each, the games waiting for Drive, all synced with when.
// Under it the Drive space in one line, and on the side «Sincronizza ora».
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  CircleCheck,
  Clock,
  Cloud,
  CloudDownload,
  CloudUpload,
  RefreshCw,
  TriangleAlert,
  X,
} from '@lucide/vue'
import type { CloudProgress, CloudStatus, GameId } from '@/emu'
import { Button, ButtonSize, ButtonVariant } from '@/design-system/components/button'
import { Card } from '@/design-system/components/card'
import { Progress } from '@/design-system/components/progress'
import { errorText, saveWhenLabel, sizeLabel } from '@/i18n/labels'
import {
  cancelTarget,
  spaceBar,
  statusLine,
  transferKey,
  type StatusLine,
  type TransferLine,
} from './cloud'

const props = defineProps<{
  status: CloudStatus
  /** The transfer running (`cloud://progress`), null when none is. */
  progress: CloudProgress | null
  /** A game's title by its id (the library's, else Drive's list), for the words and links. */
  titleOf: (id: GameId) => string
  /** «Sincronizza ora» pressed here is running: the button turns. */
  syncingNow: boolean
}>()
const emit = defineEmits<{ syncNow: []; choose: [GameId]; cancel: [GameId | null] }>()
const { t } = useI18n()

const line = computed<StatusLine>(() => statusLine(props.status, props.progress))
const transfer = computed<TransferLine | null>(() =>
  line.value.kind === 'transfer' ? line.value : null,
)

const PHASE_ICON: Record<TransferLine['phase'], Component> = {
  pulling: CloudDownload,
  downloading: CloudDownload,
  pushing: CloudUpload,
  uploading: CloudUpload,
  syncing: RefreshCw,
}

interface StateIcon {
  is: Component
  ink: string
  /** Pulses: something runs. */
  moving: boolean
}

/** The icon of each state but a transfer (whose icon is its phase's). */
const STATE_ICON: Record<Exclude<StatusLine['kind'], 'transfer'>, StateIcon> = {
  busy: { is: RefreshCw, ink: 'text-ink-muted', moving: true },
  error: { is: TriangleAlert, ink: 'text-warning', moving: false },
  conflicts: { is: TriangleAlert, ink: 'text-warning', moving: false },
  pending: { is: Clock, ink: 'text-ink-muted', moving: false },
  synced: { is: CircleCheck, ink: 'text-success', moving: false },
  never: { is: Cloud, ink: 'text-ink-muted', moving: false },
}

const icon = computed<StateIcon>(() => {
  const l = line.value
  if (l.kind === 'transfer') return { is: PHASE_ICON[l.phase], ink: 'text-ink-muted', moving: true }
  return STATE_ICON[l.kind]
})

function transferText(tr: TransferLine): string {
  const title = tr.title ?? (tr.game ? props.titleOf(tr.game) : '')
  const text = t(transferKey(tr), { title })
  return tr.share === null
    ? t('cloud.transfer.running', { text })
    : t('cloud.transfer.share', { text, percent: Math.round(tr.share) })
}

const headline = computed(() => {
  const l = line.value
  if (l.kind === 'transfer') return transferText(l)
  if (l.kind === 'error') return errorText(l.error)
  if (l.kind === 'conflicts' || l.kind === 'pending')
    return t(`cloud.status.${l.kind}`, { n: l.n }, l.n)
  if (l.kind === 'synced' && props.status.lastSync !== null)
    return t('cloud.status.syncedAt', { when: saveWhenLabel(props.status.lastSync) })
  return t(`cloud.status.${l.kind}`)
})

/** When the last sync went through, where the headline does not already say it. */
const lastLine = computed(() => {
  const at = props.status.lastSync
  const kind = line.value.kind
  if (at === null || kind === 'synced' || kind === 'transfer' || kind === 'busy') return null
  const when = saveWhenLabel(at)
  return kind === 'conflicts' ? t('cloud.status.rest', { when }) : t('cloud.status.last', { when })
})

/** The Drive space in one line, once Drive measured it. */
const spaceLine = computed(() => {
  const bar = spaceBar(props.status)
  if (!bar) return null
  const emudome = sizeLabel(bar.emudomeBytes)
  if (bar.limit === null || bar.free === null) return t('cloud.space.compactUnlimited', { emudome })
  return t('cloud.space.compact', {
    free: sizeLabel(bar.free),
    total: sizeLabel(bar.limit),
    emudome,
  })
})
</script>

<template>
  <Card class="flex-row flex-wrap items-center gap-x-16 gap-y-8">
    <div class="flex min-w-0 flex-1 basis-tile-min items-start gap-8">
      <!-- The pulse is on the container: the strokes fade together, never overlapping. -->
      <span class="flex flex-none" :class="[icon.ink, icon.moving && 'animate-save-pulse']">
        <component :is="icon.is" :size="20" :stroke-width="1.75" aria-hidden="true" />
      </span>
      <div class="flex min-w-0 flex-1 flex-col gap-4">
        <span class="min-w-0 text-label-lead wrap-anywhere" role="status">{{ headline }}</span>
        <Progress
          v-if="transfer && transfer.share !== null"
          class="w-full"
          :value="transfer.share"
          :label="headline"
        />
        <span v-if="lastLine" class="text-caption text-ink-muted">{{ lastLine }}</span>
        <span v-if="spaceLine" class="text-caption text-ink-muted tabular-nums">{{
          spaceLine
        }}</span>
        <div v-if="status.conflicts.length" class="mt-4 flex flex-wrap gap-x-16 gap-y-4">
          <Button
            v-for="id in status.conflicts"
            :key="id"
            :variant="ButtonVariant.Link"
            :size="ButtonSize.Text"
            @click="emit('choose', id)"
          >
            {{ t('cloud.status.choose', { title: titleOf(id) }) }}
          </Button>
        </div>
      </div>
      <Button
        v-if="transfer?.cancellable"
        class="flex-none"
        :size="ButtonSize.ToolIcon"
        :icon="X"
        :label="t('cloud.transfer.cancel')"
        @click="emit('cancel', cancelTarget(transfer))"
      />
    </div>
    <Button
      :size="ButtonSize.Tall"
      :disabled="status.syncing && !syncingNow"
      :loading="syncingNow"
      :icon="RefreshCw"
      data-nav-initial
      @click="emit('syncNow')"
    >
      {{ t('cloud.status.syncNow') }}
    </Button>
  </Card>
</template>
