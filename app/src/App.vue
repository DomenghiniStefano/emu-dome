<script setup lang="ts">
// The root: the first run, the shell, or the game being played, with the game flow's overlays
// and the toasts over all of them. The logic lives in the composables; this file composes.
import { computed, nextTick, onMounted, ref } from 'vue'
import { flow } from '@/components/game/gameFlow'
import { START, type Route } from '@/components/shell/route'
import { useDensity } from '@/composables/useDensity'
import { useInGame } from '@/composables/useInGame'
import { uiMode, useUiMode } from '@/composables/useUiMode'
import { coarsePointer, useDeviceLayout } from '@/composables/useDeviceLayout'
import { useClosing } from '@/components/closing/useClosing'
import { useCloudEvents } from '@/components/cloud/useCloudEvents'
import { useDropTarget } from '@/components/library/useDropTarget'
import { useFirstRun } from '@/components/first-run/useFirstRun'
import { useGameKeys } from '@/components/game/useGameKeys'
import { useInputDisplay } from '@/components/input-display/useInputDisplay'
import { useKeyTable } from '@/components/key-table/useKeyTable'
import { useKeyTableGroups } from '@/components/key-table/useKeyTableGroups'
import { useGameLaunch } from '@/components/game/useGameLaunch'
import { useGameSession } from '@/components/game/useGameSession'
import { useScreenStatus } from '@/components/game/useScreenStatus'
import { stylusActive } from '@/components/game/screenTouch'
import { useScreenTouch } from '@/components/game/useScreenTouch'
import { useStickCursor } from '@/components/game/useStickCursor'
import { useMouseTilt } from '@/components/game/useMouseTilt'
import { useShellEvents } from '@/components/shell/useShellEvents'
import { provideShellArea } from '@/components/shell/useShellArea'
import { startStreamerMode } from '@/composables/useStreamerMode'
import { createToasts, provideToasts } from '@/composables/useToasts'
import { createCoverRequest } from '@/components/cover/useCoverRequest'
import CoverCropDialog from '@/components/cover/CoverCropDialog.vue'
import { report, setErrorSink, settle } from '@/lib/errors'
import { hideSplash } from '@/lib/splash'
import { gamepadName, speedLabel } from '@/i18n/labels'
import { shownSpeed } from '@/components/game/session'
import { useVideoMode } from '@/components/game/useVideoMode'
import AppShell from '@/components/shell/AppShell.vue'
import ClosingOverlay from '@/components/closing/ClosingOverlay.vue'
import CloudFlowOverlays from '@/components/cloud/CloudFlowOverlays.vue'
import CloudFolderDialog from '@/components/cloud/CloudFolderDialog.vue'
import { cloud } from '@/components/cloud/cloudState'
import FirstRun from '@/components/first-run/FirstRun.vue'
import GameCanvas from '@/components/game/GameCanvas.vue'
import GameFlowOverlays from '@/components/game/GameFlowOverlays.vue'
import GameSurround from '@/components/game/GameSurround.vue'
import InputDisplay from '@/components/input-display/InputDisplay.vue'
import KeyTable from '@/components/key-table/KeyTable.vue'
import ToolbarLayer from '@/components/toolbar/ToolbarLayer.vue'
import LibraryDropTarget from '@/components/library/LibraryDropTarget.vue'
import QuickMenu from '@/components/quick-menu/QuickMenu.vue'
import { PANEL_ENTER, PANEL_HIDDEN, PANEL_LEAVE, inertWhileLeaving } from '@/lib/motion'
import SearchPalette from '@/components/search/SearchPalette.vue'
import ToastStack from '@/components/toasts/ToastStack.vue'
import NoticeBanners from '@/components/notifications/NoticeBanners.vue'
import TouchLayer from '@/components/touch/TouchLayer.vue'
import TvModeDialog from '@/components/tv-mode/TvModeDialog.vue'
import GameHud from '@/components/game/GameHud.vue'
import LidClosedDialog from '@/components/game/LidClosedDialog.vue'
import StickCursorRing from '@/components/game/StickCursorRing.vue'

