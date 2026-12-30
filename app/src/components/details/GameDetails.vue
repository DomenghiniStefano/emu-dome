<script setup lang="ts">
// Game details (#34, #120; package SCHERMATE.md «03 · Scheda del gioco»), inside the Library
// section. On top the Kit's DetailsHero (its way back «Libreria» is the shell bar's pill): the
// cover, console, name, play time, «Riprendi» (or «Gioca») High,
// the favourite (no «…»: its items are in «File»); with the touch density the Game form, its band
// in
// the game's light (the shell's bar takes it too). Under it, on the page's margins: «Versioni»
// when the game is one of several (DetailsVersions), then the pill tabs (tabs.ts), opening on
// «Salvataggi» (DetailsSaves), then «Trucchi» (CheatsPanel), «Impostazioni» (DetailsSettings:
// the game's own settings, its controls at the end) and «File» (DetailsFiles). L12 «Scegli la
// copertina» (CoverPicker) opens from «File».
//
// A change of tab on the phone slides what is under the tabs, from the side the new tab is on, with
// the inner page's times (package ANIMAZIONI.md «Cambio di scheda»; shell/pageMotion.ts
// `innerSlide`). On a computer and in TV nothing slides.
//
// The tab row stays at the top while the page scrolls (sticky). A change of tab never moves the
// page (#191): the page is at least as tall as its window, so it is never shortened under its
// scroll while the new tab is empty or loading, and the scroll is put back where the tab row was
// (`keptScroll`). In TV, once the hero has scrolled away, a compact head with the game's name and
// console stands above the tabs (a03-027: the page is already scrolled); it is the hero's title
// again, so it is hidden from the screen reader.
//
// Controller / keyboard: the shell's nav scope covers it; this view's own steps (nav.ts
// `useNavSection`): L1 / R1 change tab, back (B, Esc) returns to the library on this game's
// cover (the shell's route does it). The first focus is «Riprendi» (the hero marks it).
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { emu, type GameId, type LibraryGame, type SettingKey } from '@/emu'
import { uiMode } from '@/composables/useUiMode'
import { useErrorSink } from '@/composables/useToasts'
import { useGameUnavailable } from '@/composables/useGameUnavailable'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import { DetailsHero, HeroForm } from '@/design-system/components/details-hero'
import {
  PAGE_HEAD,
  PAGE_LEAD,
  PAGE_TITLE,
  sectionPageVariants,
} from '@/design-system/components/section-page/variants'
import { Tabs, TabsList, TabsOverflow, TabsTrigger } from '@/design-system/components/tabs'
import { cn } from '@/design-system/lib/cn'
import { errorText, playTimeLabel, whenMidLabel } from '@/i18n/labels'
import { ambientGame } from '@/lib/ambient'
import { cycle } from '@/lib/cycle'
import { startsFresh } from '@/lib/gameDetails'
import { library, unavailableError } from '@/lib/library'
import { focusInitial, useEscapeBack, useNavSection } from '@/nav'
import { coverOf } from '@/components/cover/coverOf'
import CoverPicker from '@/components/cover/CoverPicker.vue'
import { innerSlide } from '@/components/shell/pageMotion'
import CheatsPanel from './CheatsPanel.vue'
import DetailsFiles from './DetailsFiles.vue'
import DetailsSaves from './DetailsSaves.vue'
import DetailsSettings from './DetailsSettings.vue'
import DetailsVersions from './DetailsVersions.vue'
import { DETAILS_TABS, isDetailsTab, keptScroll, type DetailsTab } from './tabs'
import { useGameOverrides } from './useGameOverrides'
import { useResumePoint } from './useResumePoint'

const props = defineProps<{ id: GameId }>()
const emit = defineEmits<{
  back: []
  /** `slot`: the quick save to load once the game runs. */
  play: [game: LibraryGame, slot?: number]
  /** «Importa…»: the Saves section's import, for this game. */
  import: [LibraryGame]
  /** The Settings section at «Solo questo gioco»; `key`: on that setting's page, its row lit. */
  settings: [LibraryGame, key?: SettingKey]
  /** Button remapping (C02) at «Solo questo gioco». */
  remap: [LibraryGame]
  /** The Cloud section (signing in, the games on Drive). */
  cloud: []
  /** «Versioni» › «Mostra questa in libreria» (#192): the details of that version. */
  version: [LibraryGame]
}>()

