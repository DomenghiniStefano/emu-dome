<script setup lang="ts">
// The app shell outside the game (Kit «AppShell», «Navigation», r14 «Barra in alto e
// navigazione»): the Navigation, the top bar and the place shown, in the three densities.
// - Desktop: the side bar down the whole height; the top bar with the search everywhere in the
//   middle (Ctrl K) and the bell at the end; the haze of the cover in front behind the page.
// - Phone upright: the bar with the place's title, the lens and the bell; the tab bar at the
//   bottom. On its side: the Navigation a column on the left (`rail`). No haze.
// - TV: the tabs in the head with the controller's shoulder keys at their sides (L / R step
//   through the four sections, never round the ends) and the controller's name at the end; the
//   keys' bar (ButtonBar) at the bottom; no search field and no bell in the head.
// Hidden while a game is open: App.vue keeps the route, so closing the game comes back to it.
//
// Where the shell is, is one typed `Route` (route.ts), held by App.vue: each move is one of its
// pure functions, and each place gets what it is opened for as props, read when it mounts; once
// it has mounted the shell drops that arrival (`arrived`). «Controller e tastiera» is a page of
// Settings (sections.ts `Place`): the Navigation lights Settings there, and the phone's bar
// carries the way back to it.
//
// Controller / keyboard: one nav scope over the whole shell. Moving onto a Navigation item does
// not switch section, confirming it does; back from the content returns the focus to the current
// item (on the phone, Android's back and B go to the place left last, then the Library, then leave
// to the background: route.ts `backFrom`). A section with steps of its own (the settings levels,
// the controls tabs, a game's details) registers them itself (nav.ts `useNavSection`).
//
// Game details (L04–L10, #34) live in the Library section: shown instead of the grid while the
// route names a game. A Navigation item always opens its section at its root (#127).
//
// The search everywhere (X01, #32): the shell is the search's host while it shows
// (search/useSearch.ts; the palette is App.vue's). The top bar's field (the phone's lens), Ctrl K,
// or Y on the controller open it; a setting chosen there opens its page with the row lit, a game
// its details (Ctrl + Enter starts it), and of the actions only fullscreen runs.
//
// The old screens keep the frame they were drawn for (old-screens/OldScreen.vue) until
// their own cards redo them.
import { computed, nextTick, ref, watch } from 'vue'
import { Search } from '@lucide/vue'
import { useI18n } from '@/i18n/typed'
import { uiMode } from '@/composables/useUiMode'
import { ignore, report } from '@/lib/errors'
import { useNavScope } from '@/nav'
import { emu, type LibraryGame, type SettingKey } from '@/emu'
import { AppShell as Frame } from '@/design-system/components/app-shell'
import { Button, ButtonEmphasis } from '@/design-system/components/button'
import { InputTrigger } from '@/design-system/components/input'
import { Kbd, KbdRow } from '@/design-system/components/kbd'
import { Navigation, NavigationEdge } from '@/design-system/components/navigation'
import { gamepadName } from '@/i18n/labels'
import { padGlyph } from '@/lib/padGlyphs'
import CloudPushBars from '@/components/cloud/CloudPushBars.vue'
import CloudSyncSign from '@/components/cloud/CloudSyncSign.vue'
import CloudView from '@/components/cloud/CloudView.vue'
import GameDetails from '@/components/details/GameDetails.vue'
import OldScreen from '@/components/old-screens/OldScreen.vue'
import GameUnavailableDialog from '@/components/library/GameUnavailableDialog.vue'
import LibraryView from '@/components/library/LibraryView.vue'
import NoticeBanners from '@/components/notifications/NoticeBanners.vue'
import { tvLibraryAt } from '@/components/library/tv/tvLibraryAt'
import { tvSettingsKeys } from '@/components/settings/tvSettingsKeys'
import NotificationBell from '@/components/notifications/NotificationBell.vue'
import NotificationsPage from '@/components/notifications/NotificationsPage.vue'
import SavesView from '@/components/saves/SavesView.vue'
import { SHELL } from '@/components/search/searchContext'
import { searchState, useSearchHost } from '@/components/search/useSearch'
import SettingsView from '@/components/settings/SettingsView.vue'
import StorageWarning from '@/components/storage/StorageWarning.vue'
import UpdateReadyCard from '@/components/updates/UpdateReadyCard.vue'
import UpdateReadyDialog from '@/components/updates/UpdateReadyDialog.vue'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { provideGameUnavailable } from '@/composables/useGameUnavailable'
import { ShellNav } from '@/lib/phoneLayout'
import TvButtonBar from './TvButtonBar.vue'
import { tvAskHints, tvHints } from './tvHints'
import {
  arrivalFor,
  arrived,
  backFrom,
  closeDetails,
  jumpTo,
  openDetails,
  openSection,
  pickSection,
  remapFor,
  savesFor,
  settingRowFor,
  moved,
  settingsFor,
  showingDetails,
  upTo,
  type Route,
} from './route'
import { SECTION_ICONS, SECTIONS, sectionOf, type Section } from './sections'
import { focusTabAfterStep, isFlush, isTvLaidOut } from './shellLayout'
import { useCoverHaze } from './useCoverHaze'
import { useShellAreaReport } from './useShellArea'
import { providePageAction } from './usePageAction'
import { provideShellJump } from './useShellJump'