// The toasts: provided to every screen (useToasts / useErrorSink) and the sink of lib/errors.ts
// from the start, so a failure before the stack is mounted waits in the list instead of being lost.
const toast = createToasts()
provideToasts(toast)
setErrorSink(toast.failWith)
// The phone's shell reports the room its sections get; the Drive pushes sit in it (#142).
provideShellArea()
const { firstRun, decide: decideFirstRun, finish: finishFirstRun } = useFirstRun(toast)
const { videoMode, nativeAvailable, load: loadVideoMode, setVideoMode } = useVideoMode(toast)
// «Usa come copertina» on the screenshot toast (#85): kept until the quick menu is open or the
// game has closed, so «Adatta la copertina» never covers the game being played.
const coverRequest = createCoverRequest()
const session = useGameSession(toast, coverRequest.ask)
const { game, menuOpen, paused, stats, showFps, speed, settings, videoInset } = session
const launch = useGameLaunch(session, toast)
const drop = useDropTarget(game, toast)
const events = useShellEvents(session, toast, drop.listen)
const closing = useClosing(toast)
// Google Drive sync (#31): the status, the transfers, G04 and G05 (CloudFlowOverlays).
const cloudEvents = useCloudEvents(session)
// NDS / 3DS: the layout shown, swapped, the lid (quick menu, G15).
const screens = useScreenStatus(toast)

// Where the shell is (components/shell/route.ts): kept while a game is open, so closing it comes
// back here (a game opened from its details comes back to them).
const route = ref<Route>(START)
// Games with a touch screen (NDS, 3DS: what Rust's screen status says): the mouse or a finger on
// the bottom screen is the stylus (no menu open).
useScreenTouch(
  () =>
    stylusActive({
      game: !!game.value,
      screens: screens.status.value,
      menuOpen: menuOpen.value,
    }),
  videoMode,
  () => videoInset.value,
)
// `pad.pointer` = right_stick: Rust places the stylus (DS), told the area the screens are in; the
// interface draws its ring. Not under a menu, which has the controller.
const stickCursor = useStickCursor(
  () =>
    stylusActive({
      game: !!game.value,
      screens: screens.status.value,
      menuOpen: menuOpen.value,
    }),
  videoMode,
  () => videoInset.value,
)
// `pad.gyro` = mouse: the mouse's movement over the game is the tilt, while no menu is open.
useMouseTilt(() => !!game.value && !menuOpen.value && settings.value.mouseTilt)
// The phone, upright or on its side (#29), sets the touch density for the whole interface.
const layout = useDeviceLayout()
useDensity(layout.touchDensity)
// Touch screen: on-screen buttons while playing, and E14 (components/touch, #29). Always on the
// phone, even where its WebView does not report the touch screen as the main pointer.
const touch = computed(() => coarsePointer() || layout.device.value === 'phone')
// The touch controls on screen (TouchLayer's `shown`): their menu key shows the speed, the HUD
// only announces it.
const touchControls = ref(false)
const speedText = computed(() => {
  const s = shownSpeed(session.turboHeld.value, speed.value, settings.value.ffSpeed, stats.value)
  return s ? speedLabel(s) : undefined
})
// Dialogs over a running game are solid (tokens/colors.css).
useInGame(computed(() => !!game.value))
// TV mode (#30): `general.ui`, or at Automatica the answer to the TV question (TvModeDialog).
useUiMode(session.fullscreen, layout.device)
startStreamerMode()
// G12: the key table over the game, on a computer (a touch screen and the phone have the touch
// controls instead). F10 shows and hides it.
const keyTable = useKeyTable(session, () => !touch.value)
const keyTableGroups = useKeyTableGroups(game, keyTable.visible, () => uiMode.pad)
/** The quick menu's «Tutti i tasti»: the game goes on with the table on screen. */
function showKeyTable() {
  keyTable.show()
  report(session.setMenu(false))
}
// The input display over the game (#242), also on a computer only. F8 shows and hides it.
const inputDisplay = useInputDisplay(session, () => !touch.value)
const keys = useGameKeys(session, {
  toggleKeyTable: keyTable.toggle,
  toggleInputDisplay: inputDisplay.toggle,
})

