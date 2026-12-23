// The in-game toolbar's tools carried out (#245). No logic of their own: each one calls what its
// shortcut or the quick menu's entry calls, so they cannot drift apart:
//   keytable / inputdisplay  the F10 / F8 toggles (useKeyTable, useInputDisplay);
//   pause                    `session.togglePause`: Rust's pause hotkey, as a command;
//   save / load              F1 / F4 on the quick slot: `session.save`, `session.loadFromMenu`;
//   screenshot, mute, fullscreen, menu, restart  the quick menu's tools (the session's methods);
//   ff                       the quick menu's «Veloce» toggle (`toggledSpeed`);
//   rewind, prev / next slot the keys F2 / F3 / Backspace sent to Rust as the page sends any key
//                            (`emu.key`), which routes them to the hotkey runner;
//   swap, layout, lid        the screens' commands (useScreenStatus), DS and 3DS only;
//   slots, speed             panels: the quick menu's own slots row and speed picker, opened by the bar.
import { computed, type ComputedRef } from 'vue'
import { useI18n } from '@/i18n/typed'
import { Play } from '@lucide/vue'
import type { Component } from 'vue'
import { emu } from '@/emu'
import { report } from '@/lib/errors'
import { keyName } from '@/lib/controls'
import { sameSpeed } from '@/lib/speeds'
import { flow } from '@/components/game/gameFlow'
import type { GameSession } from '@/components/game/useGameSession'
import type { ScreenStatusState } from '@/components/game/useScreenStatus'
import type { InputDisplay } from '@/components/input-display/useInputDisplay'
import type { KeyTable } from '@/components/key-table/useKeyTable'
import { lidAction } from '@/components/quick-menu/tools'
import { toggledSpeed } from '@/components/quick-menu/speedChoices'
import { availableTools, shortcutCode, ToolId, type ToolDef } from './toolbarTools'

export interface ToolView {
  id: ToolId
  icon: Component
  /** What it is called now (Riprendi while paused). */
  name: string
  /** Its key as the table gives it, none when it has no key. */
  key: string | null
  /** A tool that stays on is shown selected while it is. */
  pressed: boolean | undefined
  disabled: boolean
  /** Why it cannot be used. */
  why: string | null
  /** Opens a panel (the bar anchors it) instead of acting. */
  panel: boolean
  /** Held down: the game runs backwards while the press lasts. */
  holds: boolean
  run: () => void
  hold: (on: boolean) => void
}

export interface ToolbarTools {
  /** Every tool this game can use, in the bar's order. */
  all: ComputedRef<ToolView[]>
}

export function useToolbarTools(
  session: GameSession,
  screens: ScreenStatusState,
  keyTable: KeyTable,
  inputDisplay: InputDisplay,
  /** The restart question (the quick menu asks first too). */
  askRestart: () => void,
): ToolbarTools {
  const { t } = useI18n()

  /** A shortcut key sent as the page sends any key: down, then up (the hotkey runner's path). */
  function tap(code: string) {
    report(emu.key(code, true, false))
    report(emu.key(code, false, false))
  }
  const press = (action: Parameters<typeof shortcutCode>[0], on: boolean) => {
    const code = shortcutCode(action)
    if (code) report(emu.key(code, on, false))
  }

  const dual = computed(
    () => session.game.value?.consoleId === 'nds' || session.game.value?.consoleId === '3ds',
  )

  function view(def: ToolDef): ToolView {
    const code = shortcutCode(def.key)
    const base = {
      id: def.id,
      icon: def.icon,
      name: t(def.label),
      key: code ? keyName(code) : null,
      pressed: undefined as boolean | undefined,
      disabled: false,
      why: null as string | null,
      panel: false,
      holds: false,
      run: () => {},
      hold: () => {},
    }
    switch (def.id) {
      case ToolId.KeyTable:
        return { ...base, pressed: keyTable.visible.value, run: keyTable.toggle }
      case ToolId.InputDisplay:
        return { ...base, pressed: inputDisplay.visible.value, run: inputDisplay.toggle }
      case ToolId.Pause: {
        const paused = session.paused.value
        return {
          ...base,
          icon: paused ? Play : def.icon,
          name: paused ? t('toolbar.resume') : base.name,
          run: () => void session.togglePause(),
        }
      }
      case ToolId.Save:
        return { ...base, run: () => report(session.save(session.comboSlot.value)) }
      case ToolId.Load:
        return { ...base, run: () => report(session.loadFromMenu(session.comboSlot.value)) }
      case ToolId.Slots:
      case ToolId.Speed:
        return { ...base, panel: true }
      case ToolId.Screenshot:
        return { ...base, run: () => void session.screenshot() }
      case ToolId.Mute:
        return {
          ...base,
          pressed: session.muted.value,
          run: () => void session.setMuted(!session.muted.value),
        }
      case ToolId.FastForward: {
        const ff = session.settings.value.ffSpeed
        return {
          ...base,
          pressed: sameSpeed(session.speed.value, ff),
          run: () => report(session.setSpeed(toggledSpeed(session.speed.value, ff))),
        }
      }
      case ToolId.Fullscreen:
        return {
          ...base,
          pressed: session.fullscreen.value,
          run: () => void session.toggleFullscreen(),
        }
      case ToolId.Menu:
        return { ...base, run: () => report(session.setMenu(true)) }
      case ToolId.Rewind:
        return { ...base, holds: true, hold: on => press(def.key, on) }
      case ToolId.PrevSlot:
      case ToolId.NextSlot:
        return { ...base, run: () => code && tap(code) }
      case ToolId.Restart: {
        // The session refuses a restart while a load runs: the tool waits, saying why.
        const loading = flow.menuAction !== null && flow.menuAction !== 'restart'
        return {
          ...base,
          disabled: loading,
          why: loading ? t('qm.restartAfterLoad') : null,
          run: askRestart,
        }
      }
      case ToolId.SwapScreens:
        return {
          ...base,
          pressed: screens.shown.value?.swapped ?? false,
          run: () => void screens.swap(),
        }
      case ToolId.Layout:
        return { ...base, run: () => void screens.nextLayout() }
      case ToolId.Lid: {
        const supported = screens.shown.value?.lidSupported ?? true
        const lid = lidAction(screens.shown.value?.lidClosed ?? false)
        return {
          ...base,
          icon: lid.icon,
          name: t(lid.label),
          disabled: !supported,
          why: supported ? null : t('qm.lidUnsupported'),
          run: () => void screens.toggleLid(),
        }
      }
    }
  }

  const all = computed(() =>
    availableTools({
      dualScreen: dual.value,
      rewind: session.settings.value.rewind,
    }).map(view),
  )
  return { all }
}
