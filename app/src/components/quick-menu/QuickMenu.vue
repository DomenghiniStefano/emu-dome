<script setup lang="ts">
// The quick menu (boards «MenuRapido3» G07–G11, G16, G17 and «Tel-MenuRapido3», 18/11).
// Desktop (#381, board «Pausa»): a column as tall as the window at its right edge, the paused game
// beside it, not dimmed, so every change shows on it. Top to bottom: the game's name, «Torna
// indietro» (the rewind as a time bar, when it is on), the tabs «Gioco» (quick saves, speed,
// tools), «Immagine» (G09; NDS / 3DS: the layout card and the C09 screens editor, Trello #28),
// «Audio», «Controlli» (G10), «Salvataggi» (G08), then «Chiudi il gioco» and «Riprendi», where the
// focus starts.
// The phone (#381): the tabs Gioco / Immagine / Controlli / Salvataggi at the top (furthest from
// the thumb: the rarer pages), then the tab's rows, and at the foot (PhoneHome) the strip
// «Accelera» · «Silenzia» · «Cattura» · «Chiudi» and «Salva rapido» · «Carica rapido» ·
// «Riprendi» under the thumbs. Upright the sheet takes the touch controls' band, so the game does
// not move (a band too short for it: one height for every tab, from G09's place, #398, so the tabs
// never move; the game above it); on its side
// (#29) a 300 px panel at the right edge, the game beside it. A tap on the game resumes; B /
// Android's back go back to «Gioco», then resume.
// Settings changed here are «in prova» (Session level): live, listed, saved for this game or its
// console, or undone; closing the game drops them.
//
// Controller / keyboard: opening the menu focuses the selected slot; B / Esc go back one level
// (App.vue sends Esc here as a «back» step), and from the main screen resume the game.
// Hints show only the input in use: Esc with mouse and keyboard, B with a controller, none on touch.
// Y (the `search` step) or Ctrl + K open the search everywhere over the menu (X01, #32,
// useMenuSearch.ts): the game's shortcuts run, a setting opens the page here that shows it.
//
// This component wires the state (quick-menu/use*.ts) to the parts (quick-menu/*.vue).
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Rows2 } from '@lucide/vue'
import { Button, ButtonVariant } from '@/design-system-legacy/components/button'
import { Kbd } from '@/design-system-legacy/components/kbd'

import {
  emu,
  type CustomScreen,
  type GameInfo,
  type LibraryGame,
  type ScreenLayoutId,
  type ScreenStatus,
  type Speed,
  type VideoMode,
} from '@/emu'
import ScreenEditor from '@/components/screen-editor/ScreenEditor.vue'
import TouchEditor from '@/components/touch/TouchEditor.vue'
import { NO_INSET, type InsetPx } from '@/components/game/inset'
import { flow } from '@/components/game/gameFlow'

import { useNavScope } from '@/nav'
import { inputMode } from '@/lib/inputMode'
import { useErrorSink } from '@/composables/useToasts'
import { lockReason } from '@/lib/settingsModel'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import CheatsPanel from '@/components/details/CheatsPanel.vue'
import ControlsPage from './ControlsPage.vue'
import MenuFooter from './MenuFooter.vue'
import PhoneHome from './PhoneHome.vue'
import PhoneMore from './PhoneMore.vue'
import PhoneSaves from './PhoneSaves.vue'
import { MoreId, StripId, moreRows, stripButtons, type MoreRow } from './phoneMenu'
import { deviceEntries, useDeviceSettings } from './useDeviceSettings'
import { gameEntries, useGameSettings } from './useGameSettings'
import { sameSpeed } from '@/lib/speeds'
import QuickMenuHome from './QuickMenuHome.vue'
import QuickSaves from './QuickSaves.vue'
import RestartConfirm from './RestartConfirm.vue'
import ScreenCardView from './ScreenCard.vue'
import ScreenPicks from './ScreenPicks.vue'
import PauseTabs from './PauseTabs.vue'
import ScrubBar from './ScrubBar.vue'
import ShortcutsPage from './ShortcutsPage.vue'
import SpeedPage from './SpeedPage.vue'
import SubPageHeader from './SubPageHeader.vue'
import TrialPanel from './TrialPanel.vue'
import UndoLoadBanner from './UndoLoadBanner.vue'
import { backKeyLabel, menuHints, searchKeyLabels } from './hints'
import { MENU_PANEL, MenuInset, SIDE_PANEL, sheetPanel } from './panel'
import {
  cycleStartingAt,
  layoutCard,
  settingCard,
  unavailableOptions,
  videoPathCard,
  type ScreenCard,
} from './screenCards'
import { pickChanges, screenPicks, type ScreenPickId } from './screenPicks'
import { slotCount } from '@/components/details/gameSaves'
import { loadedLine, mainSlotCount } from './slots'
import { followedSpeed, modeSpeeds, speedChoices, toggledSpeed } from './speedChoices'
import { ToolId, type Tool } from './tools'
import { useControllerShortcuts } from './useControllerShortcuts'
import { useMenuInset } from './useMenuInset'
import { useMenuSearch } from './useMenuSearch'

