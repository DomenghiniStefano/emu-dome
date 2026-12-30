<script setup lang="ts">
// The app shell outside the game (package SCHERMATE.md «00 · Guscio e navigazione», DS.md §4
// «AppShell», «Navigation»): the Navigation, the top bar and the place shown, in the three
// densities. Ridisegno 2 · 05: the phone's bar at the bottom is Libreria · Notifiche ·
// Impostazioni with the red count on Notifiche, on its side a column on the camera's side, and no
// bell in its top bar; the desktop's side list is Libreria · Impostazioni with the search (Ctrl K),
// the Cloud's state and the bell above; TV's two tabs with L / R, no notifications, the Cloud's
// label beside the controller. What follows is the earlier description, still true otherwise.
// - Desktop: the side bar down the whole height; the top bar with the search everywhere in the
//   middle (Ctrl K) and the bell at the end; the haze of the cover in front behind the Library
//   (its root only, as the frames: not Settings, not a game's details).
// - Phone upright: the bar with the place's title, the lens and the bell; the tab bar at the
//   bottom. On its side: the Navigation a column on the left (`rail`). No haze.
// - TV: the tabs in the head with the controller's shoulder keys at their sides (L / R step
//   through the four sections, never round the ends), the controller's name and the bell at the
//   end (#386, decision 74); the keys' bar (ButtonBar) at the bottom; no search field in the head.
// Hidden while a game is open: App.vue keeps the route, so closing the game comes back to it.
//
// Where the shell is, is one typed `Route` (route.ts), held by App.vue: each move is one of its
// pure functions, and each place gets what it is opened for as props, read when it mounts; once
// it has mounted the shell drops that arrival (`arrived`). «Controller e tastiera» is a page of
// Settings (sections.ts `Place`): the Navigation lights Settings there, and the phone's bar
// carries the way back to it.
//
// Controller / keyboard: one nav scope over the whole shell. Moving onto a Navigation item does
// not switch section, confirming it does (a root: the history starts again). Back (B, Esc,
// Android's back) only navigates (package DS.md §3, route.ts `back`): the place left last, an
// inner page's parent, a root's Library; at the Library the phone leaves to the background and
// the desktop and TV return the focus to the current item. A section with steps of its own (the
// settings levels, the controls tabs, a game's details) registers them itself (`useNavSection`).
//
// Game details (L04–L10, #34) live in the Library section: shown instead of the grid while the
// route names a game. A Navigation item always opens its section at its root (#127).
//
// The search everywhere (X01, #32): the shell is the search's host while it shows
// (search/useSearch.ts; the palette is App.vue's). The top bar's field (the phone's lens), Ctrl K,
// or Y on the controller open it; a setting chosen there opens its page with the row lit, a game
// its details (Ctrl + Enter starts it), and of the actions only fullscreen runs.
import { computed, nextTick, ref, watch } from 'vue'
import { ArrowLeft, Search } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { uiMode } from '@/composables/useUiMode'
import { ignore, report } from '@/lib/errors'
import { dispatchNav, useEscapeBack, useNavScope } from '@/nav'
import { emu, type LibraryGame, type SettingKey } from '@/emu'
import { AppShell as Frame } from '@/design-system/components/app-shell'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { Input, InputTrigger, InputType } from '@/design-system/components/input'
import { settingsSearch } from '@/components/settings/settingsSearch'
import { Kbd, KbdRow } from '@/design-system/components/kbd'
import { Navigation, NavigationEdge } from '@/design-system/components/navigation'
import { gamepadName, saveWhenLabel } from '@/i18n/labels'
import { padGlyph } from '@/lib/padGlyphs'
import CloudPushBars from '@/components/cloud/CloudPushBars.vue'
import { cloudBarDetail, cloudStateOf, cloudToSay } from '@/components/cloud/cloud'
import { cloud } from '@/components/cloud/cloudState'
import { useNotifications } from '@/components/notifications/useNotifications'
import { CloudStatus } from '@/design-system/components/cloud-status'
import { cn } from '@/design-system/lib/cn'
import GameDetails from '@/components/details/GameDetails.vue'
import type { StartAt } from '@/components/game/useGameLaunch'
import GameUnavailableDialog from '@/components/library/GameUnavailableDialog.vue'
import LibraryView from '@/components/library/LibraryView.vue'
import { library } from '@/lib/library'
import NoticeBanners from '@/components/notifications/NoticeBanners.vue'
import { tvCheatAt, tvSlotAt } from '@/components/details/tvSlotAt'
import { tvLibraryAt } from '@/components/library/tv/tvLibraryAt'
import { tvSettingsKeys } from '@/components/settings/tvSettingsKeys'
import NotificationBell from '@/components/notifications/NotificationBell.vue'
import NotificationsPage from '@/components/notifications/NotificationsPage.vue'
import {
  forgetResults,
  reopenResults,
  searchState,
  useSearchHost,
} from '@/components/search/useSearch'
import SettingsView from '@/components/settings/SettingsView.vue'
import StorageWarning from '@/components/storage/StorageWarning.vue'
import UpdateReadyCard from '@/components/updates/UpdateReadyCard.vue'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { provideGameUnavailable } from '@/composables/useGameUnavailable'
import { ShellNav } from '@/lib/phoneLayout'
import TvButtonBar from './TvButtonBar.vue'
import { tvAskHints, tvHints } from './tvHints'
import {
  arrivalFor,
  arrived,
  back,
  jumpTo,
  openDetails,
  openSection,
  pickSection,
  remapFor,
  savesFor,
  settingsSub,
  leftSettingsSub,
  CLOUD_PAGE,
  SAVES_PAGE,
  settingRowFor,
  shownKey,
  moved,
  settingsFor,
  showingDetails,
  upTo,
  upToSettingsPage,
  type Route,
} from './route'
import {
  SECTION_ICONS,
  SECTIONS,
  leavesNotifications,
  navSections,
  sectionOf,
  type Section,
} from './sections'
import { PAGE_TRANSITION, pageMotion, pageMove, releaseLeaving, type PageMove } from './pageMotion'
import { barParts } from './shellBar'
import { focusTabAfterStep } from './shellLayout'
import { useCoverHaze } from './useCoverHaze'
import { useShellAreaReport } from './useShellArea'
import { providePageAction } from './usePageAction'
import { provideShellJump } from './useShellJump'

