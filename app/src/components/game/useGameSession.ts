// The game being played: its state (gameState.ts) and what the quick menu and the keys do to it.
// The controller combos and the core's events are useGameEvents', how a game ends (G14, E11)
// useGameEnding's; this file puts them together as one session. Opening a game is
// useGameLaunch's.
import { ref, watch } from 'vue'
import { emu, type CustomScreen, type GameInfo, type LibraryGame, type Speed } from '@/emu'
import { flow, gameStarted } from './gameFlow'
import { report } from '@/lib/errors'
import { loadKeymap } from '@/lib/keymap'
import { afterRefusal, effectivePlacement, phoneSend, type PhoneView } from './placement'
import { insetShares, NO_INSET, sameInset, type InsetPx } from './inset'
import { createGameState } from './gameState'
import { asksResume, type StartedBy } from './resume'
import { useGameEnding } from './useGameEnding'
import { useGameEvents } from './useGameEvents'
import { useGameSettings } from './useGameSettings'
import type { Toasts } from '@/composables/useToasts'
import type { CoverRequest } from '@/components/cover/useCoverRequest'

/** `useAsCover`: the screenshot toast's «Usa come copertina» (Trello #85, App.vue's request). */
export function useGameSession(toasts: Toasts, useAsCover?: (r: CoverRequest) => void) {
  const state = createGameState()
  const {
    game,
    playingGame,
    menuOpen,
    overlayOpen,
    paused,
    speed,
    comboSlot,
    undoLoadSlot,
    muted,
    fullscreen,
    videoInset,
  } = state
  const { settings, load: loadSettings, concerns: settingsConcern } = useGameSettings(game, toasts)
  const ending = useGameEnding(state)
  const events = useGameEvents(state, settings, toasts, {
    setMenu,
    stopped: ending.stopped,
    useAsCover,
  })

  // While the menu is open, Rust sends the controllers to the menu (emu://nav), not to the game.
  watch(menuOpen, open => report(emu.setMenuOpen(open)))
  // The keyboard's keys follow the open game's settings, or «Tutti i giochi» without one.
  watch(
    () => game.value !== null,
    inGame => void loadKeymap(inGame),
  )

  /** Whether fullscreen is on and the current slot, as Rust has them at startup. */
  async function loadDeviceState() {
    fullscreen.value = await emu.isFullscreen()
    comboSlot.value = await emu.controls.currentSlot()
  }

  /** Goes up at every launch (`begin`): a consumer that has sent something per game sends it again. */
  const launches = ref(0)

  /** The phone's placement of the screens (Trello #134): the touch layer's saved one and the
   * editor's while it is open; the editor's wins. It goes to Rust with the inset it is fitted in
   * (`setInset`): what one change sets (TouchLayer and TouchEditor send the placement, then its
   * inset) is sent once that change is done, as one call, and only what Rust does not hold yet. */
  let layerPlacement: CustomScreen[] = []
  let editorPlacement: CustomScreen[] | null = null
  let wantedShares = insetShares(NO_INSET, 1, 1)
  let sent: PhoneView = { placement: [], inset: wantedShares }
  /** The placement Rust refused as invalid last: not sent again (its inset still is). */
  let refused: CustomScreen[] | null = null
  let queued = false
  function setPlacement(from: 'layer' | 'editor', screens: CustomScreen[] | null) {
    if (from === 'layer') layerPlacement = screens ?? []
    else editorPlacement = screens
    queueView()
  }
  function queueView() {
    if (queued) return
    queued = true
    queueMicrotask(sendView)
  }
  function sendView() {
    queued = false
    const next: PhoneView = {
      placement: effectivePlacement(layerPlacement, editorPlacement),
      inset: wantedShares,
    }
    const kind = phoneSend(sent, next, refused)
    if (!kind) return
    const before = sent
    sent = next
    const call =
      kind === 'pair'
        ? emu.screens.setPhone(next.placement, next.inset)
        : emu.setVideoInset(next.inset)
    // Refused: what Rust holds now (afterRefusal), unless something newer was sent meanwhile or a
    // new game started.
    report(
      call.catch((e: unknown) => {
        if (sent === next) ({ sent, refused } = afterRefusal(before, next, e))
        throw e
      }),
    )
  }

  /** A new game is about to open: what the last one left (its load's undo, a load pending) goes
   * now, before the core runs, so the new session's own first events (the start's resume,
   * `stateLoaded` with `resumed`, sent while the opening scene still plays) are kept for it. */
  function prepare() {
    undoLoadSlot.value = null
    events.reset()
  }

  /** The core runs `info` (`prepare` came before its open): a fresh session, then its newest save
   * (`by` = `newest`) or the resume question (no choice made, `by` = `none`). */
  async function begin(info: GameInfo, from: LibraryGame | null, by: StartedBy = 'none') {
    // The new Rust session holds no placement: forget what was sent and what it came from, so a
    // late `setPlacement` of the old game's layer or editor sends nothing of the old game's.
    layerPlacement = []
    editorPlacement = null
    sent = { placement: [], inset: sent.inset }
    refused = null
    launches.value += 1
    playingGame.value = from
    game.value = info
    // `speed.spstart`: Rust started the game at it.
    speed.value = { ...info.speed }
    menuOpen.value = false
    overlayOpen.value = false
    paused.value = false
    // The game's own quick slot (#110), already current in Rust.
    comboSlot.value = info.quickSlot
    muted.value = false
    gameStarted(info.stallMs)
    // `video.fps` sets the counter at the start; F9 / L3 + X then change it for this session only.
    state.showFps.value = false
    void loadSettings().then(s => {
      if (s) state.showFps.value = s.fpsCounter
    })
    // «Riprendere da dove eri?» only without a choice, from an automatic save (resume.ts): the
    // game stays held until the answer.
    const ask = asksResume(info, by)
    try {
      if (by === 'newest' && info.newestSave !== null) await events.resumeFromSave(info.newestSave)
    } finally {
      // Held still behind the opening scene (useGameLaunch): played from here, or kept for the
      // question. The first unpause also ends Rust's hold on automatic saves (`Resume::Ask`,
      // `hold_until_shown`). The controllers, the interface's during the scene, are the game's.
      report(emu.setMenuOpen(false))
      await emu.setPaused(ask)
      flow.resumeAsk = ask
    }
  }

  /** Opens or closes the quick menu once the core is paused or running again; a failure leaves
   * the menu as it was and is thrown to the caller. */
  async function setMenu(open: boolean) {
    // While the game closes (#86) the quick menu does not open, nor over «Riprendere da dove
    // eri?»: the question holds the game until its answer (the menu would sit under its modal
    // Dialog, unreachable, and the answer would run the game under it).
    if (!game.value || (open && (flow.ending || flow.resumeAsk))) return
    await emu.setPaused(open)
    menuOpen.value = open
    paused.value = false
  }
  const toggleMenu = () => setMenu(!menuOpen.value)

  /** A toolbar panel (saves, speed) opens or closes: the game pauses and the interface has the
   * input, with the same two calls as the quick menu (`set_paused`, then `set_menu_open`, which
   * the `menuOpen` watch makes); a failure leaves it as it was and is thrown to the caller. */
  async function setOverlay(open: boolean) {
    if (!game.value || (open && flow.ending)) return
    // Open: paused. Closed: as the user left it (a «Pausa» pressed from the panel stays).
    // The quick menu opened from the panel (`setMenu`) already holds both: it is left as it is.
    await emu.setPaused(open || paused.value || menuOpen.value)
    await emu.setMenuOpen(open || menuOpen.value)
    overlayOpen.value = open
  }

  /** The toolbar's «Pausa»: what the controller's pause shortcut does in Rust (`Command::SetPaused`
   * of the opposite, then the `paused` hotkey event, which sets `paused`). */
  async function togglePause() {
    if (!game.value || menuOpen.value) return
    const next = !paused.value
    paused.value = next
    try {
      await emu.setPaused(next)
    } catch (e) {
      paused.value = !next
      toasts.failWith(e)
    }
  }

  async function setSpeed(s: Speed) {
    speed.value = s
    await emu.setSpeed(s)
  }

  /** Salva in the quick menu (the event `stateSaved` follows). */
  const save = (slot: number) => emu.saveState(slot)

  /** The phone quick menu's «Rendi rapido»: `slot` becomes the game's quick slot (the one the
   * shortcuts and «Salva nello / Carica dallo slot rapido» use), recorded for this game by Rust (#110), like the
   * slot steps (L3 + ← →, F2 / F3). */
  async function setQuickSlot(slot: number) {
    try {
      const playing = game.value?.id
      const now = await emu.controls.setSlot(slot)
      // Another game opened meanwhile: its own quick slot stays.
      if (game.value?.id === playing) comboSlot.value = now
    } catch (e) {
      toasts.failWith(e)
    }
  }

  /** «Torna indietro» in the pause (#381): the game shown `seconds` back. */
  async function scrub(seconds: number) {
    try {
      await emu.rewindScrub(seconds)
    } catch (e) {
      toasts.failWith(e)
    }
  }

  /** G11 «Riavvia»: the game starts over and resumes. Refused (false) while a load or another
   * restart is running: the callers keep «Riavvia il gioco» waiting meanwhile, with the reason
   * (RestartConfirm `waiting`, the toolbar's tool), so nothing ends in silence. */
  async function restart(): Promise<boolean> {
    if (flow.menuAction !== null) return false
    flow.menuAction = 'restart'
    try {
      await emu.reset()
      await setMenu(false)
    } catch (e) {
      toasts.failWith(e)
    } finally {
      flow.menuAction = null
    }
    return true
  }

  async function setMuted(on: boolean) {
    try {
      await emu.setMuted(on)
      muted.value = on
    } catch (e) {
      toasts.failWith(e)
    }
  }

  async function toggleFullscreen() {
    try {
      fullscreen.value = await emu.toggleFullscreen()
    } catch (e) {
      toasts.failWith(e)
    }
  }

  /** The quick menu or the touch controls keep `px` clear of the game: the canvas keeps clear
   * of it by itself, the native video is told the shares of the window (again on every change:
   * a turned phone sends its new edges, measured in the new window), with the phone's placement
   * when that changed too. */
  function setInset(px: InsetPx) {
    if (!sameInset(px, videoInset.value)) videoInset.value = px
    wantedShares = insetShares(px, window.innerWidth, window.innerHeight)
    queueView()
  }

  /** The FPS counter shown or hidden: F9 and L3 + X do it in Rust (`emu://hotkey` `fps`), the
   * search from the quick menu here. */
  function toggleFps() {
    state.showFps.value = !state.showFps.value
  }

  /** F12, L3 + B (in Rust) and quick menu › Strumenti: G13 «Screenshot salvato» on `screenshotSaved`. */
  async function screenshot() {
    try {
      await emu.screenshot()
    } catch (e) {
      toasts.failWith(e)
    }
  }

  return {
    ...state,
    settings,
    loadSettings,
    settingsConcern,
    loadDeviceState,
    prepare,
    begin,
    end: ending.end,
    close: ending.close,
    requestClose: ending.requestClose,
    answerClose: ending.answerClose,
    crashed: ending.crashed,
    setMenu,
    setOverlay,
    togglePause,
    toggleMenu,
    setSpeed,
    save,
    setQuickSlot,
    scrub,
    loadFromMenu: events.loadFromMenu,
    resumeFromSave: events.resumeFromSave,
    undoLoad: events.undoLoad,
    restart,
    setMuted,
    toggleFullscreen,
    setInset,
    setPlacement,
    launches,
    toggleFps,
    onHotkey: events.onHotkey,
    screenshot,
    onEmuEvent: events.onEmuEvent,
    watchStats: ending.watchStats,
  }
}
export type GameSession = ReturnType<typeof useGameSession>