import { useQuickMenuNavigation } from './useQuickMenuNavigation'
import { useQuickSlots } from './useQuickSlots'
import { useSay } from '@/i18n/message'
import { useTrialSession } from './useTrialSession'
import SessionSettingRows from './SessionSettingRows.vue'
import {
  FocusMark,
  QuickMenuView,
  SESSION_VIEWS,
  SUB_PAGE_TITLE,
  isPauseTab,
  isSubPage,
  pauseTabs,
  volumeView,
} from './view'

const props = defineProps<{
  game: GameInfo
  speed: Speed
  videoMode: VideoMode
  nativeAvailable: boolean
  /** Name of the controller in use, null with none. */
  controller: string | null
  /** The slot the controller shortcuts save to and load from: selected when the menu opens. */
  currentSlot: number
  /** A quick save was loaded in this game and can be undone (`saves.undo`): the slot, else null. */
  undoLoadSlot: number | null
  /** That load was the game's start from its newest save (#411): its line says «Ripreso». */
  undoLoadResumed?: boolean
  /** That load was the start's and its line has been seen (#257): the line is not shown again,
   * the saves page keeps «Annulla il caricamento». */
  loadLineSeen?: boolean
  muted: boolean
  fullscreen: boolean
  /** The open game's screens (NDS, 3DS: swap, the lid, the layout card); null until known. */
  screens: ScreenStatus | null
  /** The seconds the rewind holds now (0: off or nothing yet): «Torna indietro»'s length. */
  rewindSeconds: number
  /** The game's inset when the menu opened: the touch controls' band the phone's sheet takes. */
  playInset: InsetPx
}>()
const emit = defineEmits<{
  videoMode: [VideoMode]
  resume: []
  speed: [Speed]
  save: [number]
  /** The phone's «Rendi rapido»: this slot becomes the quick slot. */
  quickSlot: [number]
  load: [number]
  undoLoad: []
  reset: []
  close: []
  mute: [boolean]
  fullscreen: []
  screenshot: []
  /** «Tutti i tasti»: resume the game with the key table shown (G12). */
  keyTable: []
  /** The edges the menu keeps clear of the game, CSS px: G09's bar on desktop, the phone's sheet
   * or side panel (none: the whole window); the game is fitted in the rest. */
  inset: [InsetPx]
  /** C06 over the game: where the layout being edited puts the screens (`null`: the editor
   * closed, the touch layer's placement back). */
  placement: [CustomScreen[] | null]
  /** NDS / 3DS: «Scambia gli schermi», «Chiudi il coperchio», G09's layout card. */
  swapScreens: []
  toggleLid: []
  layout: [ScreenLayoutId]
  /** From the search (X01): the FPS shown or hidden, the next layout, another game opened. */
  fps: []
  nextLayout: []
  openGame: [LibraryGame]
  /** «Torna indietro»: show the game this many seconds back (0: as it paused). */
  scrub: [number]
}>()

const { t } = useI18n()
const say = useSay()
const failWith = useErrorSink()

