<script setup lang="ts">
// The saves' status at the top of the Cloud section (#190; Kit «Banner» `--status`, frames r10-y02),
// from what this device knows (the status and the transfer events: no call to Drive):
// - fine: «Tutto è sincronizzato» with `circle-check` and «Ultima sincronizzazione: Oggi, 11:06»;
// - a failure: Warning, its title and what to do (E07 offline, E08 access expired with «Accedi di
//   nuovo con Google», E09 Drive full; any other its own text);
// - games with two versions: Warning, «N gioco ha due versioni da scegliere», «Scegli la versione»
//   (High, the first of them) beside «Sincronizza ora» (Low);
// - games waiting for Drive, never synced: their line;
// - something moving: what and for which game, which of how many and how far, its bar in place of
//   the space, and «Annulla» for what the user can stop (a sync, a game file).
// The state's word before the title is for the screen reader («Sincronizzato: »). The meter is the
// Drive space as last measured: «Spazio su Google Drive» (the phone «Spazio su Drive»), «9,4 GB
// liberi di 15 GB», and under it «EmuDome 2,1 GB · Altri file 3,5 GB»; with no limit or no measure
// yet only that line. «Sincronizza ora» is Small on the desktop, across the card on the phone; it
// is always there, unavailable while access expired or while «Annulla» can stop a transfer
// (E08's buttons are not in the frames). «Scegli la versione di «title»» on the desktop and in TV,
// «Scegli la versione» named with the game on the phone. The title is a live region
// (`role="status"`): a screen reader hears each change. «Ultima sincronizzazione» says how many
// games are synced (the old line's count, not in the frames).
import { computed, useId, type Component } from 'vue'
import { useI18n } from '@/i18n/typed'
import {
  CircleCheck,
  Clock,
  Cloud,
  CloudDownload,
  CloudUpload,
  LogIn,
  RefreshCw,
  TriangleAlert,
  X,
} from '@lucide/vue'
import type { CloudProgress, CloudStatus, ErrorCode, GameId } from '@/emu'
import { Banner, BannerLayout, BannerTone } from '@/design-system/components/banner'
import { Button, ButtonEmphasis, ButtonSize } from '@/design-system/components/button'
import { CardText } from '@/design-system/components/card'
import { Progress } from '@/design-system/components/progress'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { uiMode } from '@/composables/useUiMode'
import { errorText, sizeLabel, whenLabel } from '@/i18n/labels'
import {
  bannerError,
  cancelTarget,
  spaceBar,
  statusLine,
  transferKey,
  type StatusLine,
  type TransferLine,
} from './cloud'
import CloudAccount from './CloudAccount.vue'
import { METER_NOTE, SR } from './variants'

const props = defineProps<{
  status: CloudStatus
  /** The transfer running (`cloud://progress`), null when none is. */
  progress: CloudProgress | null
  /** A game's title by its id (the library's, else Drive's list), for the words. */
  titleOf: (id: GameId) => string
  /** «Sincronizza ora» pressed here is running: its button turns. */
  syncingNow: boolean
  /** The game whose versions are being read from Drive («Scegli la versione»), null when none. */
  choosing: GameId | null
  /** The browser is open for «Accedi di nuovo con Google». */
  signingIn: boolean
  /** «Esci» is running. */
  signingOut?: boolean
}>()
const emit = defineEmits<{
  syncNow: []
  choose: [GameId]
  cancel: [GameId | null]
  signIn: []
  signOut: []
}>()
const { t } = useI18n()
const { touchDensity } = useDeviceLayout()
/** Small on the desktop; the phone's and the TV's are the Medium size (frames p, t). */
const size = computed(() =>
  touchDensity.value || uiMode.tv ? ButtonSize.Medium : ButtonSize.Small,
)

const line = computed<StatusLine>(() => statusLine(props.status, props.progress))
const transfer = computed<TransferLine | null>(() =>
  line.value.kind === 'transfer' ? line.value : null,
)
const warning = computed(() => line.value.kind === 'error' || line.value.kind === 'conflicts')
const failed = computed<ErrorCode | null>(() =>
  line.value.kind === 'error' ? line.value.error : null,
)

