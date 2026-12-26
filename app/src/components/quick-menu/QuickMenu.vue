<script setup lang="ts">
// The quick menu (screens r06-g07 to r06-g16, Kit «QuickMenu»), over the paused game.
// - Desktop: one panel in the middle over the game's veil (Panel); «Schermi e immagine» at the
//   bottom (Bottom), the game visible above it.
// - TV: the first level wide (Wide), «Schermi e immagine» at the right edge (Side), the other
//   levels in the panel.
// - The phone upright: the sheet from the bottom, the game above it (in the touch controls' band
//   when it fits, #381, so the game does not move); on its side the 300 panel at the right (Side).
//   Its first level is short (tiles and tools); «Altro» holds the rest.
// Settings changed here are «in prova» (Session level): live, listed, saved for this game or its
// console, or undone; closing the game drops them.
//
// Controller / keyboard: the focus starts on «Riprendi» (#381, B1); B / Esc go back one level
// (App.vue sends Esc here as a «back» step), and from the first level resume the game; Home (Rust)
// closes the menu from any level. Y (the `search` step) or Ctrl + K open the search everywhere over
// the menu (X01, #32, useMenuSearch.ts). Hints show only the input in use.
//
// This component wires the state (quick-menu/use*.ts) to the parts (quick-menu/*.vue).
import { computed, onBeforeUnmount, onMounted, ref, watch, type ComponentPublicInstance } from 'vue'
import { useI18n } from '@/i18n/typed'
import { MoveHorizontal, Rows2 } from '@lucide/vue'
import { Kbd, KbdShape } from '@/design-system/components/kbd'
import { Button } from '@/design-system/components/button'
import { ButtonBar, ButtonBarForm, ButtonHint } from '@/design-system/components/buttonbar'
import {
  QM_AFTER_TOOLS,
  QuickMenu as Panel,
  QuickMenuForm,
  QuickMenuLevel,
} from '@/design-system/components/quick-menu'
import { QuickSettings } from '@/design-system/components/quick-settings'
import TvGlyph from '@/components/shell/TvGlyph.vue'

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
import { useErrorSink, useToasts } from '@/composables/useToasts'
import { uiMode } from '@/composables/useUiMode'
import { lockReason } from '@/lib/settingsModel'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import CheatsPanel from '@/components/details/CheatsPanel.vue'
import BackupRow from './BackupRow.vue'
import ControlsPage from './ControlsPage.vue'
import MainLevel from './MainLevel.vue'
import MenuFoot from './MenuFoot.vue'
import MenuSpeed from './MenuSpeed.vue'
import PhoneMain from './PhoneMain.vue'
import PhoneMore from './PhoneMore.vue'
import PhoneSaves from './PhoneSaves.vue'
import QuickSlots from './QuickSlots.vue'
import { MoreId, StripId, moreRows, stripButtons, type MoreRow } from './phoneMenu'
import { deviceEntries, useDeviceSettings } from './useDeviceSettings'
import { gameEntries, useGameSettings } from './useGameSettings'
import { sameSpeed } from '@/lib/speeds'
import RestartConfirm from './RestartConfirm.vue'
import ScreenCardView from './ScreenCard.vue'
import ScreenPicks from './ScreenPicks.vue'
import ScrubBar from './ScrubBar.vue'
import ShortcutsPage from './ShortcutsPage.vue'
import SlowBanner from './SlowBanner.vue'
import SpeedPage from './SpeedPage.vue'
import TrialPanel from './TrialPanel.vue'
import { menuHints } from './hints'
import { MenuInset } from './panel'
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
import { loadedLine, mainSlotCount, slotName } from './slots'
import {
  SPEED_CHOICE_LABEL,
  chosenSpeed,
  followedSpeed,
  modeSpeeds,
  speedChoices,
  toggledSpeed,
} from './speedChoices'
import { speedLabel } from '@/i18n/labels'
import { quickTools, ToolId, type Tool } from './tools'
import { useControllerShortcuts } from './useControllerShortcuts'
import { useMenuInset } from './useMenuInset'
import { useMenuSearch } from './useMenuSearch'
import { PAGES_IN, travelStyle } from '@/lib/motion'
import { outsideTap } from './outsideTap'