const { t } = useI18n()
const failWith = useErrorSink()
/** A version that cannot start says why and offers the way back (AppShell's dialog). */
const unavailable = useGameUnavailable()

const game = computed(() => library.games.find(g => g.id === props.id) ?? null)
// The game left the library (its folder removed): back to the grid.
watch(game, g => {
  if (!g && library.loaded) emit('back')
})
// The shell's haze and the phone's bar take this game's colours.
watch(
  game,
  g => {
    if (g) ambientGame.value = g
  },
  { immediate: true },
)

const { device, touchDensity } = useDeviceLayout()
const { resume, reload: reloadResume } = useResumePoint(game)
const overrides = useGameOverrides(game)

// ---- L04: «Riprendi» / «Gioca», the favourite, «…» ----
const meta = computed(() => {
  const g = game.value
  if (!g || g.lastPlayed === null) return t('library.neverPlayed')
  return t('details.meta', {
    time: playTimeLabel(g.playTimeSecs, true),
    when: whenMidLabel(g.lastPlayed),
  })
})
/** Nothing to resume and never played: «Gioca». */
const fresh = computed(() => (game.value ? startsFresh(game.value, resume.value) : true))
/** Why the game cannot start (a folder blocked or out of reach, Android's permission taken back,
 * the file gone), under «Riprendi». */
const reason = computed(() => {
  const g = game.value
  if (!g || g.available) return undefined
  return errorText(unavailableError(g, library.folders, t('library.folderUnnamed')))
})

function play() {
  const g = game.value
  if (!g) return
  // A game that cannot start keeps «Riprendi» pressable (its warning says why): the press asks the
  // shell's question, which offers the way back (the folder's permission granted again…).
  if (!g.available) {
    unavailable.ask(g)
    return
  }
  emit('play', g, resume.value?.slot ?? undefined)
}

/** «Versioni» › «Gioca questa» (#102): that version, or why it cannot start. */
function playVersion(g: LibraryGame) {
  if (!g.available) {
    unavailable.ask(g)
    return
  }
  emit('play', g)
}

async function setFlags(flags: { favourite?: boolean; hidden?: boolean }) {
  const g = game.value
  if (!g) return
  try {
    await emu.library.setFlags(g.id, flags)
  } catch (e) {
    failWith(e)
  }
}

// L12, from «File»; closing it puts the focus back on «Scegli la copertina…».
const pickingCover = ref(false)
let coverReturn: HTMLElement | null = null
function openCover() {
  coverReturn = document.activeElement instanceof HTMLElement ? document.activeElement : null
  pickingCover.value = true
}
function closeCoverPicker() {
  pickingCover.value = false
  void nextTick(() => coverReturn?.focus())
}

// ---- Tabs ----
const root = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const bar = ref<HTMLElement | null>(null)
const current = ref<DetailsTab>('saves')
/** The last change went to a tab further right: the new content comes in from the right. */
const forward = ref(true)
const tabList = () => root.value?.querySelector<HTMLElement>('[role="tablist"]') ?? null

/** Where the tab row sits in the page when not stuck: right above the panel (the row is sticky,
 * so its own offset is where it is stuck; in TV with the compact head over it). */
function rowTop(): number | null {
  const row = bar.value
  const box = panel.value
  if (!row || !box?.parentElement) return null
  const gap = parseFloat(getComputedStyle(box.parentElement).rowGap) || 0
  return box.offsetTop - row.offsetHeight - gap
}

/** Shows `tab` with the page kept where it is (#191). */
function show(tab: DetailsTab) {
  if (tab === current.value) return
  const page = root.value
  const top = rowTop()
  const keep = page && top !== null ? keptScroll(page.scrollTop, top) : null
  forward.value = DETAILS_TABS.indexOf(tab) > DETAILS_TABS.indexOf(current.value)
  current.value = tab
  void nextTick(() => {
    if (page && keep !== null) page.scrollTop = keep
  })
}
function selectTab(value: unknown) {
  if (isDetailsTab(value)) show(value)
}

/** The shown tab takes the focus. The row is always in view (sticky): the page does not move. */
function focusTab() {
  void nextTick(() =>
    tabList()?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true }),
  )
}

