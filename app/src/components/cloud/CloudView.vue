<script setup lang="ts">
// The Cloud section (Trello #31, #190; frames r10-y01 to y07). Before the sign-in: what the sync
// does and «Accedi con Google» (CloudSignedOut). Signed in (Kit «SectionPage» wide):
// - «Account Google collegato» with «Esci» (CloudAccount): in the head on the desktop, a row on top
//   of the phone's page, beside the tabs in TV;
// - the saves' status (CloudStatusBanner): fine, a failure, the games to choose, something moving,
//   with the Drive space and «Sincronizza ora», which takes the first focus;
// - five tabs: «Giochi» (CloudGames), «Cosa sincronizzare» (CloudWhat: the sync's settings and
//   EmuDome's folder on Drive), «Dispositivi» (CloudDevices), «Attività» (CloudActivity), «Come
//   funziona» (CloudHow). L1 / R1 change the tab (no wrap); on the phone the row scrolls sideways.
// The phone on its side puts the account and the status in a 300 column on the left, the tabs
// beside it. The status is the app's (cloudState.ts, kept up to date by `cloud://status`); it is
// read again when the section opens. While it is not known whether this device is signed in (no
// status yet, or a «signed out» the credential store has not confirmed), the section shows the
// loading bar, never the invite to sign in (#403).
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from '@/i18n/typed'
import { focusInitial, useNavSection } from '@/nav'
import { FOCUSABLE } from '@/design-system/components/overlay'
import { Progress } from '@/design-system/components/progress'
import { SectionPage, SectionPageWidth } from '@/design-system/components/section-page'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsOverflow,
  TabsTrigger,
} from '@/design-system/components/tabs'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { useFocusWhenLoaded } from '@/composables/useFocusWhenLoaded'
import { uiMode } from '@/composables/useUiMode'
import CloudAccount from './CloudAccount.vue'
import CloudActivity from './CloudActivity.vue'
import CloudDevices from './CloudDevices.vue'
import CloudFolderDialog from './CloudFolderDialog.vue'
import CloudGames from './CloudGames.vue'
import CloudHow from './CloudHow.vue'
import CloudSignedOut from './CloudSignedOut.vue'
import CloudStatusBanner from './CloudStatusBanner.vue'
import CloudWhat from './CloudWhat.vue'
import { cloud, doubtSignedOut, failCloud, gameTitle, loadStatus, signInState } from './cloudState'
import { focusOnTabs, lastRowOf, panelUnderTab } from './cloud'
import { useCloudAccount } from './useCloudAccount'
import { useCloudSync } from './useCloudSync'
import {
  PAGE_SIDE,
  PAGE_SIDE_LEFT,
  PAGE_SIDE_RIGHT,
  PAGE_TOP,
  ROOT,
  TABS,
  TABS_LIST_TV,
  TABS_ROW,
} from './variants'

const { t } = useI18n()
const status = computed(() => cloud.status)
/** Whether the sign-in is known: until it is, the section shows the loading (cloudState.ts). */
const signIn = computed(() => signInState(cloud.status, cloud.statusChecked))
const account = useCloudAccount()
const sync = useCloudSync()

const { touchDensity, portrait } = useDeviceLayout()
/** Where the account line goes: the desktop's head, the phone's row (upright or on its side), the
 * TV's tab row. */
const place = computed(() =>
  uiMode.tv ? 'tv' : touchDensity.value ? (portrait.value ? 'phone' : 'side') : 'desk',
)

/** In TV the tab row shares its line with the account; its track starts at the page's line
 * (Ridisegno 2 · 03: the tabs are a track now, never moved out by a tab's padding). */
const tabsClass = computed(() => (place.value === 'tv' ? TABS_LIST_TV : undefined))

const TABS_IDS = ['games', 'what', 'devices', 'activity', 'how'] as const
type CloudTab = (typeof TABS_IDS)[number]
const tab = ref<CloudTab>('games')
function pick(v: string | number) {
  const next = TABS_IDS.find(x => x === v)
  if (next) tab.value = next
}

/** «Cambia» of the Drive folder: the folder question again. */
const changingFolder = ref(false)

