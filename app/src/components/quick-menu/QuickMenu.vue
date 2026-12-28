<script setup lang="ts">
// The quick menu (package SCHERMATE.md «06 · Menu rapido», DS.md «QuickMenu»), over the paused game.
// - The phone upright: the sheet from the bottom at 66 %, its handle and «Tira su per vedere tutto»
//   (a drag down closes it); on its side, on the computer and in TV the side panel at the right.
// - Top: the game's name and «Chiudi il gioco» (an inner level: ← and its title). Body, which
//   scrolls: the pages (Tutti gli slot on the phone, Schermi e immagine, Trucchi, Controlli touch
//   on the phone), the tools in one row, the speed (its eight stops). Base, always in sight: the
//   strip of slots (computer, TV), Carica · Salva («Annulla» in Carica's place while a load can be
//   undone), «Riprendi il gioco».
// - Settings changed here hold for this game at once (no changes «in prova»).
//
// Controller / keyboard: the focus starts on «Riprendi»; B / Esc go back one level (App.vue sends
// Esc here as a «back» step), and from the first level resume the game; Home (Rust) closes the menu
// from any level; X undoes a load that can still be undone. Hints show only the input in use.
//
// This component wires the state (quick-menu/use*.ts) to the parts (quick-menu/*.vue).
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  type ComponentPublicInstance,
} from 'vue'
import { useI18n } from '@/i18n/typed'
import { Gamepad2, LayoutGrid, Monitor, Play, Power, Sparkles } from '@lucide/vue'
import { Kbd, KbdTone } from '@/design-system/components/kbd'
import { Button, ButtonEmphasis, ButtonSize, ButtonTone } from '@/design-system/components/button'
import { ButtonBar, ButtonBarForm, ButtonHint } from '@/design-system/components/buttonbar'
import { ListItem, ListItemTrail } from '@/design-system/components/list'
import {
  QM_RESUME_WIDE,
  QuickMenu as Panel,
  QuickMenuBase,
  QuickMenuBody,
  QuickMenuForm,
  QuickMenuPages,
  QuickMenuTop,
  type QmPagesLayout,
} from '@/design-system/components/quick-menu'
import { SpeedSlider } from '@/design-system/components/slider'
import { ToolTile, ToolTiles, ToolTilesColumns } from '@/design-system/components/tool-tiles'
import TvGlyph from '@/components/shell/TvGlyph.vue'

import {
  AUTO_SLOT,
  emu,
  type CustomScreen,
  type GameInfo,
  type ScreenLayoutId,
  type ScreenStatus,
  type Speed,
} from '@/emu'
import TouchEditor from '@/components/touch/TouchEditor.vue'
import { NO_INSET, type InsetPx } from '@/components/game/inset'
import { flow } from '@/components/game/gameFlow'
import { slotCount } from '@/components/details/gameSaves'

import { useNavScope } from '@/nav'
import { inputMode } from '@/lib/inputMode'
import { createToasts, provideToasts, useErrorSink, useToasts } from '@/composables/useToasts'
import { uiMode } from '@/composables/useUiMode'
import { useDeviceLayout } from '@/composables/useDeviceLayout'
import AllSlots from './AllSlots.vue'
import BaseSaves from './BaseSaves.vue'
import CheatsGamePage from './CheatsGamePage.vue'
import MenuSnackbars from './MenuSnackbars.vue'
import RestartConfirm from './RestartConfirm.vue'
import ScreensGamePage from './ScreensGamePage.vue'
import ScrubBar from './ScrubBar.vue'
import SlotStripChoice from './SlotStripChoice.vue'
import SlowBanner from './SlowBanner.vue'
import { backKeyLabel, menuHints } from './hints'
import { MenuInset } from './panel'
import { freeSlot, stripSlots } from './slots'
import { FAST_STOPS, SLOW_STOPS, speedStop, stopOf, stopSpeed } from './speedStops'
import { menuTools, ToolId, type Tool } from './tools'
import { useControllerShortcuts } from './useControllerShortcuts'
import { useMenuInset } from './useMenuInset'
import { useMenuSettings } from './useMenuSettings'
import { PAGES_IN, travelStyle } from '@/lib/motion'
import { outsideTap } from './outsideTap'
import { useQuickMenuNavigation } from './useQuickMenuNavigation'
import { useQuickSlots } from './useQuickSlots'
import { useSavedSnackbar } from './useSavedSnackbar'
import { FocusMark, QuickMenuView, openerMark } from './view'