/** TV (a03-108): A on «Trucchi» with no code goes to «Aggiungi un codice», which takes the page
 * past the hero (`onContentFocus`): the hero would leave only the empty state's picture in view. */
function enterTab(e: KeyboardEvent, tab: DetailsTab) {
  if (!uiMode.tv || tab !== 'cheats' || panel.value?.querySelector('[data-item="cheat"]')) return
  const add = panel.value?.querySelector<HTMLElement>('[data-cheat-add]')
  if (!add) return
  e.preventDefault()
  add.focus()
}

/** L1 / R1: the previous / next tab; the focus follows when it was on the tabs. */
function step(dir: -1 | 1) {
  const onTabs = !!tabList()?.contains(document.activeElement)
  show(cycle(DETAILS_TABS, current.value, dir))
  if (onTabs) focusTab()
}

/** «Ripristina tutte», confirmed: with no setting of its own left, the details show «Salvataggi»
 * and the focus goes there, as before (the rows and the button it was on are gone). */
async function resetAll() {
  const id = props.id
  await overrides.resetAll()
  if (props.id !== id || current.value !== 'settings' || overrides.rows.value.length) return
  show('saves')
  focusTab()
}

// The page's own margins, its top on the hero's foot (r03: the inner `ed-page`, padding-top 0);
// it grows with its content, the root scrolls. The tab row and the panel stay together in PAGE, at
// least as tall as the view, so a short or empty tab never shortens the page under the row's place
// (#191). Ridisegno 2 · 05: 16 (TV 24) between the hero band and what follows it (bundle.css
// `.ed-hero + .ed-page > .ed-seg--tabs`), in place of the shell's page top (`in-shell-main:`, 12 on
// the phone, 40 in TV). «Versioni» has the page's margins and takes those 16
// over it; under it the blocks' gap to the tabs (a03-016), so the page then has no top of its own.
const PAGE = cn(
  sectionPageVariants(),
  'min-h-full shrink-0 overflow-visible in-shell-main:pt-4 tv:in-shell-main:pt-6 [[data-slot=ed-block]+&]:in-shell-main:pt-0',
)
const VERSIONS = 'shrink-0 px-(--d-page-x) pt-4 pb-(--d-block-gap) tv:pt-6'
// The sticky part: the TV's compact head over the tab row, 16 (TV 24) apart as the page's blocks,
// as wide as the page (no edges at its sides). Only while stuck does it take the page's ground, so
// what scrolls under it is hidden: at rest the haze runs behind the tabs (a03-002). Two boxes: the
// page gives its children its own width, so the margins that reach the edges go on the inner one.
const BAR_PIN = 'sticky top-0 z-sticky'
const BAR = '-mx-(--d-page-x) flex flex-col gap-4 px-(--d-page-x) tv:gap-6'
const BAR_STUCK = 'bg-bg'
/** The TV's compact head stands 40 under the sections' row (a03-027). */
const HEAD = cn(PAGE_HEAD, 'tv:pt-(--d-shell-top)')
const HEAD_TITLE = cn(PAGE_TITLE, 'truncate')

// TV: the hero has scrolled out of the page's view (a03-027), so the compact head shows.
// The hero's section by its slot: DetailsHero is a fragment (its phone band beside it), so its
// `$el` is an empty anchor with no height.
const scrolled = ref(false)
const stuck = ref(false)
function onScroll() {
  const top = rowTop()
  stuck.value =
    !!root.value && top !== null && root.value.scrollTop > 0 && root.value.scrollTop >= top
  const el = root.value?.querySelector<HTMLElement>('[data-slot="ed-hero"]')
  scrolled.value = !!el && !!root.value && root.value.scrollTop >= el.offsetHeight
}

/** TV (a03-027): the focus gone down into a tab's content takes the page past the hero, the
 * compact head over the tabs, and the focused row stays whole under it. */
function onContentFocus(e: FocusEvent) {
  const page = root.value
  const top = rowTop()
  if (!uiMode.tv || !page || top === null || page.scrollTop >= top) return
  const target = e.target as HTMLElement
  page.scrollTop = top
  onScroll()
  void nextTick(() => target.scrollIntoView?.({ block: 'nearest' }))
}