const PHASE_ICON: Record<TransferLine['phase'], Component> = {
  pulling: CloudDownload,
  downloading: CloudDownload,
  pushing: CloudUpload,
  uploading: CloudUpload,
  syncing: RefreshCw,
}
const ICON: Record<Exclude<StatusLine['kind'], 'transfer'>, Component> = {
  busy: RefreshCw,
  error: TriangleAlert,
  conflicts: TriangleAlert,
  pending: Clock,
  synced: CircleCheck,
  never: Cloud,
}
const icon = computed(() =>
  line.value.kind === 'transfer' ? PHASE_ICON[line.value.phase] : ICON[line.value.kind],
)

/** The state's word before the title, for the screen reader. */
const state = computed(() => {
  const l = line.value
  if (l.kind === 'synced') return t('cloud.banner.state.synced')
  if (l.kind === 'error') return t('cloud.banner.state.check')
  if (l.kind === 'conflicts') return t('cloud.banner.state.choose', { n: l.n })
  return null
})

const title = computed(() => {
  const l = line.value
  if (l.kind === 'transfer') {
    const name = l.title ?? (l.game ? props.titleOf(l.game) : '')
    return t(transferKey(l), { title: name })
  }
  if (l.kind === 'error') {
    const own = bannerError(l.error)
    return own ? t(`cloud.banner.error.${own}.title`) : errorText(l.error)
  }
  if (l.kind === 'conflicts' || l.kind === 'pending')
    return t(`cloud.status.${l.kind}`, { n: l.n }, l.n)
  if (l.kind === 'synced') return t('cloud.banner.synced')
  return t(`cloud.status.${l.kind}`)
})

/** «Questo computer», «questo telefono», «questa TV» inside a sentence. */
const here = computed(() =>
  t(uiMode.tv ? 'cloud.here.tv' : touchDensity.value ? 'cloud.here.phone' : 'cloud.here.desk'),
)
/** What to do, under the title: the three failures the design writes out. */
const text = computed(() => {
  const own = failed.value ? bannerError(failed.value) : null
  return own ? t(`cloud.banner.error.${own}.text`, { here: here.value }) : null
})

/** A transfer's line: which game of how many, how far. */
function transferMeta(tr: TransferLine): string | null {
  const step =
    tr.step !== null && tr.steps !== null && tr.steps > 1
      ? t('cloud.transfer.step', { step: tr.step, steps: tr.steps })
      : null
  const share =
    tr.share === null ? null : t('cloud.transfer.percent', { percent: Math.round(tr.share) })
  const parts = [step, share].filter((p): p is string => p !== null)
  return parts.length ? parts.join(' · ') : null
}

/** Under the title: a transfer's line, else when the saves last went through. */
const meta = computed(() => {
  const l = line.value
  if (l.kind === 'transfer') return transferMeta(l)
  const at = props.status.lastSync
  if (at === null || l.kind === 'busy' || l.kind === 'never') return null
  const when = whenLabel(at)
  if (l.kind === 'conflicts') return t('cloud.banner.rest', { when })
  // How many games' saves are synced (the old status line's, not in the frames).
  const n = props.status.syncedGames
  return l.kind === 'synced' && n > 0
    ? t('cloud.banner.lastGames', { when, n }, n)
    : t('cloud.banner.last', { when })
})

/** The Drive space as last measured: the bar's words, or one line with no limit / no measure. */
const space = computed(() => {
  const b = spaceBar(props.status)
  if (!b) return { bar: null, note: t('cloud.space.unknown') }
  if (b.limit === null || b.free === null)
    return {
      bar: null,
      note: t('cloud.space.compactUnlimited', { emudome: sizeLabel(b.emudomeBytes) }),
    }
  return {
    bar: {
      used: Math.round((b.emudome + b.other) * 100),
      detail: t('cloud.space.free', { free: sizeLabel(b.free), total: sizeLabel(b.limit) }),
    },
    note: t('cloud.space.parts', {
      emudome: sizeLabel(b.emudomeBytes),
      other: sizeLabel(b.otherBytes),
    }),
  }
})
const noteId = useId()
const spaceLabel = computed(() =>
  touchDensity.value ? t('cloud.space.labelShort') : t('cloud.space.label'),
)