import { useQuickMenuNavigation } from './useQuickMenuNavigation'
import { useQuickSlots } from './useQuickSlots'
import { useSay } from '@/i18n/message'
import { useTrialSession } from './useTrialSession'
import { useSavedSnackbar } from './useSavedSnackbar'
import MenuList from './MenuList.vue'
import SessionSettingRows from './SessionSettingRows.vue'
import {
  FocusMark,
  QuickMenuView,
  APPLIES_ON_REOPEN,
  GAME_VIEWS,
  SESSION_VIEWS,
  SUB_PAGE_TITLE,
  gameViewOf,
  isSubPage,
  phoneParent,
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
   * «Tutti gli slot» keeps «Annulla il caricamento». */
  loadLineSeen?: boolean
  muted: boolean
  fullscreen: boolean
  /** The open game's screens (NDS, 3DS: swap, the lid, the layout card); null until known. */
  screens: ScreenStatus | null
  /** The seconds the rewind holds now (0: off or nothing yet): «Riavvolgi»'s length. */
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
  /** The edges the menu keeps clear of the game, CSS px: the phone's sheet or side panel, TV's
   * side panel (none: the whole window, the panel floating over its veil); the game is fitted in
   * the rest. */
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
  /** «Riavvolgi»: show the game this many seconds back (0: as it paused). */
  scrub: [number]
}>()

const { t } = useI18n()
const say = useSay()
const failWith = useErrorSink()
const { notify } = useToasts()

// ---- State ----
const root = ref<HTMLElement | null>(null)
/** The panel's element (the DS QuickMenu's root) or an editor's wrapper: the nav scope. */
function bindRoot(el: Element | ComponentPublicInstance | null) {
  const node = el && '$el' in el ? (el.$el as unknown) : el
  root.value = node instanceof HTMLElement ? node : null
}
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

// ---- Layout: desktop panel, TV, phone sheet, phone side panel ----
const layout = useDeviceLayout()
/** The phone, upright or not (its first level, its video methods). */
const phone = computed(() => layout.device.value === 'phone')
/** The phone held upright: the bottom sheet; on its side, the side panel (the same content). */
const sheet = layout.phone
const tv = computed(() => uiMode.tv && !phone.value)
const { view, direction, open, back, focusChosenSlot } = useQuickMenuNavigation(root, {
  resume: () => emit('resume'),
  home: () => void loadSlots(),
  // The phone's levels: the pages «Altro» opens go back to it (frames r06-g07-altro-p / -l).
  parent: v => (phone.value ? phoneParent(v) : QuickMenuView.Home),
})

/** The quick menu action the core has not answered yet («Carica», «Annulla il caricamento»,
 * «Riavvia»): its button turns (gameFlow.ts). */
const menuAction = computed(() => flow.menuAction)

/** C09: the screens editor over the whole game, in place of the menu. */
const editorShown = computed(() => view.value === QuickMenuView.ScreenEditor)
/** C06 (#29): the touch controls editor over the whole game, in place of the menu. */
const touchEditorShown = computed(() => view.value === QuickMenuView.TouchEditor)

/** The panel's form (Kit «QuickMenu» «Densità»). */
const form = computed<QuickMenuForm>(() => {
  if (phone.value) return sheet.value ? QuickMenuForm.Panel : QuickMenuForm.Side
  if (tv.value) {
    if (view.value === QuickMenuView.Home) return QuickMenuForm.Wide
    if (view.value === QuickMenuView.Screens) return QuickMenuForm.Side
    return QuickMenuForm.Panel
  }
  return view.value === QuickMenuView.Screens ? QuickMenuForm.Bottom : QuickMenuForm.Panel
})
/** Where the panel sits in the window: in the middle over the game's veil, at the bottom, or
 * placed by its own form (the sheet, the side panels). `z-menu`, as before: the lists a Select or
 * a DropdownMenu opens from inside the menu (the same layer, later in the page) stay over it. */
