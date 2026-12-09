// What the controller combos (already run in Rust) and the core's events change in the game
// being played, and the toasts they show: saves and loads (G17 with its «Annulla»), the slot,
// screenshots, errors, the frame size, a stop.
import { watch } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Image as ImageIcon, Undo2 } from '@lucide/vue'
import { isAutoSlot, emu, type EmuEvent, type HotkeyEvent } from '@/emu'
import { inputMode } from '@/lib/inputMode'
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
  const { menuOpen, showFps, speed, turboHeld, paused, comboSlot, undoLoadSlot, gameSize } = state

  /** G13 «Schermata salvata», with «Usa come copertina» for a library game. */
  function screenshotToast(path: string) {
    const text = t('toast.screenshotSaved')
    const library = state.playingGame.value
    const useAsCover = game.useAsCover
    if (!library || !useAsCover) return toasts.notify(text)
    const request = { game: library.id, name: screenshotName(path) }
    toasts.notify(text, {
      ms: 5000,
      action: { label: t('toast.useAsCover'), icon: ImageIcon, run: () => useAsCover(request) },
    })
  }

  // A load asked from the quick menu: its `stateLoaded` shows G17.
  let menuLoad: number | null = null
  // The line of the start's resume (#257) is still the one `undoLoadSlot` holds.
  let startNotice = false
  // No event since `started`: a `stateLoaded` now is the start's resume (the core sends it right
  // after `started`, before any frame), whichever slot it came from.
  let justStarted = false
  /** A new game: no load from the menu is pending. */
  const reset = () => {
    menuLoad = null
    startNotice = false
    justStarted = false
  }
  // Once the menu that showed it closes, the start's line is gone: reopening shows no resume line.
  watch(menuOpen, open => {
    if (open || !startNotice) return
    startNotice = false
    undoLoadSlot.value = null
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

  /** G17: «Caricato lo slot N» with «Annulla» for about 5 s; with a controller the undo is in
   * the quick menu instead (board TV-MenuRapido3-Annulla). */
  function loadedToast(slot: number) {
    const text = isAutoSlot(slot) ? t('toast.autoLoaded') : t('toast.stateLoaded', { slot })
    if (!settings.value.undoAllowed) return toasts.notify(text)
    if (inputMode.value === 'controller')
      return toasts.notify(text, { note: t('toast.undoFromMenu'), ms: 5000 })
    toasts.notify(text, {
      ms: 5000,
      action: { label: t('toast.undo'), icon: Undo2, run: () => void undoLoad() },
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
        toasts.notify(t('qm.layoutPhone.why'))
    }
  }

  /** The core's events while a game runs. */
  function onEmuEvent(ev: EmuEvent) {
    const atStart = justStarted
    justStarted = ev.type === 'started'
    // Slot 0 is the auto quick save: it works silently. In the menu a save shows its own
    // line «Salvato nello slot N · Annulla» instead of a toast.
    if (ev.type === 'stateSaved' && !isAutoSlot(ev.slot)) {
      undoLoadSlot.value = null
      if (!menuOpen.value) toasts.notify(t('toast.stateSaved', { slot: ev.slot }))
    }
    if (ev.type === 'stateLoaded') {
      undoLoadSlot.value = ev.slot
      // The start's resume (the newest save of all: an automatic one or a numbered slot): its
      // line is shown once. Told by where the event comes (right after `started`), or by an automatic slot.
      startNotice = menuLoad !== ev.slot && (atStart || isAutoSlot(ev.slot))
      if (menuLoad === ev.slot) loadedToast(ev.slot)
      else if (!isAutoSlot(ev.slot)) toasts.notify(t('toast.stateLoaded', { slot: ev.slot }))
      menuLoad = null
    }
    if (ev.type === 'screenshotSaved') screenshotToast(ev.path)
    if (ev.type === 'loadUndone') {
      undoLoadSlot.value = null
      toasts.notify(t('toast.loadUndone'))
    }
    if (ev.type === 'error') {
      menuLoad = null
      toasts.failWith(ev.error)
    }
    if (ev.type === 'started') gameSize.value = { w: ev.width, h: ev.height }
    if (ev.type === 'stopped') game.stopped()
  }

  return { reset, loadFromMenu, undoLoad, onHotkey, onEmuEvent }
}