// ---- Mount: the focus on «Riprendi» (or the way back); B, Esc and L1 / R1 are this view's ----
useNavSection(root, { tab: step, back: () => emit('back') })
useEscapeBack(root, () => emit('back'))
onMounted(async () => {
  await nextTick()
  if (root.value) focusInitial(root.value)
  await reloadResume()
})
</script>

<template>
  <div
    v-if="game"
    ref="root"
    class="relative flex min-h-0 flex-1 flex-col overflow-y-auto touch:touch-pan-y touch:overscroll-contain tv:scroll-pb-(--d-page-scroll-b)"
    @scroll.passive="onScroll"
  >
    <DetailsHero
      v-bind="coverOf(game)"
      class="flex-none"
      :console-name="t(`console.${game.console}`)"
      :console="t(`consoleShort.${game.console}`)"
      :meta="meta"
      :resume="!fresh"
      :favourite="game.favourite"
      :missing="!game.available"
      :reason
      :form="touchDensity ? HeroForm.Game : HeroForm.Plain"
      @play="play"
      @favourite="setFlags({ favourite: !game.favourite })"
    />

    <DetailsVersions
      :class="VERSIONS"
      :game="game"
      @play="playVersion"
      @show="g => emit('version', g)"
    />
    <!-- The Kit's inner `ed-page`: on the phone with no tab bar its foot takes the shell's end room
         (`shell-main-bare`: the safe area and 24 more), clear of the 24 px fade at the bottom. -->
    <div data-slot="ed-page" :class="PAGE">
      <!-- Stuck at the top of the page while it scrolls, on the page's own ground. -->
      <div ref="bar" data-slot="ed-details__bar" :data-stuck="stuck || undefined" :class="BAR_PIN">
        <div :class="[BAR, stuck && BAR_STUCK]">
          <div
            v-if="uiMode.tv && scrolled"
            data-slot="ed-page__head"
            :class="HEAD"
            aria-hidden="true"
          >
            <div class="min-w-0">
              <p data-slot="ed-page__title" :class="HEAD_TITLE">{{ game.title }}</p>
              <p data-slot="ed-page__lead" :class="PAGE_LEAD">{{ t(`console.${game.console}`) }}</p>
            </div>
          </div>
          <Tabs :model-value="current" @update:model-value="selectTab">
            <!-- Four tabs (DS.md «Tabs»): the phone's track the whole width, the room shared. -->
            <!-- On a narrow phone the four do not fit: the rail scrolls, `data-block` shares the
               room while they do. -->
            <TabsList
              data-block
              :aria-label="t('details.tabsLabel')"
              :overflow="TabsOverflow.Scroll"
            >
              <TabsTrigger
                v-for="tab in DETAILS_TABS"
                :key="tab"
                :value="tab"
                @keydown.enter="(e: KeyboardEvent) => enterTab(e, tab)"
              >
                {{ t(`details.tabs.${tab}`) }}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      <div
        ref="panel"
        role="tabpanel"
        class="flex grow flex-col"
        :aria-label="t(`details.tabs.${current}`)"
        @focusin="onContentFocus"
      >
        <!-- Out to the page's edges, so the tabs' contents slide across the whole screen. -->
        <div class="relative -mx-(--d-page-x) flex grow flex-col overflow-x-clip">
          <Transition v-bind="innerSlide(touchDensity, forward)">
            <div :key="current" class="grow px-(--d-page-x)">
              <DetailsSaves
                v-if="current === 'saves'"
                :game="game"
                @play="slot => emit('play', game!, slot)"
                @import="emit('import', game!)"
                @changed="reloadResume"
                @cloud="emit('cloud')"
              />
              <DetailsSettings
                v-else-if="current === 'settings'"
                :game="game"
                :rows="overrides.rows.value"
                :pointer="overrides.pointer.value"
                @reset="overrides.reset"
                @reset-all="resetAll"
                @open="key => emit('settings', game!, key)"
                @remap="emit('remap', game!)"
              />
              <CheatsPanel v-else-if="current === 'cheats'" :game-id="game.id" titled />
              <DetailsFiles
                v-else
                :game="game"
                :device="device"
                @cover="openCover"
                @cloud="emit('cloud')"
              />
            </div>
          </Transition>
        </div>
      </div>
    </div>

    <CoverPicker v-if="pickingCover" :game="game" @close="closeCoverPicker" />
  </div>
</template>