// ---- State ----
const root = ref<HTMLElement | null>(null)
const {
  schema,
  rows: sessionRows,
  value: settingValue,
  set: setSession,
  commit,
  discard,
  title: trialTitle,
  entriesOf,
  start: startSession,
} = useTrialSession(failWith)
const { rows: deviceRows, load: loadDevice, set: setDevice } = useDeviceSettings(failWith)
const { rows: gameRows, load: loadGame, set: setGame } = useGameSettings(failWith)
const {
  slots,
  chosen,
  chosenEmpty,
  autoChosen,
  savedSlot,
  lastSaved,
  load: loadSlots,
  pick,
  save,
  loadChosen,
  undoSave,
  saving,
  undoing,
} = useQuickSlots({
  count: () => slotCount(settingValue('saves.slots')),
  initial: props.currentSlot,
  onSave: slot => emit('save', slot),
  onLoad: slot => emit('load', slot),
  onError: failWith,
})
const { combos, modifier, boundCount, load: loadShortcuts } = useControllerShortcuts(failWith)
const { view, open, back, focusChosenSlot } = useQuickMenuNavigation(root, {
  resume: () => emit('resume'),
  home: () => void loadSlots(),
})

/** The quick menu action the core has not answered yet («Carica», «Annulla il caricamento»,
 * «Riavvia»): its button turns (gameFlow.ts). */
const menuAction = computed(() => flow.menuAction)

// ---- Layout: desktop panel, G09 bar, phone sheet, phone side panel ----
const layout = useDeviceLayout()
/** The phone, upright or not (its tools, its video methods). */
const phone = computed(() => layout.device.value === 'phone')
/** The phone held upright: the bottom sheet; on its side, the side panel (the same content). */
const sheet = layout.phone
/** The pages as the pause's tabs; on desktop with the game's name, «Torna indietro» and the foot. */
const tabbed = computed(() => isPauseTab(view.value, phone.value))
/** C09: the screens editor over the whole game, in place of the menu. */
const editorShown = computed(() => view.value === QuickMenuView.ScreenEditor)
/** C06 (#29): the touch controls editor over the whole game, in place of the menu. */
const touchEditorShown = computed(() => view.value === QuickMenuView.TouchEditor)
/** Upright, the touch controls' band when the menu opened, if the pause fits in it (#381): the
 * sheet takes exactly its place and the game stays where it was. */
const BAND_MIN = 320
const band = props.playInset.bottom
const inBand = computed(() => sheet.value && band >= BAND_MIN)
const panelClass = computed(() =>
  sheet.value ? sheetPanel(view.value, inBand.value) : phone.value ? SIDE_PANEL : MENU_PANEL,
)
const panelStyle = computed(() => (inBand.value ? { height: `${band}px` } : undefined))
/** What the menu keeps clear of the game: the panel beside it (the desktop's, the phone's on its
 * side) or under it (#29, #381). */
const insetKind = computed<MenuInset>(() =>
  touchEditorShown.value || inBand.value
    ? MenuInset.Own
    : editorShown.value
      ? MenuInset.None
      : sheet.value
        ? MenuInset.Sheet
        : MenuInset.Side,
)

// ---- «Torna indietro» (#381, D1) ----
/** The seconds back shown; Rust gives the moment back on anything but «Riprendi» or a save. */
const scrubBack = ref(0)
const scrubShown = computed(
  () =>
    settingValue('speed.rew') === true && props.rewindSeconds >= 1 && !props.game.stateLoadBlock,
)
useMenuInset(
  root,
  () => insetKind.value,
  inset => emit('inset', inset),
)

const consoleName = computed(() => t(`console.${props.game.consoleId}`))
const backKey = computed(() => {
  const key = backKeyLabel(inputMode.value)
  return key ? t(key) : null
})
const pageTitle = computed(() => {
  if (!isSubPage(view.value)) return ''
  if (phone.value && view.value === QuickMenuView.Slots) return t('qm.savesPage')
  return t(SUB_PAGE_TITLE[view.value])
})
/** Where back leads from a page: Controlli from the shortcuts, else the menu; on the phone
 * «Indietro» (one level up). */