const emit = defineEmits<{
  /** `at`: a quick save to load once the game runs (Saves, V03), or the newest save («Riprendi»). */
  openGame: [game: LibraryGame, at?: StartAt]
}>()
const route = defineModel<Route>({ required: true })
const { t } = useI18n()

const section = computed(() => route.value.section)
const details = computed(() => (showingDetails(route.value) ? route.value.details : null))
const hazeStyle = useCoverHaze(
  section,
  () => library.games.find(g => g.id === details.value)?.colour,
)

const root = ref<HTMLElement | null>(null)
// The phone (#29): upright the tab bar at the bottom, on its side the column on the left.
const layout = useDeviceLayout()
const touch = computed(() => layout.touchDensity.value && !uiMode.tv)
const rail = computed(() => !uiMode.tv && layout.nav.value === ShellNav.Column)
// The phone's toasts and the Drive pushes sit in the sections' room (#142): the shell reports it.
const sectionsArea = ref<HTMLElement | null>(null)
useShellAreaReport(sectionsArea, () => touch.value)

// The Navigation per form (DS.md §4 «Navigation»): the phone's three with the red count on
// Notifiche (its number said in the item's name too), two on the desktop and in TV.
const { unread } = useNotifications()
const items = computed(() =>
  navSections(touch.value).map(id => ({
    id,
    label: t(`shell.${id}`),
    icon: SECTION_ICONS[id],
    badge: id === 'notifications' && unread.value > 0 ? unread.value : undefined,
  })),
)
// On its side the column goes on the camera's side (lib/phoneLayout.ts `cameraSide`, from
// `screen.orientation`: CSS alone cannot tell which side the notch is on); the shell's own inset
// on that side then goes to the column, which reaches the edge.
const railEnd = computed(() => rail.value && layout.camera.value === 'right')
const edge = computed(() =>
  !rail.value ? NavigationEdge.Bottom : railEnd.value ? NavigationEdge.Right : NavigationEdge.Left,
)
const insets = computed(() =>
  cn('relative isolate flex h-full flex-col', !railEnd.value && 'touch:pr-safe-right-touch'),
)
// The Cloud's state (absent without a connected Cloud); a press opens the Cloud page.
const cloudState = computed(() => cloudStateOf(cloud.status, cloud.progress))
// «sincronizzato oggi alle 11:06» in the button's name, when it is up to date and the backend
// says since when.
const cloudDetail = computed(() => {
  const at = cloudBarDetail(cloudState.value, cloud.status)
  return at === null ? undefined : t('cloud.syncedAt', { when: saveWhenLabel(at) })
})
// A screen reader hears a sync start and how it ended (the old top-bar sign's `role="status"`), in
// the Cloud button's own words; only on a change, never at mount.
const cloudSaid = ref('')
watch(cloudState, (now, before) => {
  const say = cloudToSay(before ?? null, now)
  if (say) cloudSaid.value = t('ds.cloud.name', { state: t(`ds.cloud.state.${say}`) })
})
const endShown = computed(() => {
  if (!touch.value && !uiMode.tv) return true
  if (!cloudState.value) return false
  return uiMode.tv || (section.value === 'library' && details.value === null)
})
/** Settings › Cloud (the bar's Cloud state, a game's Drive rows). */
function openCloud() {
  go(settingsSub(route.value, CLOUD_PAGE))
}
// Notifiche is a root on the phone only (the desktop's bell opens its Popover, TV has none): a
// window that leaves the phone's density there shows the Library, once the device is known (the
// shell mounts again after a game before it is).
watch(
  [touch, () => layout.device.value !== null],
  ([phone, known]) => {
    if (leavesNotifications(section.value, phone, known))
      route.value = pickSection(route.value, 'library')
  },
  { immediate: true },
)
/** TV: the connected controller's name at the head's end, and its shoulder keys' names. */
const device = computed(() => (uiMode.tv && uiMode.pad ? gamepadName(uiMode.pad) : undefined))
function shoulder(pos: 'l1' | 'r1') {
  const glyph = padGlyph(uiMode.pad?.family ?? null, pos)
  return 'key' in glyph ? t(glyph.key) : ''
}
const keys = computed(() => ({ prev: shoulder('l1'), next: shoulder('r1') }))