// Startup: the keys and the backend's events first, so the controller works whatever fails
// after; each step on its own, a failed one reported (lib/errors.ts) and the next still run.
// The game given at startup waits for the video mode and the events it needs. The startup splash
// (index.html, #101) fades out once the first run or the shell is decided and rendered, before
// the startup game, which shows its own starting scene.
onMounted(async () => {
  keys.listen()
  session.watchStats()
  await Promise.all([
    settle(events.listen()),
    settle(closing.listen()),
    settle(cloudEvents.listen()),
    settle(screens.listen()),
    // Android's «Open with» while the app runs.
    settle(launch.listenArrivedGames()),
    settle(decideFirstRun()),
    settle(loadVideoMode()),
    settle(session.loadDeviceState()),
  ])
  await nextTick()
  hideSplash()
  await settle(launch.openStartupGame())
})
</script>

<template>
  <!-- No game, first start on this device: the first run. -->
  <FirstRun v-if="!game && firstRun" @done="finishFirstRun" />

  <!-- No game: the shell (rail, sections). A game that cannot start is G02's dialog. -->
  <AppShell
    v-else-if="!game && firstRun === false"
    v-model="route"
    @open-game="launch.openLibraryGame"
  />

  <!-- In game: no interface, except discreet indicators and the quick menu. -->
  <template v-else-if="game">
    <GameSurround
      :mode="videoMode"
      :game-size="session.gameSize.value"
      :inset="videoInset"
      :game="session.playingGame.value"
    />
    <GameCanvas
      v-if="videoMode === 'webview'"
      :inset="videoInset"
      :colour-blind="settings.colourBlind"
      :smoothing="settings.smoothing"
      surround
    />
    <GameHud
      :speed="speedText"
      :paused="paused && !menuOpen"
      :rewinding="session.rewinding.value && !menuOpen"
      :fps="showFps && stats ? stats.emuFps : null"
      :stats="stats"
      :menu-open="menuOpen"
      :menu-away="flow.resumeAsk || flow.ending"
      :mode="videoMode"
      :inset="videoInset"
      :touch-controls="touchControls"
      :game-size="session.gameSize.value"
      :game-id="game.id"
      @overlay="open => report(session.setOverlay(open))"
      @menu="report(session.setMenu(true))"
    />
    <LidClosedDialog
      v-if="screens.shown.value?.lidClosed && !menuOpen && !flow.ending"
      @open="screens.toggleLid"
      @overlay="open => report(session.setOverlay(open))"
    />
    <StickCursorRing :cursor="stickCursor.cursor.value" />
    <TouchLayer
      v-if="touch"
      :key="session.launches.value"
      :console="game.consoleId"
      :menu-open="menuOpen"
      @menu="session.setMenu(true)"
      @placement="s => session.setPlacement('layer', s)"
      @inset="session.setInset"
      :speed="speedText"
      @shown="on => (touchControls = on)"
      @paused="p => (session.paused.value = p)"
    />
    <KeyTable
      v-if="keyTable.visible.value && !flow.ending"
      :title="keyTableGroups.title.value"
      :groups="keyTableGroups.groups.value"
      :placement="keyTable.placement.value"
      @place="keyTable.place"
      @hide="keyTable.hide"
    />
    <InputDisplay
      v-if="inputDisplay.visible.value && !flow.ending"
      :console="game.consoleId"
      :state="inputDisplay.state.value"
      :placement="inputDisplay.placement.value"
      @place="inputDisplay.place"
      @hide="inputDisplay.hide"
    />
    <!-- The toolbar (#245): the panels' toggles and the game's tools, on a computer only. -->
    <ToolbarLayer
      v-if="!touch && !flow.ending"
      :key="session.launches.value"
      :session="session"
      :screens="screens"
      :key-table="keyTable"
      :input-display="inputDisplay"
    />
    <!-- The quick menu comes in from its edge (the sheet from the bottom, the side panel from the
         right) and leaves the same way, quicker (lib/motion.ts); while it leaves it takes no press
         and no focus. -->
    <Transition
      :enter-active-class="PANEL_ENTER"
      :leave-active-class="PANEL_LEAVE"
      :enter-from-class="PANEL_HIDDEN"
      :leave-to-class="PANEL_HIDDEN"
      @before-leave="inertWhileLeaving"
    >
      <QuickMenu
        v-if="menuOpen && !flow.ending"
        :game="game"
        :speed="speed"
        :video-mode="videoMode"
        :native-available="nativeAvailable"
        :controller="uiMode.pad ? gamepadName(uiMode.pad) : null"
        :current-slot="session.comboSlot.value"
        :undo-load-slot="settings.undoAllowed ? session.undoLoadSlot.value : null"
        :undo-load-resumed="session.undoLoadResumed.value"
        :load-line-seen="session.loadLineSeen.value"
        :muted="session.muted.value"
        :fullscreen="session.fullscreen.value"
        :screens="screens.shown.value"
        :rewind-seconds="stats?.rewindSeconds ?? 0"
        :play-inset="videoInset"
        @video-mode="setVideoMode"
        @resume="session.setMenu(false)"
        @speed="session.setSpeed"
        @save="session.save"
        @quick-slot="session.setQuickSlot"
        @scrub="session.scrub"
        @load="session.loadFromMenu"
        @undo-load="session.undoLoad"
        @reset="session.restart"
        @close="session.requestClose"
        @mute="session.setMuted"
        @fullscreen="session.toggleFullscreen"
        @key-table="showKeyTable"
        @screenshot="session.screenshot"
        @inset="session.setInset"
        @placement="s => session.setPlacement('editor', s)"
        @swap-screens="screens.swap"
        @toggle-lid="screens.toggleLid"
        @layout="screens.setLayout"
        @fps="session.toggleFps"
        @next-layout="screens.nextLayout"
        @open-game="launch.switchToLibraryGame"
      />
    </Transition>
  </template>

  <LibraryDropTarget v-if="drop.dragOver.value && !game" />

  <!-- The search everywhere (X01): over the shell or the quick menu, whichever is its host. -->
  <SearchPalette />

  <!-- «Adatta la copertina» for a screenshot taken in game: over the quick menu, or after the
       game has closed. -->
  <CoverCropDialog
    v-if="coverRequest.pending.value && (game ? menuOpen && !flow.ending : !firstRun)"
    :key="coverRequest.pending.value.name"
    :request="coverRequest.pending.value"
    @close="coverRequest.clear"
  />

  <GameFlowOverlays
    :game="game"
    @start-error-close="flow.startError = null"
    @resume="launch.answerResume"
    @crash-copy="launch.crashCopy"
    @crash-library="launch.crashToLibrary"
    @crash-resume="launch.crashResume"
    @broken-use="launch.useLatestBackup"
    @broken-play="launch.playWithoutSave"
    @broken-close="launch.closeBroken"
    @broken-folder="launch.openBrokenFolder"
    @close-answer="session.answerClose"
  />

  <!-- Google Drive sync (#31): G05, G04 outside the game (the saves going up: the top bar's sign). -->
  <CloudFlowOverlays v-if="game || firstRun === false" :in-game="!!game" />
  <!-- The Drive folder question after a sign-in (the Cloud section or the first run's Drive row);
       the sync waits for its answer. -->
  <CloudFolderDialog v-if="!game && cloud.status?.chooseFolder" />
  <!-- The TV question (#30): a controller connected / the last one gone; not over the first run,
       nor while a game closes. -->
  <TvModeDialog
    v-if="uiMode.ask && (game || firstRun === false) && !flow.ending"
    :key="uiMode.ask"
    :ask="uiMode.ask"
    :in-game="!!game"
    :menu-open="menuOpen"
  />

  <!-- Closing with a game open: saving, saved, or the question when it does not end well. -->
  <ClosingOverlay
    :view="closing.view.value"
    @wait="closing.wait"
    @close-anyway="closing.closeAnyway"
  />

  <ToastStack :game="game?.id ?? null" />
  <!-- In game: one line, no actions (the shell has its own, with the jumps). -->
  <NoticeBanners v-if="game" in-game />
</template>