const backLabel = computed(() =>
  phone.value
    ? t('qm.back')
    : view.value === QuickMenuView.Shortcuts
      ? t('qm.row.controls.name')
      : t('qm.label'),
)

// ---- Quick saves ----
const shownSlots = computed(() =>
  view.value === QuickMenuView.Slots
    ? slots.value
    : slots.value.slice(0, mainSlotCount(phone.value)),
)
/** A load that can be undone (`saves.undo` on): its slot, else null. */
const undoableLoad = computed(() =>
  settingValue('saves.undo') !== false ? props.undoLoadSlot : null,
)
/** With a controller, «Annulla il caricamento» sits at the top until the next save or load; on
 * the phone always (the toast told where to undo it). The start's load only until its first menu
 * closes (#257). */
const showUndoLoad = computed(
  () =>
    undoableLoad.value !== null &&
    !props.loadLineSeen &&
    (phone.value || inputMode.value === 'controller'),
)
const loadedText = computed(() => say(loadedLine(props.undoLoadSlot ?? 0, props.undoLoadResumed)))

// ---- The phone's first level and «Altro» (owner, 2026-11-22) ----
/** The quick slot: Rust's current slot, the controller shortcuts' («Salva / Carica rapido»). */
const quickInfo = computed(() => slots.value.find(s => s.slot === props.currentSlot))
const savedLine = computed(() =>
  savedSlot.value === null
    ? null
    : {
        slot: savedSlot.value,
        thumb: slots.value.find(s => s.slot === savedSlot.value)?.thumbUrl ?? null,
      },
)
const strip = computed(() =>
  stripButtons({
    fastForward: sameSpeed(props.speed, modes.value.ff),
    muted: props.muted,
  }),
)
function runStrip(id: StripId) {
  switch (id) {
    case StripId.FastForward:
      return emit('speed', toggledSpeed(props.speed, modes.value.ff))
    case StripId.Mute:
      return emit('mute', !props.muted)
    case StripId.Screenshot:
      return emit('screenshot')
    case StripId.Close:
      // The close flow, as the desktop's «Chiudi il gioco» (MenuFooter).
      return emit('close')
  }
}
/** The phone's action rows: «Cheat» and «Riavvia il gioco» on «Gioco», swap and the lid on
 * «Immagine». */
const more = computed(() =>
  moreRows({
    dualScreen: dualScreen.value,
    screens: props.screens,
    cheats: cheatsSupported.value,
  }),
)
const homeRows = computed(() =>
  more.value.filter(r => r.id === MoreId.Cheats || r.id === MoreId.Restart),
)
const screenRows = computed(() =>
  more.value.filter(r => r.id === MoreId.SwapScreens || r.id === MoreId.CloseLid),
)
function runMore(row: MoreRow, e: Event) {
  if (row.page) return open(row.page, e)
  switch (row.id) {
    case MoreId.Screenshot:
      return emit('screenshot')
    case MoreId.SwapScreens:
      return emit('swapScreens')
    case MoreId.CloseLid:
      return emit('toggleLid')
    case MoreId.Restart:
      return open(QuickMenuView.Restart, e)
    case MoreId.Saves:
    case MoreId.Speed:
    case MoreId.Screens:
    case MoreId.Controls:
    case MoreId.Layout:
    case MoreId.Cheats:
      // Pages (and the C06 editor): opened above.
      return
  }
}

// ---- Speed (G07, G16) ----
const modes = computed(() => modeSpeeds(settingValue('speed.ffval'), settingValue('speed.slow')))
const choices = computed(() => speedChoices(modes.value.ff, modes.value.slow))
// G16 changed the speed of the mode in use: the game follows at once.
watch(modes, (now, before) => {
  const next = followedSpeed(props.speed, now, before)
  if (next) emit('speed', next)
})

// ---- Tools (listed by QuickMenuHome) ----
/** Whether the game's emulator takes cheats (asked of the backend: the 3DS's does not); true until
 * known, so «Cheat» is not shown disabled for a moment. */