const navigation = ref<InstanceType<typeof Navigation> | null>(null)
const onNavigation = () =>
  root.value?.querySelector('[data-slot="ed-nav"]')?.contains(document.activeElement) ?? false
function focusCurrent() {
  root.value?.querySelector<HTMLElement>('[data-slot="ed-nav"] [aria-current="page"]')?.focus()
}
// TV mode (#30): L / R step through the sections from anywhere (a section's own L / R, the
// settings levels or the controls tabs, come first); the focus follows as `focusTabAfterStep` says.
function stepSection(dir: -1 | 1) {
  if (!uiMode.tv) return false
  const before = section.value
  const fromTabs = onNavigation()
  navigation.value?.step(dir)
  void nextTick(() => {
    const changed = section.value !== before
    const focusInPage = !!sectionsArea.value?.contains(document.activeElement)
    if (focusTabAfterStep({ changed, fromTabs, focusInPage })) focusCurrent()
  })
}
const { openSearch } = useSearchHost({
  root,
  // Outside a game only the keyboard's fullscreen runs (the others carry a reason).
  action: id => {
    if (id === 'fullscreen') report(emu.toggleFullscreen())
  },
  setting: key => openSetting(key),
  game: (g, start) => (start ? emit('openGame', g) : go(openDetails(route.value, g.id))),
  // A game's details have no search in any form (DS.md §4): no Y, no Ctrl + K there.
  enabled: () => details.value === null,
})
/**
 * Back (package DS.md §3 «Indietro è navigazione»: Android's back button or gesture, Esc, B, an
 * inner page's way back): it only navigates, route.ts `back`. At the Library there is nothing
 * before: the phone leaves to the background, as at any app's first screen; the desktop and TV
 * put the focus on the Navigation, as before.
 */
