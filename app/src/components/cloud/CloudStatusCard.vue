<script setup lang="ts">
// The saves' general status at the top of the Cloud section (#190), from what this device knows
// (the status and the transfer events: no call to Drive):
// - something moving: what and for which game («Sincronizzo Pokémon Platino»), which game of how
//   many and how far («2 di 3 giochi · 45 %»), a bar once its size is known (never an empty
//   one), and «Annulla» for what the user can stop (a sync, a game file going up or down);
// - otherwise how things stand: a failure (E07 / E08 / E09… in their own texts), the games with
//   two versions with a link to choose each, the games waiting for Drive, or «Salvataggi al
//   sicuro» with the last update and how many games.
// Under it, in one line, Google Drive and EmuDome's folder, with «Gestisci» (account, folder,
// space: CloudManage).
import { computed, type Component } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useStreamerMode } from '@/composables/useStreamerMode'
import {
  CircleCheck,
  Clock,
  Cloud,
  CloudDownload,
  CloudUpload,
  RefreshCw,
  Settings2,
  TriangleAlert,
  X,
} from '@lucide/vue'
import type { CloudProgress, CloudStatus, GameId } from '@/emu'
import { Button, ButtonSize, ButtonVariant } from '@/design-system-legacy/components/button'
import { Card } from '@/design-system-legacy/components/card'
import { Progress } from '@/design-system-legacy/components/progress'
import { errorText, saveWhenLabel } from '@/i18n/labels'
import { cancelTarget, statusLine, transferKey, type StatusLine, type TransferLine } from './cloud'

const props = defineProps<{
  status: CloudStatus
  /** The transfer running (`cloud://progress`), null when none is. */
  progress: CloudProgress | null
  /** A game's title by its id (the library's, else Drive's list), for the words and links. */
  titleOf: (id: GameId) => string
  /** The game whose versions are being read from Drive («Scegli la versione»), null when none. */
  choosing: GameId | null
}>()
const emit = defineEmits<{ choose: [GameId]; cancel: [GameId | null]; manage: [] }>()
const { t } = useI18n()
const streamer = useStreamerMode()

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
  busy: { is: RefreshCw, ink: 'text-legacy-ink-muted', moving: true },
  error: { is: TriangleAlert, ink: 'text-legacy-warning', moving: false },
  conflicts: { is: TriangleAlert, ink: 'text-legacy-warning', moving: false },
  pending: { is: Clock, ink: 'text-legacy-ink-muted', moving: false },
  synced: { is: CircleCheck, ink: 'text-legacy-success', moving: false },
  never: { is: Cloud, ink: 'text-legacy-ink-muted', moving: false },
}

const icon = computed<StateIcon>(() => {
  const l = line.value
  if (l.kind === 'transfer')
    return { is: PHASE_ICON[l.phase], ink: 'text-legacy-ink-muted', moving: true }
  return STATE_ICON[l.kind]
})

function transferText(tr: TransferLine): string {
  const title = tr.title ?? (tr.game ? props.titleOf(tr.game) : '')
  return t(transferKey(tr), { title })
}

const headline = computed(() => {
  const l = line.value
  if (l.kind === 'transfer') return transferText(l)
  if (l.kind === 'error') return errorText(l.error)
  if (l.kind === 'conflicts' || l.kind === 'pending')
    return t(`cloud.status.${l.kind}`, { n: l.n }, l.n)
  if (l.kind === 'synced') return t('cloud.status.safe')
  return t(`cloud.status.${l.kind}`)
})

/** «2 di 3 giochi»: in a sync of more than one game. */
function stepText(tr: TransferLine): string | null {
  if (tr.step === null || tr.steps === null || tr.steps < 2) return null
  return t('cloud.transfer.step', { step: tr.step, steps: tr.steps })
}

/** A transfer's second line: which game of how many, how far. */
function transferDetail(tr: TransferLine): string | null {
  const share =
    tr.share === null ? null : t('cloud.transfer.percent', { percent: Math.round(tr.share) })
  const parts = [stepText(tr), share].filter((p): p is string => p !== null)
  return parts.length ? parts.join(' · ') : null
}

/** Under the headline: a transfer's detail, else when the saves last went through. */
const detail = computed(() => {
  const l = line.value
  if (l.kind === 'transfer') return transferDetail(l)
  if (l.kind === 'synced') {
    const when = saveWhenLabel(l.at)
    return l.games > 0
      ? t('cloud.status.updated', { when, n: l.games }, l.games)
      : t('cloud.status.updatedNoGames', { when })
  }
  const at = props.status.lastSync
  if (at === null || l.kind === 'busy' || l.kind === 'never') return null
  const when = saveWhenLabel(at)
  return l.kind === 'conflicts'
    ? t('cloud.status.rest', { when })
    : t('cloud.status.last', { when })
})

/** The account line: Google Drive and EmuDome's folder once Drive named it. */
const where = computed(() =>
  props.status.folder
    ? streamer.on.value
      ? t('cloud.account.folderHidden')
      : t('cloud.account.folder', { name: props.status.folder.name })
    : t('cloud.account.noFolder'),
)
</script>

<template>
  <Card class="gap-legacy-8">
    <div class="flex min-w-legacy-0 items-start gap-legacy-8">
      <!-- The pulse is on the container: the strokes fade together, never overlapping. -->
      <span class="flex flex-none" :class="[icon.ink, icon.moving && 'animate-legacy-save-pulse']">
        <component :is="icon.is" :size="20" :stroke-width="1.75" aria-hidden="true" />
      </span>
      <div class="flex min-w-legacy-0 flex-1 flex-col gap-legacy-2">
        <span class="min-w-legacy-0 text-legacy-label-lead wrap-anywhere" role="status">{{
          headline
        }}</span>
        <span v-if="detail" class="text-legacy-caption text-legacy-ink-muted tabular-nums">{{
          detail
        }}</span>
        <div
          v-if="status.conflicts.length"
          class="mt-legacy-4 flex flex-wrap gap-x-legacy-16 gap-y-legacy-4"
        >
          <Button
            v-for="id in status.conflicts"
            :key="id"
            :variant="ButtonVariant.Link"
            :size="ButtonSize.Text"
            :loading="choosing === id"
            @click="emit('choose', id)"
          >
            {{ t('cloud.status.choose', { title: titleOf(id) }) }}
          </Button>
        </div>
      </div>
      <Button
        v-if="transfer?.cancellable"
        class="flex-none"
        :size="ButtonSize.Small"
        :icon="X"
        @click="emit('cancel', cancelTarget(transfer))"
      >
        {{ t('cloud.transfer.cancel') }}
      </Button>
    </div>
    <Progress
      v-if="transfer && transfer.share !== null"
      class="w-full"
      :value="transfer.share"
      :label="headline"
    />
    <div
      class="flex min-w-legacy-0 flex-wrap items-center gap-x-legacy-8 gap-y-legacy-4 border-t border-legacy-line pt-legacy-8 text-legacy-caption text-legacy-ink-muted"
    >
      <Cloud class="flex-none" :size="14" :stroke-width="1.75" aria-hidden="true" />
      <span class="min-w-legacy-0 flex-1 wrap-anywhere">{{ where }}</span>
      <Button :size="ButtonSize.Small" :icon="Settings2" @click="emit('manage')">
        {{ t('cloud.account.manage') }}
      </Button>
    </div>
  </Card>
</template>