const cheatsSupported = ref(true)
async function loadCheatsSupport() {
  const id = props.game.id
  try {
    const got = await emu.cheats.get(id)
    if (props.game.id === id) cheatsSupported.value = got.supported
  } catch (e) {
    if (props.game.id === id) failWith(e)
  }
}
const dualScreen = computed(() => props.game.consoleId === 'nds' || props.game.consoleId === '3ds')
function runTool(tool: Tool, e: Event) {
  switch (tool.id) {
    case ToolId.Screenshot:
      return emit('screenshot')
    case ToolId.Mute:
      return emit('mute', !props.muted)
    case ToolId.Fullscreen:
      return emit('fullscreen')
    case ToolId.KeyTable:
      return emit('keyTable')
    case ToolId.Cheats:
      return open(QuickMenuView.Cheats, e)
    case ToolId.Restart:
      return open(QuickMenuView.Restart, e)
    case ToolId.SwapScreens:
      return emit('swapScreens')
    case ToolId.CloseLid:
      return emit('toggleLid')
  }
}
function restart() {
  // Not home() first: the confirmation stays up with its button turning until the core has
  // started over, and the menu closes then (a failure leaves it there to try again).
  emit('reset')
}

// ---- G09: the layout (NDS, 3DS), one card per setting, then the video method ----
/** The layout card's step: shown at once, and «in prova» as the layout the game opens with
 * (`screens.cycle` turned to start with it), saved or undone with the other changes. */
function stepLayout(id: ScreenLayoutId) {
  emit('layout', id)
  const cycle = settingValue('screens.cycle')
  if (Array.isArray(cycle)) void setSession('screens.cycle', cycleStartingAt(cycle, id))
}
const cards = computed<ScreenCard[]>(() => {
  const s = schema.value
  if (!s) return []
  const screens = props.screens
  return [
    ...(dualScreen.value && screens?.dualScreen
      ? [
          layoutCard({
            status: screens,
            row: sessionRows.value['screens.cycle'],
            consoleName: consoleName.value,
            set: stepLayout,
          }),
        ]
      : []),
    ...entriesOf(QuickMenuView.Screens).map(e =>
      settingCard({
        entry: e,
        row: sessionRows.value[e.key],
        value: settingValue(e.key),
        reason: lockReason(e, s, 'session'),
        unavailable: unavailableOptions(e.key, settingValue),
        phonePlacement: !!screens?.phonePlacement,
        consoleName: consoleName.value,
        set: id => void setSession(e.key, id),
      }),
    ),
    videoPathCard({
      mode: props.videoMode,
      nativeAvailable: props.nativeAvailable,
      phone: phone.value,
      set: mode => emit('videoMode', mode),
    }),
  ]
})

// G09 quick picks: several settings «in prova» in one press.
const picks = computed(() => {
  const s = schema.value
  if (!s) return []
  return screenPicks({
    value: settingValue,
    locked: key => {
      const e = s.entries.find(x => x.key === key)
      return !e || lockReason(e, s, 'session') !== null
    },
  })
})
async function applyPick(id: ScreenPickId) {
  for (const [key, v] of pickChanges(id, settingValue)) await setSession(key, v)
}

/** The game's volume (#379): its page's game rows, on that page only. */
const volumeEntries = computed(() => {
  const at = volumeView(phone.value)
  return view.value === at ? gameEntries(at, schema.value, props.game.consoleId) : []
})