function goBack() {
  // A setting opened from the search: Back is the results again (a13-001).
  if (reopenResults()) return
  const to = back(route.value)
  if (to) {
    remountFor(to)
    route.value = to
  } else if (touch.value)
    ignore(emu.leaveToBackground(), 'back at the shell root: the app stays in front')
  else focusCurrent()
}
/** A game's details' «Libreria» pill: what it says, the Library's grid on the game's cover,
 * wherever the details were opened from (B and Esc keep Back's way). */
function toLibrary() {
  forgetResults()
  route.value = pickSection(route.value, 'library')
}
/**
 * A section opened for another's button is done (Settings' C06 for C01's «Controlli touch»,
 * #144): back to the place left last, never out of the app.
 */
function backToOpener() {
  forgetResults()
  const to = back(route.value)
  if (!to) return
  remountFor(to)
  route.value = to
}
useNavScope(root, { autofocus: true, back: goBack, tab: stepSection, search: openSearch })
// Esc is B (DS.md §3): the same step, so the deepest part that takes it (a page's own level, a
// section's tab) goes first, as for the controller.
useEscapeBack(root, () => dispatchNav('back', { ring: false }))

// A setting chosen in the search: the Settings section mounts again for it, even when shown.
const settingsVisit = ref(0)
function openSetting(key: SettingKey) {
  settingsVisit.value++
  go(settingRowFor(route.value, key))
}

// The place on screen has read its arrival in its setup: drop it, after the render.
watch(
  route,
  r => {
    const next = arrived(r)
    if (next !== r) route.value = next
  },
  { flush: 'post' },
)

/**
 * The section the Navigation lights: none while the search is open over the sections (owner,
 * 2026-12-04: the search is where the user is then). Ridisegno 27: the phone's notifications are
 * the bell's sheet (frame r13-x03-p), no longer a page in the sections' room.
 */
const lit = computed<Section | null>(() => (searchState.open ? null : sectionOf(section.value)))
/** Settings (and «Controller e tastiera», a page of it) shows, not a game's details. */
const inSettings = computed(() => details.value === null && sectionOf(section.value) === 'settings')
/** The phone's bar: the section's title; none on a game's details (the way back alone).
 * «Controller e tastiera» and Settings' pages tell the shell their own (innerPage). */
const title = computed(() => {
  if (details.value !== null) return undefined
  return t(`shell.${sectionOf(section.value)}`)
})

/** A move: the place left goes onto the trail (route.ts `moved`). Any move drops the search's
 * results a setting was opened from (the search remembers them after its own move). */
function go(to: Route) {
  forgetResults()
  remountFor(to)
  route.value = moved(route.value, to)
}
/** Settings reads its arrival when it mounts: one arriving while it shows (on «Controller e
 * tastiera» too) mounts it again. */
function remountFor(to: Route) {
  if (to.section === 'settings' && to.arrival && sectionOf(route.value.section) === 'settings')
    settingsVisit.value++
}
/** The bar's «‹ Impostazioni»: a back to the section, not a move (route.ts `upTo`). */
function up(section: Section) {
  forgetResults()
  route.value = upTo(route.value, section)
}
/** «Controller e tastiera» left: on the page picked in the SideNav (Settings mounts again, as its
 * place changes), else back to Settings' root (the phone's list). */
function leaveControls(page: string | null) {
  if (page) route.value = upToSettingsPage(route.value, page)
  else up('settings')
}

/** Mounts of the place shown by picking it again: it starts again at its root. */
const visits = ref(0)
/** A Navigation item: the section at its root (route.ts `pickSection`). */
function pick(id: string) {
  const s = SECTIONS.find(x => x === id)
  if (!s) return
  forgetResults()
  if (s === sectionOf(section.value) && details.value === null) visits.value++
  // A root: the history starts again there, nothing goes onto the trail.
  route.value = pickSection(route.value, s)
}

/** How the page changes (pageMotion.ts): decided from the route before and after, before the page
 * mounts again (a `pre` watch); the place picked again changes as a root. */
const move = ref<PageMove>('root')
watch(route, (to, from) => (move.value = pageMove(from, to)))
const pageClasses = computed(() => PAGE_TRANSITION[pageMotion(touch.value, move.value)])

// A library game that cannot start: why, and the way back (the library and the details ask it).
const unavailable = provideGameUnavailable()