/** The first game with two versions: «Scegli la versione» asks it. */
const firstConflict = computed(() => props.status.conflicts[0] ?? null)
const expired = computed(() => failed.value?.code === 'cloudAccessExpired')
/** A transfer «Annulla» can stop: «Sincronizza ora» waits, unavailable. */
const cancellable = computed(() => transfer.value?.cancellable === true)
const chooseOf = computed(() =>
  firstConflict.value
    ? t('cloud.banner.chooseOf', { title: props.titleOf(firstConflict.value) })
    : '',
)
</script>

<template>
  <Banner
    :layout="BannerLayout.Status"
    :tone="warning ? BannerTone.Warning : BannerTone.Neutral"
    :icon="icon"
    title-as="h2"
  >
    <!-- A live region: a screen reader hears the sync start, fail or end as it happens. -->
    <template #title
      ><span role="status" data-cloud-status
        ><span v-if="state" :class="SR">{{ state }}</span
        >{{ title }}</span
      ></template
    >
    <template v-if="text">{{ text }}</template>
    <template v-if="meta" #meta>{{ meta }}</template>
    <template #meter>
      <Progress v-if="transfer" :label="title" :value="transfer.share" />
      <template v-else>
        <Progress
          v-if="space.bar"
          :label="spaceLabel"
          :value="space.bar.used"
          :detail="space.bar.detail"
          :aria-describedby="noteId"
        />
        <CardText :id="noteId" :class="space.bar && METER_NOTE">{{ space.note }}</CardText>
      </template>
    </template>
    <template #actions>
      <Button
        v-if="transfer?.cancellable"
        :size
        :block="touchDensity"
        :icon="X"
        data-nav-initial
        @click="emit('cancel', cancelTarget(transfer))"
        >{{ t('cloud.transfer.cancel') }}</Button
      >
      <Button
        v-if="expired && !cancellable"
        :emphasis="ButtonEmphasis.High"
        :size
        :block="touchDensity"
        :icon="LogIn"
        :busy="signingIn"
        data-nav-initial
        @click="emit('signIn')"
        >{{ t('cloud.banner.signInAgain') }}</Button
      >
      <!-- The frames: the game's name on the desktop and in TV, the short words on the phone. -->
      <Button
        v-if="firstConflict && !cancellable"
        :emphasis="expired ? ButtonEmphasis.Low : ButtonEmphasis.High"
        :size
        :block="touchDensity"
        :busy="choosing === firstConflict"
        :disabled="expired"
        :aria-label="touchDensity ? chooseOf : undefined"
        :data-nav-initial="expired ? undefined : ''"
        @click="emit('choose', firstConflict)"
        >{{ touchDensity ? t('cloud.banner.choose') : chooseOf }}</Button
      >
      <!-- Shown in every state: unavailable while access expired (the text says to sign in again)
           and while a transfer that can be stopped runs. -->
      <Button
        :emphasis="firstConflict || expired ? ButtonEmphasis.Low : ButtonEmphasis.Medium"
        :size
        :block="touchDensity"
        :icon="RefreshCw"
        :busy="syncingNow"
        :disabled="(status.syncing && !syncingNow) || expired || cancellable"
        :data-nav-initial="firstConflict || expired || cancellable ? undefined : ''"
        @click="emit('syncNow')"
        >{{ t('cloud.status.syncNow') }}</Button
      >
    </template>
    <template #foot>
      <CloudAccount
        :account="status.account"
        :signing-out="signingOut ?? false"
        @sign-out="emit('signOut')"
      />
    </template>
  </Banner>
</template>
