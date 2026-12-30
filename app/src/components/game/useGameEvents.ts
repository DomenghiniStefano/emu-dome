// What the controller combos (already run in Rust) and the core's events change in the game
// being played, and the toasts they show: saves and loads (G17 with its «Annulla»), the slot,
// screenshots, errors, the frame size, a stop.
import { watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { isAutoSlot, emu, type EmuEvent, type HotkeyEvent } from '@/emu'
import { inputMode } from '@/lib/inputMode'
import { uiMode } from '@/composables/useUiMode'
import type { GameState } from './gameState'
import type { useGameSettings } from './useGameSettings'
import type { Toasts } from '@/composables/useToasts'
import { screenshotName, type CoverRequest } from '@/components/cover/useCoverRequest'
import { flow } from './gameFlow'

export function useGameEvents(
  state: GameState,
  settings: ReturnType<typeof useGameSettings>['settings'],
  toasts: Toasts,
  game: {
    /** Closes the menu after a load from it. */
    setMenu: (open: boolean) => Promise<void>
    /** The core stopped. */
    stopped: () => void
    /** «Usa come copertina» on the screenshot toast of a library game (Trello #85). */
    useAsCover?: (r: CoverRequest) => void
  },
) {
  const { t } = useI18n()
  const {
    menuOpen,
    showFps,
    speed,
    turboHeld,
    paused,
    comboSlot,
    undoLoadSlot,
    undoLoadResumed,
    loadLineSeen,
    rewinding,
    gameSize,
  } = state

  /** G13 «Screenshot salvato», with «Usa come copertina» for a library game. */
  function screenshotToast(path: string) {
    const text = t('toast.screenshotSaved')
    const library = state.playingGame.value
    const useAsCover = game.useAsCover
    if (!library || !useAsCover) return toasts.notify(text)
    const request = { game: library.id, name: screenshotName(path) }
    toasts.notify(text, {
      action: { label: t('toast.useAsCover'), run: () => useAsCover(request) },
      game: state.game.value?.id,
    })
  }

  // A load asked from the quick menu: its `stateLoaded` shows G17.
  let menuLoad: number | null = null
  // A load the shell asks at the start (the resume question's answer, E11's «Riprendi»): its
  // `stateLoaded` is the start's resume, though the core sent it as a plain load. The session's own
  // start load (`saves.resume` = always, the library's «Riprendi») comes `resumed`.
  let resumeLoad: number | null = null
  // The line of the start's resume (#257) is still the one `undoLoadSlot` holds.
  let startNotice = false
  /** A new game: no load from the menu is pending. */
  const reset = () => {
    menuLoad = null
    resumeLoad = null
    startNotice = false
    undoLoadResumed.value = false
    loadLineSeen.value = false
    rewinding.value = false
  }
  // Once the menu that showed it closes, the start's line is not shown again (reopening shows no
  // resume line); its undo stays where the saves page offers it, like any load's.
  watch(menuOpen, open => {
    if (open || !startNotice) return
    startNotice = false
    loadLineSeen.value = true
  })

  /** Carica in the quick menu: loads the slot and resumes at once; `stateLoaded` shows G17. */
  async function loadFromMenu(slot: number) {
    // A press while the last menu action runs is ignored (its button shows it turning).
    if (flow.menuAction !== null) return
    menuLoad = slot
    flow.menuAction = 'load'
    try {
      await emu.loadState(slot)
    } catch (e) {
      menuLoad = null
      toasts.failWith(e)
      return
    } finally {
      flow.menuAction = null
    }
    await game.setMenu(false)
  }

  /** The start's resume from `slot` (the answer to the resume question): loads it like the core's
   * own resume at the start does, so its line is shown once (#257). A failure is thrown. */
  async function resumeFromSave(slot: number) {
    resumeLoad = slot
    try {
      await emu.loadState(slot)
    } catch (e) {
      resumeLoad = null
      throw e
    }
  }

  async function undoLoad() {
    if (flow.menuAction !== null) return
    flow.menuAction = 'undoLoad'
    try {
      await emu.undoLoad()
    } catch (e) {
      toasts.failWith(e)
    } finally {
      flow.menuAction = null
    }
  }

  /** G17: «Caricato lo slot N» with «Annulla» (a Snackbar with an action: 8 s); with a controller the undo is in
   * the quick menu instead (board TV-MenuRapido3-Annulla). */
  function loadedToast(slot: number) {
    const text = isAutoSlot(slot) ? t('toast.autoLoaded') : t('toast.stateLoaded', { slot })
    if (!settings.value.undoAllowed) return toasts.notify(text)
    // TV (Ridisegno 2 · 10, frame a05-200): no button, the controller being the game's.
    if (uiMode.tv) return toasts.notify(t('qm.loadedTv', { text }), { undoable: true })
    if (inputMode.value === 'controller')
      return toasts.notify(text, { note: t('toast.undoFromMenu'), undoable: true })
    toasts.notify(text, {
      action: { label: t('toast.undo'), name: t('qm.undoLoad'), run: () => void undoLoad() },
      game: state.game.value?.id,
    })
  }

  /** What a shortcut changed: a controller combo or a key (the shortcut itself ran in Rust). */
  function onHotkey(h: HotkeyEvent) {
    switch (h.kind) {
      case 'fps':
        showFps.value = !showFps.value
        return
      case 'slot':
        comboSlot.value = h.slot
        toasts.notify(t('toast.slot', { slot: h.slot }))
        return
      case 'speed':
        speed.value = h.speed
        return
      case 'turbo':
        turboHeld.value = h.held
        return
      case 'paused':
        paused.value = h.paused
        return
      case 'layoutHeld':
        // L3 + R3 did nothing: the touch layout's placement holds the screens (G09's words).
        toasts.notify(t('qm.layoutPhone.toast'))
    }
  }

  /** The core's events while a game runs. */
  function onEmuEvent(ev: EmuEvent) {
    // Slot 0 is the auto quick save: it works silently. In the menu a save shows its own
    // line «Salvato nello slot N · Annulla» instead of a toast.
    if (ev.type === 'stateSaved' && !isAutoSlot(ev.slot)) {
      undoLoadSlot.value = null
      if (!menuOpen.value) toasts.notify(t('toast.stateSaved', { slot: ev.slot }))
    }
    if (ev.type === 'stateLoaded') {
      const fromMenu = menuLoad === ev.slot
      // The start's resume (the newest save of all: an automatic one or a numbered slot): its
      // line is shown once. Rust says it (`resumed`) for the core's own; the shell's asked load
      // is the one `resumeFromSave` made.
      const resumed = !fromMenu && (ev.resumed || resumeLoad === ev.slot)
      menuLoad = null
      resumeLoad = null
      // A game whose loads are refused (#93, 3DS homebrew on Vulkan) loaded nothing: Rust never
      // says so for it, and the shell would not say it either (#411).
      if (state.game.value?.stateLoadBlock) return
      startNotice = resumed
      undoLoadSlot.value = ev.slot
      undoLoadResumed.value = resumed
      loadLineSeen.value = false
      if (fromMenu) loadedToast(ev.slot)
      else if (!isAutoSlot(ev.slot))
        toasts.notify(t(resumed ? 'toast.resumed' : 'toast.stateLoaded', { slot: ev.slot }))
    }
    if (ev.type === 'screenshotSaved') screenshotToast(ev.path)
    if (ev.type === 'loadUndone') {
      undoLoadSlot.value = null
      toasts.notify(t('toast.loadUndone'))
    }
    if (ev.type === 'error') {
      menuLoad = null
      resumeLoad = null
      toasts.failWith(ev.error)
    }
    // The loop says it when rewind really starts or ends (#296): the HUD shows it meanwhile.
    if (ev.type === 'rewinding') rewinding.value = ev.on
    if (ev.type === 'started') gameSize.value = { w: ev.width, h: ev.height }
    if (ev.type === 'stopped') game.stopped()
  }

  return { reset, loadFromMenu, resumeFromSave, undoLoad, onHotkey, onEmuEvent }
}