// ---- The search everywhere (X01, #32) ----
/** The settings the menu's pages show «in prova», and the game's volume. */
const menuSettings = computed(() => [
  ...SESSION_VIEWS.flatMap(v => entriesOf(v).map(e => e.key)),
  ...gameEntries(volumeView(phone.value), schema.value, props.game.consoleId).map(e => e.key),
])
const { openSearch } = useMenuSearch({
  root,
  context: () => ({
    playing: props.game.id,
    dualScreen: dualScreen.value,
    lidSupported: props.screens?.lidSupported ?? true,
    loadBlock: props.game.stateLoadBlock,
    slot: { chosen: chosen.value, empty: chosenEmpty.value, auto: autoChosen.value },
    settings: menuSettings.value,
  }),
  slots: {
    numbers: () => slots.value.map(s => s.slot),
    chosen: () => chosen.value,
    pick,
    save,
    loadChosen,
  },
  speed: () => props.speed,
  modes: () => modes.value,
  run: {
    resume: () => emit('resume'),
    speed: s => emit('speed', s),
    screenshot: () => emit('screenshot'),
    fps: () => emit('fps'),
    swapScreens: () => emit('swapScreens'),
    nextLayout: () => emit('nextLayout'),
    toggleLid: () => emit('toggleLid'),
    fullscreen: () => emit('fullscreen'),
    openGame: g => emit('openGame', g),
  },
  openPage: v => open(v, null),
  gameRowView: key =>
    gameEntries(volumeView(phone.value), schema.value, props.game.consoleId).some(
      e => e.key === key,
    )
      ? volumeView(phone.value)
      : null,
})
/** L1 / R1: the next or previous tab, around the row (a page that is no tab keeps them). */
function stepTab(dir: -1 | 1) {
  const tabs = pauseTabs(phone.value)
  const at = tabs.findIndex(x => x.view === view.value)
  if (at < 0) return false
  const next = tabs[(at + dir + tabs.length) % tabs.length]
  if (next) open(next.view, null)
}
useNavScope(root, { back, autofocus: true, search: openSearch, tab: stepTab })
/** The keys at the right of the entries that have one: the input in use's, never on the phone. */
const hints = computed(() =>
  phone.value ? {} : menuHints(inputMode.value, combos.value, modifier.value),
)
const searchKeys = computed(() => searchKeyLabels(inputMode.value).map(k => t(k)))

onMounted(async () => {
  void loadCheatsSupport()
  await startSession()
  await loadDevice()
  await loadGame()
  await loadSlots()
  void focusChosenSlot()
  await loadShortcuts()
})
onBeforeUnmount(() => emit('inset', NO_INSET))
</script>