const props = defineProps<{
  game: GameInfo
  speed: Speed
  /** The slot the controller shortcuts save to and load from: selected when the menu opens. */
  currentSlot: number
  /** A quick save was loaded in this game and can be undone (`saves.undo`): the slot, else null. */
  undoLoadSlot: number | null
  /** That load was the start's and its line has been seen (#257): the base no longer offers its
   * «Annulla» on the first level, «Tutti gli slot» keeps it. */
  loadLineSeen?: boolean
  muted: boolean
  fullscreen: boolean
  /** The open game's screens (NDS, 3DS: swap, the lid, the layout); null until known. */
  screens: ScreenStatus | null
  /** The seconds the rewind holds now (0: off or nothing yet): «Riavvolgi»'s length. */
  rewindSeconds: number
}>()
const emit = defineEmits<{
  resume: []
  speed: [Speed]
  save: [number]
  /** «Rendi rapido»: this slot becomes the quick slot. */
  quickSlot: [number]
  load: [number]
  undoLoad: []
  reset: []
  close: []
  mute: [boolean]
  fullscreen: []
  screenshot: []
  /** Kept for App.vue: the menu no longer offers the key table (package). */
  keyTable: []
  /** The edges the menu keeps clear of the game, CSS px: the sheet under it, the side panel
   * beside it; the game is fitted in the rest. */
  inset: [InsetPx]
  /** C06 over the game: where the layout being edited puts the screens (`null`: closed). */
  placement: [CustomScreen[] | null]
  swapScreens: []
  toggleLid: []
  layout: [ScreenLayoutId]
  /** «Riavvolgi»: show the game this many seconds back (0: as it paused). */
  scrub: [number]
}>()

const { t } = useI18n()
const failWith = useErrorSink()
/** The menu's outcomes show inside it (MenuSnackbars): its pages' toasts go to its own list. */
const appToasts = useToasts()
const menuToasts = createToasts()
provideToasts(menuToasts)
const outcomes = ref<InstanceType<typeof MenuSnackbars> | null>(null)

// ---- State ----
/** The panel's element (the DS QuickMenu's root) or an editor's wrapper. */
const root = ref<HTMLElement | null>(null)
/** The nav scope: the whole layer, so the outcomes drawn over the panel's edge (`gameRoom`) are in
 * the d-pad's reach; an editor, with no layer, is its own. */
const layerEl = ref<HTMLElement | null>(null)
const scopeRoot = computed(() => layerEl.value ?? root.value)
/** The panel itself, to scroll its level to the top after a save. */
let panel: { toStart?: () => void } | null = null
function bindRoot(el: Element | ComponentPublicInstance | null) {
  const node = el && '$el' in el ? (el.$el as unknown) : el
  root.value = node instanceof HTMLElement ? node : null
  panel = el && '$el' in el ? (el as { toStart?: () => void }) : null
}
const { schema, value: setting, start: loadSettings } = useMenuSettings(failWith)

const {
  slots,
  chosen,
  load: loadSlots,
  pick,
  save,
  loadChosen,
  saving,
  savedSlot,
  undoSave,
} = useQuickSlots({
  count: () => slotCount(setting('saves.slots')),
  initial: props.currentSlot,
  onSave: slot => emit('save', slot),
  onLoad: slot => emit('load', slot),
  onError: failWith,
})
/** A save made here says so with its «Annulla» (frame a06-237). */
useSavedSnackbar({
  text: () => (savedSlot.value === null ? undefined : t('qm.saved', { slot: savedSlot.value })),
  notify: menuToasts.notify,
  label: () => t('qm.undoSave'),
  name: () => t('qm.undoSaveRow'),
  undo: () => void undoSave(),
  game: () => props.game.id,
})
// The slot just saved climbs to the top of «Tutti gli slot», and the body with it (DS.md).
watch(savedSlot, slot => {
  if (slot !== null) panel?.toStart?.()
})
const { combos, modifier, load: loadShortcuts } = useControllerShortcuts(failWith)

// ---- Layout: the phone's sheet, the side panel everywhere else ----
const layout = useDeviceLayout()
const phone = computed(() => layout.device.value === 'phone')
/** The phone held upright: the sheet; on its side, the side panel. */
const sheet = layout.phone
const landscape = computed(() => phone.value && !sheet.value)
const tv = computed(() => uiMode.tv && !phone.value)
const expanded = ref(false)
const { view, direction, open, back, focusChosenSlot, focusPage } = useQuickMenuNavigation(root, {
  resume: () => emit('resume'),
  home: () => void loadSlots(),
})
const home = computed(() => view.value === QuickMenuView.Home)