const root = ref<HTMLElement | null>(null)
// Once the sign-in is known, the section's first control takes the focus: «Accedi con Google», or
// the status card's marked action («Sincronizza ora»).
useFocusWhenLoaded(
  root,
  computed(() => status.value !== null && signIn.value !== 'unknown'),
)
/** The account line and the status card. */
const top = ref<HTMLElement | null>(null)
useNavSection(root, {
  // L1 / R1: the tab before or after, none past the ends. A focus on the tabs or in the panel that
  // goes (read before the change: after it the panel is gone and the focus is on <body>) moves to
  // the shown tab; a focus above them (the status card) stays.
  tab: dir => {
    const next = TABS_IDS[TABS_IDS.indexOf(tab.value) + dir]
    if (!next) return
    const follow = focusOnTabs(root.value, document.activeElement)
    tab.value = next
    if (follow)
      void nextTick(() =>
        root.value
          ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
          ?.focus({ preventScroll: true }),
      )
  },
  // ↓ from a tab enters its panel at the panel's first control. Spatially it would go to the
  // control nearest in line: in «Cosa sincronizzare» on the desktop and in TV that is the Drive
  // folder's «Cambia» at the bottom, the settings' switches at the right edge skipped (seen in
  // the controller walk). A panel with no control: the step goes on as usual.
  // ↓ from the account and status block's last row goes to the shown tab: spatially it went to the
  // tab row's container (desktop), the last tab (TV) or, on the phone on its side, past the tabs to
  // the bottom of the right column (seen in the controller walk).
  own: action => {
    if (action !== 'down') return false
    const at = document.activeElement
    const panel = panelUnderTab(root.value, at)
    if (panel?.querySelector(FOCUSABLE)) {
      focusInitial(panel)
      return true
    }
    const shownTab = root.value?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
    if (!shownTab || !(at instanceof HTMLElement) || !lastRowOf(top.value, at)) return false
    shownTab.focus({ preventScroll: true })
    shownTab.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    return true
  },
})

onMounted(async () => {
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
  <div ref="root" :class="ROOT">
    <SectionPage
      :title="t('shell.cloud')"
      :width="SectionPageWidth.Wide"
      tab-title
      :class="place === 'side' && status?.signedIn && signIn !== 'unknown' && PAGE_SIDE"
    >
      <template v-if="place === 'desk' && status?.signedIn && signIn !== 'unknown'" #actions>
        <CloudAccount
          :account="status?.account ?? null"
          :signing-out="account.signingOut.value"
          @sign-out="account.signOut"
        />
      </template>
      <!-- Not known yet whether this device is signed in (#403): loading, never the invite. -->
      <Progress v-if="status === null || signIn === 'unknown'" :label="t('cloud.pull.checking')" />
      <CloudSignedOut
        v-else-if="!status.signedIn"
        :status="status"
        :signing-in="account.signingIn.value"
        @sign-in="account.signIn"
      />
      <template v-else>
        <div ref="top" :class="[PAGE_TOP, place === 'side' && PAGE_SIDE_LEFT]">
          <CloudAccount
            v-if="place === 'phone' || place === 'side'"
            row
            :account="status?.account ?? null"
            :signing-out="account.signingOut.value"
            @sign-out="account.signOut"
          />
          <CloudStatusBanner
            :status="status"
            :progress="cloud.progress"
            :title-of="gameTitle"
            :syncing-now="sync.syncing.value"
            :choosing="sync.choosingId.value"
            :signing-in="account.signingIn.value"
            @sync-now="sync.syncNow"
            @choose="sync.choose"
            @cancel="sync.cancel"
            @sign-in="account.signIn"
          />
        </div>
        <Tabs
          :model-value="tab"
          :class="[TABS, place === 'side' && PAGE_SIDE_RIGHT]"
          @update:model-value="pick"
        >
          <!-- In TV «Esci» sits at the end of the tabs' line: ▶ from the last tab reaches it before the
               console chips below, which are nearer on the score (`data-nav-row`, nav.ts). -->
          <div :class="place === 'tv' && TABS_ROW" :data-nav-row="place === 'tv' ? '' : undefined">
            <TabsList
              :aria-label="t('shell.cloud')"
              :overflow="touchDensity || place === 'tv' ? TabsOverflow.Scroll : TabsOverflow.Fit"
              :class="tabsClass"
            >
              <TabsTrigger v-for="id in TABS_IDS" :key="id" :value="id">{{
                t(`cloud.tabs.${id}`)
              }}</TabsTrigger>
            </TabsList>
            <CloudAccount
              v-if="place === 'tv'"
              :account="status?.account ?? null"
              :signing-out="account.signingOut.value"
              @sign-out="account.signOut"
            />
          </div>
          <!-- A panel with controls is no stop of its own (Reka gives every panel tabindex 0): the
               controller steps from the tabs straight into its rows. The others stay a stop. -->
          <TabsContent value="games" tabindex="-1">
            <CloudGames :choosing="sync.choosingId.value" @choose="sync.choose" />
          </TabsContent>
          <TabsContent value="what" tabindex="-1">
            <CloudWhat :status="status" @change-folder="changingFolder = true" />
          </TabsContent>
          <TabsContent value="devices"><CloudDevices /></TabsContent>
          <TabsContent value="activity"><CloudActivity /></TabsContent>
          <TabsContent value="how"><CloudHow /></TabsContent>
        </Tabs>
        <CloudFolderDialog v-if="changingFolder" changing @close="changingFolder = false" />
      </template>
    </SectionPage>
  </div>
</template>
