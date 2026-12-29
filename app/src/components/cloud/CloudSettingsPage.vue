<script lang="ts">
/** The pages under Impostazioni › Cloud. */
export type CloudPage = 'games' | 'sync' | 'devices' | 'activity'
</script>

<script setup lang="ts">
// Impostazioni › Cloud (a10-000 … a10-007, a10-018): one page, no tabs. Before the sign-in: the
// «Collega Google Drive» card (CloudSignedOut). Signed in: the status card (CloudStatusBanner, the
// account and «Esci» at its foot) and four rows, each with what its page holds now (in TV two
// lists side by side), that open «Giochi su Google Drive», «Cosa sincronizzare», «Dispositivi» and
// «Attività» (`open`). «Come funziona» closes the page in both states. While it is not known whether
// this device is signed in (no status yet, or a «signed out» the credential store has not
// confirmed), the loading bar, never the invite to sign in (#403). The status is read again when
// the page opens; the games list is the shared one (cloudState.ts).
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { errorText } from '@/i18n/labels'
import { uiMode } from '@/composables/useUiMode'
import { library } from '@/lib/library'
import { LabelledBlock } from '@/design-system/components/labelled-block'
import { List, ListItem, ListItemTrail } from '@/design-system/components/list'
import { Progress } from '@/design-system/components/progress'
import CloudHow from './CloudHow.vue'
import CloudSignedOut from './CloudSignedOut.vue'
import CloudStatusBanner from './CloudStatusBanner.vue'
import { gamePlace, otherDevices, withLibrary } from './cloudGames'
import {
  cardError,
  cloud,
  coverStatusError,
  doubtSignedOut,
  failCloud,
  gameTitle,
  loadStatus,
  signInState,
} from './cloudState'
import { useCloudAccount } from './useCloudAccount'
import { useCloudGames } from './useCloudGames'
import { useCloudSettingRows } from './useCloudSettingRows'
import { useCloudSync } from './useCloudSync'
import { PANEL_BLOCKS, PAGE_ROWS, PAGE_SIDE, PAGE_SIDE_REST, PAGE_SIDE_STATUS } from './variants'

const props = withDefaults(
  defineProps<{
    /** On screen: false while one of its pages covers it (it stays mounted). */
    shown?: boolean
  }>(),
  { shown: true },
)
const emit = defineEmits<{ open: [CloudPage] }>()

const { t } = useI18n()
const account = useCloudAccount()
const sync = useCloudSync()
// Reads the games list once signed in, for the rows' counts.
useCloudGames()
const settings = useCloudSettingRows(useErrorSink())

const status = computed(() => cloud.status)
const signIn = computed(() => signInState(cloud.status, cloud.statusChecked))

// ---- What each row says ----

const games = computed(() => withLibrary(cloud.games, library.games))
const gamesSub = computed(() => {
  if (!cloud.gamesLoaded) return ''
  const n = games.value.length
  const two = games.value.filter(g => gamePlace(g) === 'conflict').length
  const synced = games.value.filter(g => gamePlace(g) === 'both').length
  return [
    t('cloud.devices.games', { n }, n),
    two ? t('cloud.page.two', { n: two }, two) : t('cloud.page.synced', { n: synced }, synced),
  ].join(' · ')
})

const WHAT = {
  both: 'cloud.page.whatSub.both',
  saves: 'cloud.page.whatSub.saves',
  settings: 'cloud.page.whatSub.settings',
  none: 'cloud.page.whatSub.none',
} as const
const whatSub = computed(() => {
  const r = settings.rows.value
  if (!r['cloud.ssaves']) return ''
  const saves = r['cloud.ssaves'].value === true || r['cloud.squick']?.value !== 'none'
  const prefs = r['cloud.ssettings']?.value === true
  return t(WHAT[saves ? (prefs ? 'both' : 'saves') : prefs ? 'settings' : 'none'])
})

/** This device and every other one with games in its list. */
const devicesSub = computed(() => {
  if (!cloud.gamesLoaded) return ''
  const n = 1 + otherDevices(cloud.games).length
  return t('cloud.page.devicesSub', { n }, n)
})

const rows = computed<{ page: CloudPage; title: string; sub: string }[]>(() => [
  { page: 'games', title: t('cloud.page.games'), sub: gamesSub.value },
  { page: 'sync', title: t('cloud.page.what'), sub: whatSub.value },
  { page: 'devices', title: t('cloud.page.devices'), sub: devicesSub.value },
  { page: 'activity', title: t('cloud.page.activity'), sub: t('cloud.page.activitySub') },
])
const groups = computed(() =>
  uiMode.tv ? [rows.value.slice(0, 2), rows.value.slice(2)] : [rows.value],
)

// While the page is seen, its card says offline / expired / full, not a toast. From before the
// status is read; not under one of its pages, where a failure is a toast again. A toast raised
// before the card came on screen (at startup) goes: the card says the same over it.
const toasts = useToasts()
let uncover: (() => void) | undefined
watch(
  () => props.shown,
  shown => {
    uncover?.()
    uncover = shown ? coverStatusError() : undefined
    const said = shown ? cardError() : null
    if (said) toasts.withdraw(errorText(said))
  },
  { immediate: true },
)
onBeforeUnmount(() => uncover?.())

onMounted(async () => {
  void settings.load()
  // A status held from before (a signed-out flag the backend had not checked yet) is not shown
  // as the invite: loading until the credential store answered.
  doubtSignedOut()
  try {
    await loadStatus()
  } catch (e) {
    failCloud(e)
  }
})
</script>

<template>
  <div :class="[PANEL_BLOCKS, status?.signedIn && signIn !== 'unknown' && PAGE_SIDE]">
    <!-- Not known yet whether this device is signed in (#403): loading, never the invite. -->
    <Progress v-if="status === null || signIn === 'unknown'" :label="t('cloud.pull.checking')" />
    <template v-else>
      <CloudSignedOut
        v-if="!status.signedIn"
        :status="status"
        :signing-in="account.signingIn.value"
        @sign-in="account.signIn"
      />
      <template v-else>
        <CloudStatusBanner
          :class="PAGE_SIDE_STATUS"
          :status="status"
          :progress="cloud.progress"
          :title-of="gameTitle"
          :syncing-now="sync.syncing.value"
          :choosing="sync.choosingId.value"
          :signing-in="account.signingIn.value"
          :signing-out="account.signingOut.value"
          @sync-now="sync.syncNow"
          @choose="sync.choose"
          @cancel="sync.cancel"
          @sign-in="account.signIn"
          @sign-out="account.signOut"
        />
        <div :class="[PAGE_ROWS, PAGE_SIDE_REST]">
          <List v-for="(group, i) in groups" :key="i">
            <ListItem
              v-for="r in group"
              :key="r.page"
              :title="r.title"
              :sub="r.sub"
              :trail="ListItemTrail.Page"
              @click="emit('open', r.page)"
            />
          </List>
        </div>
      </template>
      <LabelledBlock :title="t('cloud.page.how')" :class="status.signedIn && PAGE_SIDE_REST">
        <CloudHow />
      </LabelledBlock>
    </template>
  </div>
</template>