/** The quick menu action the core has not answered yet («Carica», «Annulla», «Riavvia»). */
const menuAction = computed(() => flow.menuAction)
const touchEditorShown = computed(() => view.value === QuickMenuView.TouchEditor)
/** «Riavvia» asks first, in a Dialog over the menu. */
const restartAsk = ref(false)

const form = computed(() => (sheet.value ? QuickMenuForm.Sheet : QuickMenuForm.Drawer))
const layer = computed(() =>
  sheet.value ? 'fixed inset-0 z-menu flex flex-col justify-end' : 'fixed inset-0 z-menu',
)
const panelStyle = computed(() => travelStyle(direction.value))
/** The game's room around the panel, where the outcomes show (SCHERMATE «06»: over the sheet's
 * edge); none on the grown sheet, which leaves no room: they stay inside it (a06-242). */
const gameRoom = ref<HTMLElement | null>(null)
const outcomesOver = computed(() => !!gameRoom.value && !(sheet.value && expanded.value))
// Grown, the sheet leaves no game to fit: the game keeps the place it had (no report).
const insetKind = computed<MenuInset>(() =>
  touchEditorShown.value || (sheet.value && expanded.value)
    ? MenuInset.Own
    : sheet.value
      ? MenuInset.Sheet
      : MenuInset.Side,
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

// ---- The top ----
const TITLES: Partial<Record<QuickMenuView, () => string>> = {
  [QuickMenuView.Slots]: () => t('qm.allSlots'),
  [QuickMenuView.Screens]: () => t('qm.row.screens.name'),
  [QuickMenuView.Cheats]: () => t('qm.cheatsTitle'),
  [QuickMenuView.Rewind]: () => t('qm.verb.rewind'),
}
const title = computed(() => TITLES[view.value]?.() ?? props.game.title)

// ---- The pages ----
const dualScreen = computed(() => props.game.consoleId === 'nds' || props.game.consoleId === '3ds')
/** Whether the game's emulator takes cheats (the 3DS's does not), and how many are on. */
const cheatsSupported = ref(false)
const cheatsOn = ref(0)
async function loadCheats() {
  const id = props.game.id
  try {
    const got = await emu.cheats.get(id)
    if (props.game.id !== id) return
    cheatsSupported.value = got.supported
    cheatsOn.value = got.cheats.filter(c => c.enabled).length
  } catch (e) {
    if (props.game.id === id) failWith(e)
  }
}
/** The phone, upright and on its side: one row of vertical cards; the side panel: rows. */
const pagesLayout = computed<QmPagesLayout>(() => (phone.value ? 'row' : 'list'))
const cheatsLine = computed(() =>
  cheatsOn.value ? t('qm.cheatsOn', { n: cheatsOn.value }, cheatsOn.value) : undefined,
)

// ---- «Riavvolgi» (#381, D1) ----
const scrubBack = ref(0)
const scrubShown = computed(
  () => setting('speed.rew') === true && props.rewindSeconds >= 1 && !props.game.stateLoadBlock,
)

// ---- Tools ----
const tools = computed(() =>
  menuTools({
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
      restartAsk.value = true
      return
    case ToolId.SwapScreens:
      return emit('swapScreens')
    case ToolId.CloseLid:
      return emit('toggleLid')
  }
}

// ---- Speed: the SpeedSlider's eight stops ----
const speedModel = computed({
  get: () => speedStop(props.speed),
  set: v => emit('speed', stopSpeed(v)),
})
const stops = computed(() => {
  const max = t('qm.speedMax')
  return {
    slow: SLOW_STOPS.map(v => stopOf(v, max)),
    normal: stopOf('1', max),
    fast: FAST_STOPS.map(v => stopOf(v, max)),
  }
})

// ---- Quick saves ----
/** The free slot the menu opened with: one saved into is not replaced until the next opening. */
const openingFree = ref<number | null | undefined>(undefined)
const free = computed(() => freeSlot(slots.value, chosen.value, openingFree.value))
const strip = computed(() => stripSlots(slots.value, chosen.value, props.currentSlot, free.value))
const chosenInfo = computed(() => slots.value.find(s => s.slot === chosen.value))
/** A load that can be undone (`saves.undo` on): its slot, else null. The start's load only until
 * its first menu closes (#257), except on «Tutti gli slot». */
const undoableLoad = computed(() => {
  if (setting('saves.undo') === false || props.undoLoadSlot === null) return null
  return props.loadLineSeen && view.value !== QuickMenuView.Slots ? null : props.undoLoadSlot
})
/** The keys inside Carica and Salva: the input in use's, never on the phone. */
const hints = computed(() =>
  phone.value ? {} : menuHints(inputMode.value, combos.value, modifier.value),
)
const autoEvery = computed(() => {
  const v = setting('saves.autoq')
  return typeof v === 'string' && v !== 'never' ? v : null
})
const showsSaves = computed(() => home.value || view.value === QuickMenuView.Slots)
/** The key after «Riprendi il gioco»: Esc with the keyboard, Home in TV. */
/** An inner page on the desktop: the key that goes back, under «Riprendi il gioco» (a06-103). */
const backKey = computed(() =>
  home.value || phone.value || tv.value ? null : backKeyLabel(inputMode.value),
)
// Where Esc goes back (that line), it does not resume: «Riprendi» draws no key.
const resumeKey = computed(() => {
  if (tv.value) return t('flow.hintHome')
  return home.value && inputMode.value === 'keyboard' ? t('flow.hintEsc') : null
})

/** The strip's «Tutti gli slot» cell, focused again on the way back. */
const ALL_SLOTS_CELL = 'all-slots'

// ---- The focus where the hand expects it when what held it goes ----
/** `then` runs once the DOM is updated, if the focus is on no control of the menu any more (the
 * control under it was removed) or on the back arrow of a page whose list came late. */
function whenFocusLost(then: () => void) {
  void nextTick(() => {
    const at = document.activeElement
    const lost = !at || at === document.body || !scopeRoot.value?.contains(at)
    if (lost || at?.hasAttribute(FocusMark.Back)) then()
  })
}
/** A page's list came: the focus goes to its first control, from where it waited for it (the back
 * arrow, or «Riprendi»: TV draws no arrow, a06-104). */
function pageLoaded() {
  void nextTick(() => {
    const at = document.activeElement
    const waiting = at?.hasAttribute(FocusMark.Back) || at?.hasAttribute(FocusMark.Resume)
    if (waiting || !at || at === document.body || !scopeRoot.value?.contains(at)) focusPage()
  })
}
const focusMarked = (mark: string) => () =>
  root.value?.querySelector<HTMLElement>(`[${mark}]`)?.focus()
// «Annulla» of a load gives its place back to Carica; «Rendi rapido» goes once the slot is quick.
watch(undoableLoad, (now, before) => {
  if (before !== null && now === null) whenFocusLost(focusMarked(FocusMark.Load))
})
watch(
  () => props.currentSlot,
  () => whenFocusLost(focusMarked(FocusMark.ChosenSlot)),
)
/** A slot chosen; in TV, A on a full one takes the focus to Carica (a06-205). */
function pickSlot(slot: number) {
  pick(slot)
  const full = slots.value.some(s => s.slot === slot && s.savedAt !== null)
  if (tv.value && full) void nextTick(focusMarked(FocusMark.Load))
}

// ---- Controller: B back; X is «Annulla» (DS.md §3, frame a06-008): the Snackbar's shown (a save,
// a change of the picture), else the load's in the base, only where the base shows it ----
const loadUndoShown = computed(() => showsSaves.value && undoableLoad.value !== null)
const undoKeyShown = computed(() => loadUndoShown.value || (outcomes.value?.acting() ?? false))
function own(action: string) {
  // TV (a06-217): ↓ from «Riprendi», the last control, goes round to «Chiudi il gioco».
  if (action === 'down' && tv.value && home.value) {
    if (!document.activeElement?.hasAttribute(FocusMark.Resume)) return false
    root.value?.querySelector<HTMLElement>('[data-qm-close]')?.focus()
    return true
  }
  if (action !== 'more') return false
  if (outcomes.value?.act()) return true
  if (!loadUndoShown.value) return false
  emit('undoLoad')
  return true
}
useNavScope(scopeRoot, { back, own, autofocus: true })

onMounted(async () => {
  void loadCheats()
  await loadSettings()
  await loadSlots()
  openingFree.value = freeSlot(slots.value, AUTO_SLOT)
  void focusChosenSlot()
  await loadShortcuts()
})
onBeforeUnmount(() => emit('inset', NO_INSET))
</script>

<template>
  <!-- C06 over the game at its real size; the menu's scope stays its parent. Back leads to the
       level that opened it. -->
  <div v-if="touchEditorShown" :ref="bindRoot" class="contents">
    <TouchEditor
      :console="game.consoleId"
      live
      @close="back"
      @inset="px => emit('inset', px)"
      @placement="s => emit('placement', s)"
    />
  </div>

  <!-- The layer takes every press over the game; on the phone a tap outside the panel resumes. -->
  <div v-else ref="layerEl" :class="layer" @pointerdown="tapOutside.down" @click="tapOutside.click">
    <!-- Lets the taps through to the layer (a tap outside resumes). -->
    <div
      ref="gameRoom"
      data-qm-game-room
      :class="
        sheet
          ? 'pointer-events-none relative min-h-0 flex-1'
          : 'pointer-events-none absolute inset-y-0 right-(--qm-drawer-w) left-0 z-overlay'
      "
    />
    <Panel
      :ref="bindRoot"
      v-model:expanded="expanded"
      :form="form"
      :label="home ? undefined : t('qm.levelName', { title })"
      :class="PAGES_IN"
      :style="panelStyle"
      @dismiss="emit('resume')"
    >
      <QuickMenuTop :key="view" :title="title" :back="!home" @back="back">
        <template v-if="home" #actions>
          <Button
            data-qm-close
            :size="ButtonSize.Small"
            :tone="ButtonTone.DangerInk"
            :icon="Power"
            :aria-label="sheet ? t('qm.close') : undefined"
            @click="emit('close')"
            >{{ sheet ? t('qm.closeShort') : t('qm.close') }}</Button
          >
        </template>
      </QuickMenuTop>

      <QuickMenuBody :key="view">
        <template v-if="home">
          <SlowBanner v-if="flow.slow" :phone="phone" />
          <QuickMenuPages :label="t('qm.pages')" :layout="pagesLayout">
            <ListItem
              v-if="phone"
              as="button"
              v-bind="openerMark(QuickMenuView.Slots)"
              :icon="LayoutGrid"
              :title="t('qm.allSlots')"
              :trail="ListItemTrail.Page"
              @click="open(QuickMenuView.Slots, $event)"
            />
            <ListItem
              as="button"
              v-bind="openerMark(QuickMenuView.Screens)"
              :icon="Monitor"
              :title="t('qm.row.screens.name')"
              :trail="ListItemTrail.Page"
              @click="open(QuickMenuView.Screens, $event)"
            />
            <ListItem
              v-if="cheatsSupported"
              as="button"
              v-bind="openerMark(QuickMenuView.Cheats)"
              :icon="Sparkles"
              :title="t('qm.cheatsTitle')"
              :value="phone ? undefined : cheatsLine"
              :sub="phone ? cheatsLine : undefined"
              :trail="ListItemTrail.Page"
              @click="open(QuickMenuView.Cheats, $event)"
            />
            <ListItem
              v-if="phone"
              as="button"
              v-bind="openerMark(QuickMenuView.TouchEditor)"
              :icon="Gamepad2"
              :title="t('qm.touchControls')"
              :aria-label="t('qm.touchControlsName')"
              :trail="ListItemTrail.Page"
              @click="open(QuickMenuView.TouchEditor, $event)"
            />
          </QuickMenuPages>
          <ToolTiles :columns="ToolTilesColumns.Row" :aria-label="t('qm.sec.tools')">
            <ToolTile
              v-for="tool in tools"
              :key="tool.id"
              v-bind="openerMark(tool.id)"
              :icon="tool.icon"
              :label="t(tool.short ?? tool.label)"
              :aria-label="t(tool.label)"
              :pressed="tool.pressed"
              :disabled="!tool.available"
              @click="runTool(tool, $event)"
            />
          </ToolTiles>
          <SpeedSlider
            v-if="!landscape"
            v-model="speedModel"
            :slow-stops="stops.slow"
            :normal="stops.normal"
            :fast-stops="stops.fast"
          />
        </template>

        <AllSlots
          v-else-if="view === QuickMenuView.Slots"
          :slots="slots"
          :chosen="chosen"
          :quick="currentSlot"
          :free="free"
          :auto-every="autoEvery"
          :compact="phone"
          @pick="pickSlot"
          @make-quick="emit('quickSlot', chosen)"
        />

        <ScreensGamePage
          v-else-if="view === QuickMenuView.Screens"
          :game="game"
          :schema="schema"
          :screens="screens"
          @layout="id => emit('layout', id)"
          @touch-edit="e => open(QuickMenuView.TouchEditor, e)"
        />

        <CheatsGamePage
          v-else-if="view === QuickMenuView.Cheats"
          :game-id="game.id"
          @count="n => (cheatsOn = n)"
          @loaded="pageLoaded"
        />

        <ScrubBar
          v-else-if="view === QuickMenuView.Rewind"
          v-model="scrubBack"
          v-bind="{ [FocusMark.SubInitial]: '' }"
          :seconds="rewindSeconds"
          @scrub="s => emit('scrub', s)"
        />
      </QuickMenuBody>

      <QuickMenuBase :row="landscape && home">
        <Teleport :to="gameRoom ?? 'body'" :disabled="!outcomesOver">
          <MenuSnackbars
            ref="outcomes"
            :toasts="menuToasts"
            :app="appToasts"
            :game="game.id"
            :tv="tv"
            :over="outcomesOver"
          />
        </Teleport>
        <SpeedSlider
          v-if="landscape && home"
          v-model="speedModel"
          :slow-stops="stops.slow"
          :normal="stops.normal"
          :fast-stops="stops.fast"
        />
        <SlotStripChoice
          v-if="!phone && home"
          :slots="strip"
          :chosen="chosen"
          :quick="currentSlot"
          @pick="pickSlot"
          @all="open(QuickMenuView.Slots, ALL_SLOTS_CELL)"
        />
        <!-- In TV Carica and Salva draw no keys (a06-008). -->
        <BaseSaves
          v-if="showsSaves"
          :chosen="chosen"
          :info="chosenInfo"
          :load-block="game.stateLoadBlock"
          :undo-load="undoableLoad"
          :phone="phone"
          :row="landscape && home"
          :saving="saving"
          :loading="menuAction === 'load'"
          :undoing="menuAction === 'undoLoad'"
          :hints="tv ? undefined : hints"
          @load="loadChosen"
          @save="save()"
          @undo-load="emit('undoLoad')"
        />
        <Button
          v-bind="{ [FocusMark.Resume]: '' }"
          data-nav-initial
          :emphasis="ButtonEmphasis.High"
          :icon="Play"
          :aria-label="landscape && home ? t('qm.resume') : undefined"
          :class="QM_RESUME_WIDE"
          @click="emit('resume')"
          >{{ landscape && home ? t('qm.resumeShort') : t('qm.resume')
          }}<Kbd v-if="resumeKey" :tone="KbdTone.OnAccent">{{ resumeKey }}</Kbd></Button
        >
        <ButtonBar
          v-if="backKey"
          :label="t('tv.hint.keys')"
          :form="ButtonBarForm.Row"
          class="justify-center"
        >
          <ButtonHint
            ><Kbd>{{ t(backKey) }}</Kbd
            ><span>{{ t('tv.hint.back') }}</span></ButtonHint
          >
        </ButtonBar>
        <ButtonBar v-if="tv && !restartAsk" :label="t('tv.hint.keys')">
          <ButtonHint
            ><TvGlyph action="confirm" /><span>{{ t('tv.hint.choose') }}</span></ButtonHint
          >
          <ButtonHint v-if="undoKeyShown"
            ><TvGlyph action="more" /><span>{{ t('qm.undoShort') }}</span></ButtonHint
          >
          <ButtonHint v-if="home"
            ><TvGlyph action="down" /><span>{{ t('qm.close') }}</span></ButtonHint
          >
          <ButtonHint v-else
            ><TvGlyph action="back" /><span>{{ t('tv.hint.back') }}</span></ButtonHint
          >
        </ButtonBar>
      </QuickMenuBase>
    </Panel>
    <!-- G11: the basic Dialog centred over the menu (SCHERMATE), the menu kept under it; «Annulla»
         gives the focus back to «Riavvia». -->
    <RestartConfirm
      v-if="restartAsk"
      :restarting="menuAction === 'restart'"
      :waiting="menuAction !== null && menuAction !== 'restart'"
      @cancel="restartAsk = false"
      @confirm="emit('reset')"
    />
  </div>
</template>