const emit = defineEmits<{
  /** `slot`: a quick save to load once the game runs (Saves, V03). */
  openGame: [game: LibraryGame, slot?: number]
}>()
const route = defineModel<Route>({ required: true })
const { t } = useI18n()

const section = computed(() => route.value.section)
const details = computed(() => (showingDetails(route.value) ? route.value.details : null))
const hazeStyle = useCoverHaze(section)

const root = ref<HTMLElement | null>(null)
// The phone (#29): upright the tab bar at the bottom, on its side the column on the left.
const layout = useDeviceLayout()
const touch = computed(() => layout.touchDensity.value && !uiMode.tv)
const rail = computed(() => !uiMode.tv && layout.nav.value === ShellNav.Column)
// The phone's toasts and the Drive pushes sit in the sections' room (#142): the shell reports it.
const sectionsArea = ref<HTMLElement | null>(null)
useShellAreaReport(sectionsArea, () => touch.value)

const items = computed(() =>
  SECTIONS.map(id => ({ id, label: t(`shell.${id}`), icon: SECTION_ICONS[id] })),
)
/** TV: the connected controller's name at the head's end, and its shoulder keys' names. */
const device = computed(() => (uiMode.tv && uiMode.pad ? gamepadName(uiMode.pad) : undefined))
function shoulder(pos: 'l1' | 'r1') {
  const glyph = padGlyph(uiMode.pad?.family ?? null, pos)
  return 'key' in glyph ? t(glyph.key) : ''
}
const keys = computed(() => ({ prev: shoulder('l1'), next: shoulder('r1') }))

const navigation = ref<InstanceType<typeof Navigation> | null>(null)
const main = ref<HTMLElement | null>(null)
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
    const focusInPage = !!main.value?.contains(document.activeElement)
    if (focusTabAfterStep({ changed, fromTabs, focusInPage })) focusCurrent()
  })
}
const { openSearch } = useSearchHost({
  root,
  context: () => SHELL,
  // Outside a game only the keyboard's fullscreen runs (the others carry a reason).
  action: id => {
    if (id === 'fullscreen') report(emu.toggleFullscreen())
  },
  setting: key => openSetting(key),
  game: (g, start) => (start ? emit('openGame', g) : go(openDetails(route.value, g.id))),
})
/**
 * The phone's back at the shell's root (Android's back button or gesture, B; #29): the place
 * left last, then the Library, then the app to the background, as at any app's first screen.
 */