<template>
  <div class="pointer-events-none fixed inset-legacy-0 z-legacy-menu *:pointer-events-auto">
    <!-- The phone: a tap on the game beside or above the menu resumes it (there is no handle). -->
    <div
      v-if="phone && !editorShown && !touchEditorShown"
      class="absolute inset-legacy-0"
      aria-hidden="true"
      @click="emit('resume')"
    ></div>

    <!-- C09 over the game at its real size; the menu's scope stays its parent. -->
    <div v-if="editorShown" ref="root" class="contents">
      <ScreenEditor :console="game.consoleId" :scope="null" :status="screens" @close="back" />
    </div>

    <!-- C06 over the game, the same way. -->
    <div v-else-if="touchEditorShown" ref="root" class="contents">
      <TouchEditor
        :console="game.consoleId"
        live
        @close="back"
        @inset="px => emit('inset', px)"
        @placement="s => emit('placement', s)"
      />
    </div>

    <section
      v-else
      ref="root"
      :class="panelClass"
      :style="panelStyle"
      :role="view === QuickMenuView.Restart ? 'alertdialog' : 'dialog'"
      :aria-label="view === QuickMenuView.Restart ? t('qm.restartTitle') : t('qm.label')"
    >
      <RestartConfirm
        v-if="view === QuickMenuView.Restart"
        :restarting="menuAction === 'restart'"
        @cancel="back"
        @confirm="restart"
      />

      <template v-else>
        <template v-if="tabbed">
          <header v-if="!phone" class="flex items-baseline gap-legacy-8">
            <span class="min-w-legacy-0 truncate text-legacy-heading">{{ game.title }}</span>
            <span class="shrink-0 text-legacy-caption text-legacy-ink-muted">{{
              consoleName
            }}</span>
            <!-- The search opens over the whole pause, so its keys sit by the title (X01). -->
            <span
              v-if="searchKeys.length"
              class="ml-auto inline-flex shrink-0 items-center gap-legacy-6 text-legacy-caption text-legacy-ink-muted"
            >
              <Kbd v-for="key in searchKeys" :key="key">{{ key }}</Kbd>
              {{ t('search.title') }}
            </span>
          </header>
          <ScrubBar
            v-if="scrubShown && !phone"
            v-model="scrubBack"
            :seconds="rewindSeconds"
            @scrub="s => emit('scrub', s)"
          />
          <PauseTabs
            :view="view"
            :tabs="pauseTabs(phone)"
            :touch="phone"
            @open="v => open(v, null)"
          />
        </template>

        <UndoLoadBanner
          v-if="!phone && showUndoLoad && view === QuickMenuView.Home"
          :text="loadedText"
          :undoing="menuAction === 'undoLoad'"
          @undo="emit('undoLoad')"
        />

        <SubPageHeader
          v-if="view !== QuickMenuView.Home && !tabbed"
          :title="pageTitle"
          :back-label="backLabel"
          :hint="backKey"
          :touch="phone"
          @back="back"
        />

        <!-- The middle scrolls when it does not fit (the phone on its side): the header and the
             footer stay; a swipe pans it and never reaches the game behind. Room on every side
             for the focus ring (outline and glow), which the scrolling box would clip (#131). -->
        <div
          class="-mx-legacy-8 -my-legacy-4 flex min-h-legacy-0 flex-1 touch-pan-y flex-col gap-legacy-12 overflow-y-auto overscroll-contain px-legacy-8 py-legacy-4 touch:gap-legacy-8"
        >
          <!-- The game's volume, at its Game level at once (#379), first on its tab. -->
          <SessionSettingRows
            v-if="schema && volumeEntries.length"
            :entries="volumeEntries"
            :rows="gameRows"
            :schema="schema"
            level="game"
            @set="setGame"
          />

          <!-- The phone's «Gioco» (#381): the speeds, «Torna indietro», «Riavvia il gioco». -->
          <template v-if="phone && view === QuickMenuView.Home">
            <SpeedPage
              :entries="entriesOf(QuickMenuView.Speed)"
              :rows="sessionRows"
              :schema="schema"
              @set="setSession"
            />
            <ScrubBar
              v-if="scrubShown"
              v-model="scrubBack"
              :seconds="rewindSeconds"
              @scrub="s => emit('scrub', s)"
            />
            <PhoneMore :rows="homeRows" :values="{}" @run="runMore" />
          </template>
          <PhoneSaves
            v-else-if="phone && view === QuickMenuView.Slots"
            :side="!sheet"
            :slots="slots"
            :chosen="chosen"
            :chosen-empty="chosenEmpty"
            :auto-chosen="autoChosen"
            :quick-slot="currentSlot"
            :saved-slot="savedSlot"
            :load-block="game.stateLoadBlock"
            :undo-load-slot="undoableLoad"
            :saving="saving"
            :loading="menuAction === 'load'"
            :undoing="undoing"
            :undoing-load="menuAction === 'undoLoad'"
            :last-saved="lastSaved"
            @pick="pick"
            @load="loadChosen"
            @save="save()"
            @make-quick="emit('quickSlot', chosen)"
            @undo-save="undoSave"
            @undo-load="emit('undoLoad')"
          />

          <QuickSaves
            v-else-if="view === QuickMenuView.Home || view === QuickMenuView.Slots"
            :slots="shownSlots"
            :chosen="chosen"
            :chosen-empty="chosenEmpty"
            :auto-chosen="autoChosen"
            :saved-slot="savedSlot"
            :load-block="game.stateLoadBlock"
            :all="view === QuickMenuView.Slots"
            :touch="phone"
            :saving="saving"
            :loading="menuAction === 'load'"
            :undoing="undoing"
            :hints="hints"
            @pick="pick"
            @more="e => open(QuickMenuView.Slots, e)"
            @load="loadChosen"
            @save="save"
            @undo-save="undoSave"
          />

          <QuickMenuHome
            v-if="!phone && view === QuickMenuView.Home"
            :choices="choices"
            :speed="speed"
            :ff-option="settingValue('speed.ffval')"
            :slow-option="settingValue('speed.slow')"
            :sheet="phone"
            :phone="phone"
            :dual-screen="dualScreen"
            :muted="muted"
            :fullscreen="fullscreen"
            :cheats="cheatsSupported"
            :screens="screens"
            :hints="hints"
            @speed="s => emit('speed', s)"
            @open="open"
            @run="runTool"
          />

          <SpeedPage
            v-else-if="view === QuickMenuView.Speed"
            :entries="entriesOf(QuickMenuView.Speed)"
            :rows="sessionRows"
            :schema="schema"
            @set="setSession"
          />

          <!-- Phone G09: the picks and the cards in the sheet, the game at full brightness above.
               One card a row, so a value reads whole (#167); the cards share the room left. -->
          <template v-else-if="view === QuickMenuView.Screens">
            <PhoneMore
              v-if="phone && screenRows.length"
              :rows="screenRows"
              :values="{}"
              @run="runMore"
            />
            <Button
              v-if="!phone && dualScreen && screens?.dualScreen"
              v-bind="{ [FocusMark.Customise]: '' }"
              :variant="ButtonVariant.Soft"
              :icon="Rows2"
              @click="open(QuickMenuView.ScreenEditor, $event)"
            >
              {{ t('settings.screens.custom.button') }}
            </Button>
            <ScreenPicks :picks="picks" @pick="applyPick" />
            <div class="flex flex-1 flex-col gap-legacy-8">
              <ScreenCardView v-for="c in cards" :key="c.key" class="flex-1" :card="c" />
            </div>
          </template>

          <ControlsPage
            v-else-if="view === QuickMenuView.Controls"
            :controller="controller"
            :entries="entriesOf(QuickMenuView.Controls)"
            :rows="sessionRows"
            :schema="schema"
            :modifier="modifier"
            :shortcut-count="boundCount"
            :touch="layout.coarse"
            :device-entries="deviceEntries(QuickMenuView.Controls, schema)"
            :device-rows="deviceRows"
            :game-entries="gameEntries(QuickMenuView.Controls, schema, game.consoleId)"
            :game-rows="gameRows"
            @set="setSession"
            @set-device="setDevice"
            @set-game="setGame"
            @shortcuts="e => open(QuickMenuView.Shortcuts, e)"
            @touch-edit="e => open(QuickMenuView.TouchEditor, e)"
          />

          <CheatsPanel
            v-else-if="view === QuickMenuView.Cheats"
            v-bind="{ [FocusMark.SubInitial]: '' }"
            :game-id="game.id"
          />

          <ShortcutsPage
            v-else-if="view === QuickMenuView.Shortcuts"
            :combos="combos"
            :modifier="modifier"
          />

          <!-- The Audio tab's sound at other speeds «in prova» and this device's output (#381). -->
          <template v-if="schema && view === QuickMenuView.Audio">
            <SessionSettingRows
              :entries="entriesOf(QuickMenuView.Audio)"
              :rows="sessionRows"
              :schema="schema"
              @set="setSession"
            />
            <SessionSettingRows
              :entries="deviceEntries(QuickMenuView.Audio, schema)"
              :rows="deviceRows"
              :schema="schema"
              level="global"
              @set="setDevice"
            />
          </template>
        </div>

        <!-- The phone's foot (#381): the strip, then save, load, resume under the thumbs. -->
        <PhoneHome
          v-if="phone && tabbed"
          :side="!sheet"
          :quick-slot="currentSlot"
          :quick-info="quickInfo"
          :load-block="game.stateLoadBlock"
          :strip="strip"
          :saved="savedLine"
          :undo-load-text="showUndoLoad ? loadedText : null"
          :saving="saving"
          :loading="menuAction === 'load'"
          :undoing="undoing"
          :undoing-load="menuAction === 'undoLoad'"
          @quick-save="save(currentSlot)"
          @quick-load="emit('load', currentSlot)"
          @resume="emit('resume')"
          @undo-save="undoSave"
          @undo-load="emit('undoLoad')"
          @strip="runStrip"
        />

        <!-- Changes «in prova» (G16, G10 and the phone's G09). -->
        <TrialPanel
          v-if="trialTitle"
          :title="trialTitle"
          :console-name="consoleName"
          @discard="discard"
          @commit="commit"
        />

        <MenuFooter
          v-if="tabbed && !phone"
          :hint="backKey"
          :touch="phone"
          @close="emit('close')"
          @resume="emit('resume')"
        />
      </template>
    </section>
  </div>
</template>