// The phone's page action in the bar, before the lens (Saves' «Importa un salvataggio…»).
const pageAction = providePageAction()
/** The top bar's parts (shellBar.ts); `inner`: the Frame's AppBar row is on. */
const bar = (inner: boolean) =>
  barParts({
    touch: touch.value,
    details: details.value !== null,
    inner,
    library: section.value === 'library',
    action: !pageAction.value ? null : 'menu' in pageAction.value ? 'menu' : 'button',
  })

// A button of a section that leads to another (#112): the place mounts for its arrival.
provideShellJump(j => {
  const to = jumpTo(route.value, j, layout.device.value)
  if (to.section === section.value) visits.value++
  go(to)
})

/** TV's keys' bar: the place's, or the TV question's over its veil. */
const hints = computed(() =>
  uiMode.ask
    ? tvAskHints(uiMode.ask)
    : tvHints(
        section.value,
        details.value !== null,
        tvLibraryAt.value,
        tvSettingsKeys.value,
        tvSlotAt.value,
        tvCheatAt.value,
      ),
)
</script>

<template>
  <!-- The system's inset on the side of the notch (`insets`; 0 elsewhere); the top one is the
       bar's own, so its ground runs under the status bar; the Navigation keeps its own on the
       camera's side and at the bottom. -->
  <div ref="root" :class="insets">
    <!-- Always there, empty at first, so its first message is announced. -->
    <span role="status" class="sr-only">{{ cloudSaid }}</span>
    <Frame
      class="min-h-0 flex-1"
      :style="hazeStyle"
      :title="title"
      :device="device"
      :rail="rail"
      :rail-end="railEnd"
      :game="details !== null"
      :haze="section === 'library' && details === null"
      @back="goBack"
    >
      <!-- The phone's Navigation only at the sections' roots: none on a game's details. -->
      <template v-if="!(touch && details)" #nav>
        <Navigation
          ref="navigation"
          :items="items"
          :current="lit"
          :label="t('shell.sections')"
          :edge="edge"
          :keys="keys"
          @pick="pick"
        />
      </template>
      <template v-if="!uiMode.tv" #bar="{ inner }">
        <!-- What the bar holds: shellBar.ts (the pill alone on a game's details, the page's action
             on the phone's inner pages too, the lens on the Library's root only). -->
        <Button
          v-if="bar(inner).pill"
          back
          :emphasis="ButtonEmphasis.Medium"
          :icon="ArrowLeft"
          @click="toLibrary"
          >{{ t('shell.library') }}</Button
        >
        <!-- Ridisegno 15: a page action that opens a Menu (the Library's «Aggiungi giochi»). -->
        <component
          :is="pageAction.menu"
          v-else-if="bar(inner).menu && pageAction && 'menu' in pageAction"
          bar
        />
        <Button
          v-if="bar(inner).action && pageAction && !('menu' in pageAction)"
          :emphasis="ButtonEmphasis.Low"
          :icon="pageAction.icon"
          :label="pageAction.label"
          @click="pageAction.run"
        />
        <Button
          v-if="bar(inner).lens"
          :emphasis="ButtonEmphasis.Low"
          :icon="Search"
          :label="t('shell.search')"
          aria-haspopup="dialog"
          :aria-expanded="searchState.open"
          @click="openSearch"
        />
        <!-- In Settings the computer's one field searches the settings in the page (a11-033). -->
        <Input
          v-else-if="bar(inner).field && inSettings"
          v-model="settingsSearch.query"
          :type="InputType.Search"
          :placeholder="t('settingsUi.searchPlaceholder')"
          :aria-label="t('settingsUi.searchPlaceholder')"
        />
        <InputTrigger
          v-else-if="bar(inner).field"
          :placeholder="t('search.field')"
          aria-haspopup="dialog"
          aria-keyshortcuts="Control+K"
          @click="openSearch"
        >
          <KbdRow>
            <Kbd>{{ t('search.key.ctrl') }}</Kbd>
            <Kbd>{{ t('search.key.k') }}</Kbd>
          </KbdRow>
        </InputTrigger>
      </template>
      <!-- The Cloud's state (absent without a connected Cloud): the desktop's top bar on every
           page, then the bell; the phone's Library bar last on the right, no bell (Notifiche is
           a section); TV a label beside the controller's name, no bell (DS.md §4 «AppShell»). -->
      <template v-if="endShown" #end>
        <CloudStatus
          v-if="cloudState"
          :state="cloudState"
          :detail="cloudDetail"
          @click="openCloud"
        />
        <NotificationBell v-if="!touch && !uiMode.tv" />
      </template>

      <!-- E13 (#29): the phone almost full, at the top of the page. -->
      <StorageWarning v-if="touch" />
      <div ref="sectionsArea" class="flex min-h-0 flex-1 flex-col">
        <!-- Saves and Cloud are inner pages of Settings until its tree shows them: their own head
             holds the way back (the phone's is the bar's, TV's is B). -->
        <!-- Keyed by what it shows, so each change mounts it again; `visits`: the place shown,
             picked again, mounts again at its root. Each page keeps its own margins and scrolls
             by itself; it changes as pageMotion.ts says (the leaving one over its place, clipped
             here: `overflow-clip`, not a scroll container, so a focus moved into the coming page
             cannot scroll the box sideways). The page takes the whole room (`*:flex-1`), so its
             empty state sits in the middle (r02 L02). -->
        <div class="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-clip">
          <Transition v-bind="pageClasses" @before-leave="releaseLeaving">
            <main
              :key="shownKey(route, visits)"
              class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden *:flex-1"
            >
              <GameDetails
                v-if="details"
                :id="details"
                :key="details"
                @back="goBack"
                @play="(g, slot) => emit('openGame', g, slot)"
                @import="g => go(savesFor(route, g.id, true))"
                @settings="(g, key) => go(settingsFor(route, g, key ?? null))"
                @remap="g => go(remapFor(route, g))"
                @version="g => go(openDetails(route, g.id))"
                @cloud="openCloud"
              />
              <LibraryView
                v-else-if="section === 'library'"
                :return-to="arrivalFor(route, 'library')?.cover ?? null"
                :show-hidden="arrivalFor(route, 'library')?.hidden ?? false"
                @open="(g, slot) => emit('openGame', g, slot)"
                @details="g => go(openDetails(route, g.id))"
              />
              <!-- «Controller e tastiera» is a page of Settings (Ridisegno 24): the same host. -->
              <SettingsView
                v-else-if="section === 'settings' || section === 'controls'"
                :key="settingsVisit"
                :game="arrivalFor(route, 'settings')?.game ?? null"
                :row="arrivalFor(route, 'settings')?.row ?? null"
                :edit-row="arrivalFor(route, 'settings')?.edit ?? false"
                :in-controls="section === 'controls'"
                :controls-arrival="arrivalFor(route, 'controls')"
                :start-page="arrivalFor(route, 'settings')?.page ?? null"
                :sub="arrivalFor(route, 'settings')?.sub ?? null"
                :save-game="arrivalFor(route, 'settings')?.saveGame ?? null"
                :sub-returned="arrivalFor(route, 'settings')?.returned ?? false"
                @open-controls="go(openSection(route, 'controls'))"
                @leave-controls="leaveControls"
                @open-details="
                  g => go(leftSettingsSub(openDetails(route, g.id), SAVES_PAGE, 'allSaves'))
                "
                @open-library="go(openSection(route, 'library'))"
                @leave="backToOpener"
              />
              <NotificationsPage v-else-if="section === 'notifications'" />
            </main>
          </Transition>
        </div>
      </div>

      <template v-if="uiMode.tv" #hints>
        <TvButtonBar :hints="hints" :on-scrim="!!uiMode.ask" />
      </template>
    </Frame>
    <!-- X06: a new version ready to install (inside the nav scope: reachable by the steps). -->
    <UpdateReadyCard />
    <!-- #195: a closed game's saves going up to Drive, at the bottom, inside the nav scope. -->
    <CloudPushBars />
    <!-- #386: a notification arriving, with its action (the shell's jumps reach it here). TV has
         no notifications (no bell, no centre): no banner over its head either. -->
    <NoticeBanners v-if="!uiMode.tv" />
    <GameUnavailableDialog
      v-if="unavailable.game.value"
      :game="unavailable.game.value"
      @close="unavailable.close"
    />
  </div>
</template>