const layer = computed(() => {
  if (sheet.value) return 'fixed inset-0 z-menu flex flex-col justify-end'
  if (form.value === QuickMenuForm.Side) return 'fixed inset-0 z-menu'
  if (form.value === QuickMenuForm.Bottom)
    return 'fixed inset-0 z-menu flex items-end justify-center p-6'
  return 'fixed inset-0 z-menu grid place-items-center p-6 tv:px-layout-margin-tv tv:py-layout-margin-y-tv'
})
/** The veil over the paused game behind the floating panel (frames -d, -t). */
const veiled = computed(
  () => !phone.value && (form.value === QuickMenuForm.Panel || form.value === QuickMenuForm.Wide),
)
/** Upright, the touch controls' band when the menu opened, if the menu fits in it (#381): the
 * sheet takes exactly its place and the game stays where it was. */
const BAND_MIN = 320
const band = props.playInset.bottom
const inBand = computed(() => sheet.value && band >= BAND_MIN)
/** Its pages come in from the side they were reached from (lib/motion.ts). */
const panelStyle = computed(() => ({
  ...travelStyle(direction.value),
  ...(inBand.value ? { height: `${band}px` } : {}),
}))
/** What the menu keeps clear of the game: the sheet under it, a side panel beside it, nothing
 * under the floating panel (#29, #381). */
const insetKind = computed<MenuInset>(() =>
  touchEditorShown.value || inBand.value || view.value === QuickMenuView.Restart
    ? MenuInset.Own
    : editorShown.value
      ? MenuInset.None
      : sheet.value
        ? MenuInset.Sheet
        : form.value === QuickMenuForm.Side
          ? MenuInset.Side
          : MenuInset.None,
)
/** The phone: a tap on the game outside the panel resumes, as B / Esc (outsideTap.ts). */
const tapOutside = outsideTap(
  () => phone.value,
  () => emit('resume'),
)
useMenuInset(
  root,
  () => insetKind.value,
  inset => emit('inset', inset),
)

// ---- «Riavvolgi» (#381, D1) ----
/** The seconds back shown; Rust gives the moment back on anything but «Riprendi» or a save. */
const scrubBack = ref(0)
const scrubShown = computed(
  () =>
    settingValue('speed.rew') === true && props.rewindSeconds >= 1 && !props.game.stateLoadBlock,
)

const consoleName = computed(() => t(`console.${props.game.consoleId}`))
const pageTitle = computed(() => (isSubPage(view.value) ? t(SUB_PAGE_TITLE[view.value]) : ''))
/** TV's side panel heads with the page's title alone, no «‹ Menu rapido» (frame
 * r06-g09-schermi-e-immagine-t): B goes back, said by the bar over the game. */
const sideTitle = computed(() => tv.value && form.value === QuickMenuForm.Side)
/** There the panel's foot holds no keys (frame: its middle is empty, and with the keys «Riprendi il
 * gioco» would run off the panel); with a controller they go on the bar over the game. */
const overlayKeys = computed(() => sideTitle.value && inputMode.value === 'controller')
const panelTitle = computed(() => {
  if (sideTitle.value) return pageTitle.value
  return view.value === QuickMenuView.Home && !phone.value ? props.game.title : undefined
})

// ---- Quick saves ----
/** A load that can be undone (`saves.undo` on): its slot, else null. */
const undoableLoad = computed(() =>
  settingValue('saves.undo') !== false ? props.undoLoadSlot : null,
)
/** With a controller, «Annulla il caricamento» stays on the first level until the next save or
 * load; on the phone always (the toast told where to undo it). The start's load only until its
 * first menu closes (#257). */
const showUndoLoad = computed(
  () =>
    undoableLoad.value !== null &&
    !props.loadLineSeen &&
    (phone.value || inputMode.value === 'controller'),
)
/** The first level's line while something can be undone: the load first, else a save made here. */
const status = computed(() => {
  if (showUndoLoad.value)
    return {
      text: say(loadedLine(props.undoLoadSlot ?? 0, props.undoLoadResumed)),
      undo: t('qm.undoLoad'),
      busy: menuAction.value === 'undoLoad',
      load: true,
    }
  if (savedSlot.value !== null)
    return {
      text: t('qm.saved', { slot: savedSlot.value }),
      undo: t('qm.undoSave'),
      busy: undoing.value,
      load: false,
    }
  return null
})
function undo(load: boolean) {
  if (load) emit('undoLoad')
  else void undoSave()
}
const undoStatus = () => undo(status.value?.load ?? false)
/** The phone says a save made here with a Snackbar (useSavedSnackbar). */
useSavedSnackbar({
  text: () => (phone.value && status.value && !status.value.load ? status.value.text : undefined),
  notify,
  label: () => t('qm.undoSave'),
  name: () => t('qm.undoSaveRow'),
  undo: () => void undoSave(),
  game: () => props.game.id,
})