function phoneBack() {
  const to = backFrom(route.value)
  if (to) route.value = to
  else ignore(emu.leaveToBackground(), 'back at the shell root: the app stays in front')
}
/**
 * A section opened for another's button is done (Settings' C06 for C01's «Controlli touch»,
 * #144): back to the place left last, along the trail as the phone's back goes.
 */
function backToOpener() {
  const to = backFrom(route.value)
  if (to) route.value = to
}
useNavScope(root, {
  autofocus: true,
  back: () => (touch.value ? phoneBack() : focusCurrent()),
  tab: stepSection,
  search: openSearch,
})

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
 * The phone's notifications page (X03, #212), opened by the bell: shown in the sections' room in
 * place of the section, which stays where it was underneath. Any move closes it (a tab, a jump,
 * a game's details); its own back and B do too (NotificationsPage).
 */
const notices = ref(false)

/**
 * The section the Navigation lights: none while the notifications page or the search is open over
 * the sections (owner, 2026-12-04: the bell or the search is where the user is then).
 */
const lit = computed<Section | null>(() =>
  notices.value || searchState.open ? null : sectionOf(section.value),
)
/** The phone's bar: the place's title; on «Controller e tastiera» the way back to Settings. */
const title = computed(() =>
  notices.value ? t('notifications.title') : t(`shell.${section.value}`),
)
const back = computed(() =>
  section.value === 'controls' && !notices.value ? t('shell.settings') : undefined,
)

/** A move: the place left goes onto the trail (route.ts `moved`). */
function go(to: Route) {
  notices.value = false
  route.value = moved(route.value, to)
}
/** The bar's «‹ Impostazioni»: a back to the section, not a move (route.ts `upTo`). */
function up(section: Section) {
  notices.value = false
  route.value = upTo(route.value, section)
}

/** Mounts of the place shown by picking it again: it starts again at its root. */
const visits = ref(0)
/** A Navigation item: the section at its root (route.ts `pickSection`). */
function pick(id: string) {
  const s = SECTIONS.find(x => x === id)
  if (!s) return
  if (s === section.value && details.value === null && !notices.value) visits.value++
  go(pickSection(route.value, s))
}

// A library game that cannot start: why, and the way back (the library and the details ask it).
const unavailable = provideGameUnavailable()

// The phone's page action in the bar, before the lens (Saves' «Importa un salvataggio…»).
const pageAction = providePageAction()

// A button of a section that leads to another (#112): the place mounts for its arrival.
provideShellJump(j => {
  const to = jumpTo(route.value, j)
  if (to.section === section.value) visits.value++
  go(to)
})

/** TV's keys' bar: the place's, or the TV question's over its veil. */
const hints = computed(() =>
  uiMode.ask
    ? tvAskHints(uiMode.ask)
    : tvHints(section.value, details.value !== null, tvLibraryAt.value, tvSettingsKeys.value),
)
</script>

<template>
  <!-- The system's insets on top and on the right (a phone on its side with its notch right; 0
       elsewhere); the Navigation keeps its own on the left and at the bottom. -->
  <div
    ref="root"
    class="relative isolate flex h-full flex-col touch:pt-safe-top-touch touch:pr-safe-right-touch"
  >
    <Frame
      class="min-h-0 flex-1"
      :style="hazeStyle"
      :title="title"
      :back="back"
      :device="device"
      :rail="rail"
      :game="details !== null"
      @back="up('settings')"
    >
      <template #nav>
        <Navigation
          ref="navigation"
          :items="items"
          :current="lit"
          :label="t('shell.sections')"
          :edge="rail ? NavigationEdge.Left : NavigationEdge.Bottom"
          :keys="keys"
          @pick="pick"
        />
      </template>
      <template v-if="!uiMode.tv" #bar>
        <!-- Ridisegno 15: a page action that opens a Menu (the Library's «Aggiungi giochi»). -->
        <component
          :is="pageAction.menu"
          v-if="touch && pageAction && 'menu' in pageAction && !notices"
          bar
        />
        <Button
          v-if="touch && pageAction && !('menu' in pageAction) && !notices"
          :emphasis="ButtonEmphasis.Low"
          :icon="pageAction.icon"
          :label="pageAction.label"
          @click="pageAction.run"
        />
        <Button
          v-if="touch"
          :emphasis="ButtonEmphasis.Low"
          :icon="Search"
          :label="t('shell.search')"
          aria-haspopup="dialog"
          :aria-expanded="searchState.open"
          @click="openSearch"
        />
        <InputTrigger
          v-else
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
      <template v-if="!uiMode.tv" #end>
        <CloudSyncSign />
        <NotificationBell :page-open="notices" @page="notices = true" />
      </template>

      <!-- E13 (#29): the phone almost full, at the top of the page. -->
      <StorageWarning v-if="touch" />
      <div ref="sectionsArea" class="flex min-h-0 flex-1 flex-col">
        <!-- Keyed by what it shows, so each change mounts it again; `visits`: the place shown,
             picked again, mounts again at its root. -->
        <main
          ref="main"
          :key="`${notices ? 'notices' : (details ?? section)}:${visits}`"
          class="flex min-h-0 min-w-0 flex-1 flex-col"
        >
          <OldScreen
            :flush="notices || isFlush(section, details !== null)"
            :tv-zoom="!isTvLaidOut(section, details !== null)"
            :tv-edge="!isTvLaidOut(section, details !== null) && details === null"
          >
            <NotificationsPage v-if="notices" @close="notices = false" />
            <GameDetails
              v-else-if="details"
              :id="details"
              :key="details"
              @back="go(closeDetails(route))"
              @play="(g, slot) => emit('openGame', g, slot)"
              @backups="g => go(savesFor(route, g.id))"
              @import="g => go(savesFor(route, g.id, true))"
              @settings="g => go(settingsFor(route, g))"
              @remap="g => go(remapFor(route, g))"
              @version="g => go(openDetails(route, g.id))"
              @cloud="go(openSection(route, 'cloud'))"
            />
            <LibraryView
              v-else-if="section === 'library'"
              :return-to="arrivalFor(route, 'library')?.cover ?? null"
              :show-hidden="arrivalFor(route, 'library')?.hidden ?? false"
              @open="(g, slot) => emit('openGame', g, slot)"
              @open-saves="g => go(savesFor(route, g.id))"
              @details="g => go(openDetails(route, g.id))"
            />
            <SavesView
              v-else-if="section === 'saves'"
              :arrival="arrivalFor(route, 'saves')"
              @open-game="(g, slot) => emit('openGame', g, slot)"
              @open-details="g => go(openDetails(route, g.id))"
              @open-library="go(openSection(route, 'library'))"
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
              @open-controls="go(openSection(route, 'controls'))"
              @leave-controls="up('settings')"
              @open-cloud="go(openSection(route, 'cloud'))"
              @leave="backToOpener"
            />
            <CloudView v-else />
          </OldScreen>
        </main>
      </div>

      <template v-if="uiMode.tv" #hints>
        <TvButtonBar :hints="hints" :on-scrim="!!uiMode.ask" />
      </template>
    </Frame>
    <!-- X06: a new version ready to install (inside the nav scope: reachable by the steps). -->
    <UpdateReadyCard />
    <UpdateReadyDialog />
    <!-- #195: a closed game's saves going up to Drive, at the bottom, inside the nav scope. -->
    <CloudPushBars />
    <!-- #386: a notification arriving, with its action (the shell's jumps reach it here). -->
    <NoticeBanners />
    <GameUnavailableDialog
      v-if="unavailable.game.value"
      :game="unavailable.game.value"
      @close="unavailable.close"
    />
  </div>
</template>