// ---- The phone's first level and «Altro» ----
/** The phone's first level draws the changes «in prova» itself, below its tools (PhoneMain's slot:
 * the side panel keeps «Riprendi», its last child, at the foot). */
const trialInMain = computed(() => phone.value && view.value === QuickMenuView.Home)
/** The quick slot: Rust's current slot, the controller shortcuts' («Salva nello / Carica dallo slot rapido»). */
const quickInfo = computed(() => slots.value.find(s => s.slot === props.currentSlot))
const strip = computed(() =>
  stripButtons({
    fastForward: sameSpeed(props.speed, modes.value.ff),
    muted: props.muted,
    rewind: scrubShown.value,
  }),
)
function runStrip(id: StripId, e: Event) {
  switch (id) {
    case StripId.Rewind:
      return open(QuickMenuView.Rewind, e)
    case StripId.FastForward:
      return emit('speed', toggledSpeed(props.speed, modes.value.ff))
    case StripId.Mute:
      return emit('mute', !props.muted)
    case StripId.Close:
      // The close flow, as the desktop's «Chiudi il gioco» (MenuFoot).
      return emit('close')
    case StripId.More:
      return open(QuickMenuView.More, e)
  }
}
const more = computed(() =>
  moreRows({ dualScreen: dualScreen.value, cheats: cheatsSupported.value }),
)
/** «Altro»'s tiles on a DS or 3DS game: Cattura, Scambia, Coperchio (frame r06-g07-altro-p). */
const MORE_TOOLS: ToolId[] = [ToolId.Screenshot, ToolId.SwapScreens, ToolId.CloseLid]
const moreTools = computed(() =>
  dualScreen.value ? tools.value.filter(x => MORE_TOOLS.includes(x.id)) : [],
)
/** The values «Altro» shows: the quick slot, the speed in use. */
const moreValues = computed(() => ({
  [MoreId.Saves]: say(slotName(props.currentSlot)),
  [MoreId.Speed]: speedName.value,
}))
function runMore(row: MoreRow, e: Event) {
  if (row.page) return open(row.page, e)
  switch (row.id) {
    case MoreId.Screenshot:
      return emit('screenshot')
    case MoreId.Restart:
      return open(QuickMenuView.Restart, e)
    case MoreId.Saves:
    case MoreId.Speed:
    case MoreId.Screens:
    case MoreId.Controls:
    case MoreId.Layout:
    case MoreId.Audio:
    case MoreId.Cheats:
      // Pages (and the C06 editor): opened above.
      return
  }
}

// ---- Speed (G07, G16) ----
const modes = computed(() => modeSpeeds(settingValue('speed.ffval'), settingValue('speed.slow')))
const choices = computed(() => speedChoices(modes.value.ff, modes.value.slow))
/** The speed in use by its mode's name («Normale»), else as a factor (Massima from a shortcut). */
const speedName = computed(() => {
  const id = chosenSpeed(choices.value, props.speed)
  return id ? t(SPEED_CHOICE_LABEL[id]) : speedLabel(props.speed)
})
// G16 changed the speed of the mode in use: the game follows at once.
watch(modes, (now, before) => {
  const next = followedSpeed(props.speed, now, before)
  if (next) emit('speed', next)
})

// ---- Tools ----
/** Whether the game's emulator takes cheats (asked of the backend: the 3DS's does not); true until
 * known, so «Cheat» is not shown unavailable for a moment. */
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
const tools = computed(() =>
  quickTools({
    phone: phone.value,
    tv: tv.value,
    rewind: scrubShown.value,
    dualScreen: dualScreen.value,
    muted: props.muted,
    fullscreen: props.fullscreen,
    screens: props.screens,
  }),
)
function runTool(tool: Tool, e: Event) {
  switch (tool.id) {
    case ToolId.Rewind:
      return open(QuickMenuView.Rewind, e)
    case ToolId.Screenshot:
      return emit('screenshot')
    case ToolId.Mute:
      return emit('mute', !props.muted)
    case ToolId.Fullscreen:
      return emit('fullscreen')
    case ToolId.KeyTable:
      return emit('keyTable')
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
    ...entriesOf(QuickMenuView.Screens, props.game.consoleId).map(e =>
      settingCard({
        entry: e,
        row: sessionRows.value[e.key],
        value: settingValue(e.key),
        reason: lockReason(e, s, 'session', props.game.consoleId),
        unavailable: unavailableOptions(e.key, settingValue),
        phonePlacement: !!screens?.phonePlacement,
        consoleName: consoleName.value,
        set: id => void setSession(e.key, id),
      }),
    ),
    // The Game Boy palette (#475), set for the game at once: a core option the game takes when it
    // opens again, which its note says after the source line.
    ...gameEntries(QuickMenuView.Screens, s, props.game.consoleId).map(e => ({
      ...settingCard({
        entry: e,
        row: gameRows.value[e.key],
        value: gameRows.value[e.key]?.value ?? e.default,
        reason: lockReason(e, s, 'game', props.game.consoleId),
        consoleName: consoleName.value,
        set: v => void setGame(e.key, v),
      }),
      ...(APPLIES_ON_REOPEN.includes(e.key) ? { note: 'qm.reopen' as const } : {}),
    })),
    videoPathCard({
      mode: props.videoMode,
      nativeAvailable: props.nativeAvailable,
      phone: phone.value,
      tv: tv.value,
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

/** The game's volume (#379): the «Audio» page's game rows. */
const volumeEntries = computed(() =>
  gameEntries(QuickMenuView.Audio, schema.value, props.game.consoleId),
)
/** The automatic save's period (#475): «Tutti gli slot»'s game row. */
const savesEntries = computed(() =>
  gameEntries(QuickMenuView.Slots, schema.value, props.game.consoleId),
)

// ---- The search everywhere (X01, #32) ----
/** The settings the menu's pages show «in prova», and those they set for the game. */
const gameSettings = computed(() =>
  GAME_VIEWS.flatMap(v => gameEntries(v, schema.value, props.game.consoleId).map(e => e.key)),
)
const menuSettings = computed(() => [
  ...SESSION_VIEWS.flatMap(v => entriesOf(v, props.game.consoleId).map(e => e.key)),
  ...gameSettings.value,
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
  gameRowView: key => (gameSettings.value.includes(key) ? gameViewOf(key) : null),
})
// L and R do nothing in the menu (Kit «QuickMenu» «Tastiera e controller»).
useNavScope(root, { back, autofocus: true, search: openSearch })
/** The keys inside Carica and Salva: the input in use's, never on the phone. */
const hints = computed(() =>
  phone.value ? {} : menuHints(inputMode.value, combos.value, modifier.value),
)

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
  <!-- C09 over the game at its real size; the menu's scope stays its parent. -->
  <div v-if="editorShown" :ref="bindRoot" class="contents">
    <ScreenEditor :console="game.consoleId" :scope="null" :status="screens" @close="back" />
  </div>

  <!-- C06 over the game, the same way. -->
  <div v-else-if="touchEditorShown" :ref="bindRoot" class="contents">
    <TouchEditor
      :console="game.consoleId"
      live
      @close="back"
      @inset="px => emit('inset', px)"
      @placement="s => emit('placement', s)"
    />
  </div>

  <!-- The layer takes every press over the game, so none reaches the touch controls or the game; on
       the phone a tap on it outside the panel resumes (outsideTap.ts). -->
  <!-- G11: the Dialog alone over the game, its scrim the veil; back leads to the opener. -->
  <!-- In an element, as the editors: the menu's opening and closing (App.vue's Transition) need one. -->
  <div v-else-if="view === QuickMenuView.Restart" class="contents">
    <RestartConfirm
      :restarting="menuAction === 'restart'"
      :waiting="menuAction !== null && menuAction !== 'restart'"
      @cancel="back"
      @confirm="restart"
    />
  </div>

  <div v-else :class="layer" @pointerdown="tapOutside.down" @click="tapOutside.click">
    <div v-if="veiled" class="absolute inset-0 bg-scrim-game" aria-hidden="true" />
    <!-- Each page's parts are the panel's children: those a page change mounts come in (PAGES_IN),
         its head with them (keyed by the page); the foot and the changes «in prova» stay still. -->
    <Panel :ref="bindRoot" :form="form" :title="panelTitle" :class="PAGES_IN" :style="panelStyle">
      <QuickMenuLevel
        v-if="view !== QuickMenuView.Home && !sideTitle"
        :key="view"
        :title="pageTitle"
        :resume="phone"
        @back="back"
        @resume="emit('resume')"
      />

      <!-- E12 on the first level, above everything (a warning before the trial's neutral Banner). -->
      <SlowBanner v-if="flow.slow && view === QuickMenuView.Home" :phone="phone" />

      <PhoneMain
        v-if="phone && view === QuickMenuView.Home"
        :side="!sheet"
        :quick-slot="currentSlot"
        :quick-info="quickInfo"
        :load-block="game.stateLoadBlock"
        :strip="strip"
        :saving="saving"
        :loading="menuAction === 'load'"
        @quick-save="save(currentSlot)"
        @quick-load="emit('load', currentSlot)"
        @resume="emit('resume')"
        @strip="runStrip"
      >
        <!-- Its changes «in prova» below the tools (frame r06-g07-menu-rapido-p, the tools' order:
             the panel orders its children on the phone), inside it so «Riprendi» stays the
             panel's last child, at the side panel's foot. -->
        <TrialPanel
          v-if="trialTitle"
          :class="QM_AFTER_TOOLS"
          :title="trialTitle"
          :console-name="consoleName"
          phone
          :tv="false"
          @discard="discard"
          @commit="commit"
        />
      </PhoneMain>

      <!-- The desktop's and the TV's first level. -->
      <MainLevel
        v-else-if="view === QuickMenuView.Home"
        :slots="slots.slice(0, mainSlotCount(false))"
        :chosen="chosen"
        :chosen-empty="chosenEmpty"
        :auto-chosen="autoChosen"
        :load-block="game.stateLoadBlock"
        :saving="saving"
        :loading="menuAction === 'load'"
        :hints="hints"
        :choices="choices"
        :speed="speed"
        :ff-option="settingValue('speed.ffval')"
        :slow-option="settingValue('speed.slow')"
        :tools="tools"
        :tv="tv"
        :cheats="cheatsSupported"
        @pick="pick"
        @load="loadChosen"
        @save="save()"
        @speed="s => emit('speed', s)"
        @open="open"
        @tool="runTool"
      />

      <!-- The phone's «Altro». -->
      <PhoneMore
        v-else-if="view === QuickMenuView.More"
        :rows="more"
        :tools="moreTools"
        :values="moreValues"
        @run="runMore"
        @tool="runTool"
      />

      <PhoneSaves
        v-else-if="phone && view === QuickMenuView.Slots"
        :slots="slots"
        :chosen="chosen"
        :chosen-empty="chosenEmpty"
        :auto-chosen="autoChosen"
        :quick-slot="currentSlot"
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
      >
        <MenuList v-if="schema && savesEntries.length">
          <SessionSettingRows
            :entries="savesEntries"
            :rows="gameRows"
            :schema="schema"
            level="game"
            @set="setGame"
          />
        </MenuList>
      </PhoneSaves>

      <template v-else-if="view === QuickMenuView.Slots">
        <QuickSlots
          all
          :slots="slots"
          :chosen="chosen"
          :chosen-empty="chosenEmpty"
          :auto-chosen="autoChosen"
          :load-block="game.stateLoadBlock"
          :saving="saving"
          :loading="menuAction === 'load'"
          :hints="hints"
          @pick="pick"
          @load="loadChosen"
          @save="save()"
        />
        <BackupRow />
        <MenuList v-if="schema && savesEntries.length">
          <SessionSettingRows
            :entries="savesEntries"
            :rows="gameRows"
            :schema="schema"
            level="game"
            @set="setGame"
          />
        </MenuList>
      </template>

      <SpeedPage
        v-else-if="view === QuickMenuView.Speed"
        :entries="entriesOf(QuickMenuView.Speed, game.consoleId)"
        :rows="sessionRows"
        :schema="schema"
        @set="setSession"
      >
        <MenuSpeed
          v-if="phone"
          v-bind="{ [FocusMark.SubInitial]: '' }"
          :choices="choices"
          :speed="speed"
          :ff-option="settingValue('speed.ffval')"
          :slow-option="settingValue('speed.slow')"
          @speed="s => emit('speed', s)"
        />
      </SpeedPage>

      <ScrubBar
        v-else-if="view === QuickMenuView.Rewind"
        v-model="scrubBack"
        v-bind="{ [FocusMark.SubInitial]: '' }"
        :seconds="rewindSeconds"
        @scrub="s => emit('scrub', s)"
      />

      <template v-else-if="view === QuickMenuView.Screens">
        <!-- Not drawn in the frames; kept: C09 is opened only from here in game. -->
        <Button
          v-if="!phone && dualScreen && screens?.dualScreen"
          v-bind="{ [FocusMark.Customise]: '' }"
          :icon="Rows2"
          @click="open(QuickMenuView.ScreenEditor, $event)"
        >
          {{ t('settings.screens.custom.button') }}
        </Button>
        <ScreenPicks v-bind="{ [FocusMark.SubInitial]: '' }" :picks="picks" @pick="applyPick" />
        <QuickSettings>
          <ScreenCardView v-for="c in cards" :key="c.key" :card="c" />
        </QuickSettings>
      </template>

      <ControlsPage
        v-else-if="view === QuickMenuView.Controls"
        :controller="controller"
        :entries="entriesOf(QuickMenuView.Controls, game.consoleId)"
        :rows="sessionRows"
        :schema="schema"
        :modifier="modifier"
        :shortcut-count="boundCount"
        :touch="layout.coarse"
        :device-entries="deviceEntries(QuickMenuView.Controls, schema)"
        :device-rows="deviceRows"
        :console-id="game.consoleId"
        @set="setSession"
        @set-device="setDevice"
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

      <!-- «Audio»: the game's volume at its Game level at once (#379), this device's output. -->
      <template v-else-if="schema && view === QuickMenuView.Audio">
        <SessionSettingRows
          v-if="volumeEntries.length"
          :entries="volumeEntries"
          :rows="gameRows"
          :schema="schema"
          level="game"
          @set="setGame"
        />
        <SessionSettingRows
          :entries="deviceEntries(QuickMenuView.Audio, schema)"
          :rows="deviceRows"
          :schema="schema"
          level="global"
          @set="setDevice"
        />
      </template>

      <!-- Changes «in prova» (G16, G10, G09). -->
      <TrialPanel
        v-if="trialTitle && !trialInMain"
        :title="trialTitle"
        :console-name="consoleName"
        :phone="phone"
        :tv="tv"
        @discard="discard"
        @commit="commit"
      />

      <MenuFoot
        v-if="!phone"
        :level="view !== QuickMenuView.Home"
        :status="view === QuickMenuView.Home ? status : null"
        :overlaid="sideTitle"
        @close="emit('close')"
        @resume="emit('resume')"
        @undo="undoStatus"
      />
    </Panel>
    <!-- TV's side panel: the keys over the game, at the bottom (frame r06-g09-schermi-e-immagine-t). -->
    <ButtonBar v-if="overlayKeys" :label="t('tv.hint.keys')" :form="ButtonBarForm.Overlay">
      <ButtonHint
        ><TvGlyph action="back" /><span>{{ t('tv.hint.back') }}</span></ButtonHint
      >
      <ButtonHint
        ><Kbd
          :shape="KbdShape.Dpad"
          :icon="MoveHorizontal"
          :label="t('tv.hint.dpadSides')"
        /><span>{{ t('tv.hint.change') }}</span></ButtonHint
      >
    </ButtonBar>
  </div>
</template>
