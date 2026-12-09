// The phone's quick menu (owner, 2026-11-22, proposal «A» of the mockup): what its first level's
// strip shows and what its second level «Altro» lists. Pure: QuickMenu.vue carries them out.
import type { MessageKey } from '@/i18n/typed'
import type { Component } from 'vue'
import {
  ArrowDownUp,
  Camera,
  FastForward,
  Gamepad2,
  Gauge,
  Hand,
  Power,
  RefreshCw,
  Rows2,
  SaveAll,
  Volume2,
  VolumeX,
  WandSparkles,
} from '@lucide/vue'
import type { ScreenStatus } from '@/emu'
import { QuickMenuView } from './view'
import { lidAction } from './tools'

export const StripId = {
  /** Fast forward on / off at the chosen speed. */
  FastForward: 'ff',
  /** Sound off / on for this game. */
  Mute: 'mute',
  /** A screenshot: the phone has no shortcut keys (#381). */
  Screenshot: 'shot',
  /** «Chiudi il gioco» (Trello #121): the close flow, as the desktop's foot. */
  Close: 'close',
} as const
export type StripId = (typeof StripId)[keyof typeof StripId]

export interface StripButton {
  id: StripId
  icon: Component
  /** Message key of its name: a verb (owner: never an adjective). */
  label: MessageKey
  /** On now (fast forward running, sound off): lit, `aria-pressed`. Undefined: not a toggle. */
  pressed?: boolean
  /** Message key of its accessible name when the short label says less («Chiudi» for «Chiudi
   * il gioco»). */
  name?: MessageKey
  /** «Chiudi il gioco»: in danger ink. */
  danger?: boolean
}

export interface StripContext {
  /** The game runs at the fast forward speed. */
  fastForward: boolean
  muted: boolean
}

/** The strip above the three tiles (#381): the switches the phone has no keys for, «Accelera»,
 * «Silenzia», «Cattura», then «Chiudi il gioco» (one tap, Trello #121), far from «Riprendi». */
export function stripButtons(c: StripContext): StripButton[] {
  return [
    {
      id: StripId.FastForward,
      icon: FastForward,
      label: 'qm.verb.ff',
      pressed: c.fastForward,
    },
    c.muted
      ? { id: StripId.Mute, icon: Volume2, label: 'qm.verb.unmute', pressed: true }
      : { id: StripId.Mute, icon: VolumeX, label: 'qm.verb.mute', pressed: false },
    { id: StripId.Screenshot, icon: Camera, label: 'qm.verb.shot', name: 'qm.screenshot' },
    { id: StripId.Close, icon: Power, label: 'qm.verb.close', name: 'qm.close', danger: true },
  ]
}

export const MoreId = {
  Saves: 'saves',
  Speed: 'speed',
  Screens: 'screens',
  Controls: 'controls',
  /** «Modifica la disposizione»: the C06 touch controls editor, one tap less than through
   * «Controlli» (Trello #111). */
  Layout: 'layout',
  Screenshot: 'shot',
  SwapScreens: 'swap',
  CloseLid: 'lid',
  /** «Cheat»: the game's cheats, just before «Riavvia il gioco» on «Gioco». */
  Cheats: 'cheats',
  Restart: 'restart',
} as const
export type MoreId = (typeof MoreId)[keyof typeof MoreId]

export interface MoreRow {
  id: MoreId
  icon: Component
  /** Message key of its name. */
  label: MessageKey
  /** The page it opens (a chevron at its end); none: an action. */
  page?: QuickMenuView
  /** A row that stays on (swap): whether it is on now. */
  pressed?: boolean
  /** The row cannot be used: shown disabled, with `why` under it (the phone has no tooltip). */
  disabled?: boolean
  /** Message key of the reason a disabled row cannot be used. */
  why?: MessageKey
}

export interface MoreContext {
  /** Whether the game's emulator takes cheats (the 3DS's does not). */
  cheats: boolean
  /** NDS and 3DS. */
  dualScreen: boolean
  /** The open game's screens (null until known: the lid then waits, listed). */
  screens: ScreenStatus | null
}

/** The rows of «Altro», top to bottom; the lid last on every console that has one (Trello #163),
 * after «Riavvia il gioco». «Chiudi il gioco» is in the strip (Trello #121), one tap from the
 * first level. */
export function moreRows(c: MoreContext): MoreRow[] {
  const list: MoreRow[] = [
    { id: MoreId.Saves, icon: SaveAll, label: 'qm.savesPage', page: QuickMenuView.Slots },
    { id: MoreId.Speed, icon: Gauge, label: 'qm.speedPage', page: QuickMenuView.Speed },
    {
      id: MoreId.Screens,
      icon: Rows2,
      label: 'qm.row.screens.name',
      page: QuickMenuView.Screens,
    },
    {
      id: MoreId.Controls,
      icon: Gamepad2,
      label: 'qm.row.controls.name',
      page: QuickMenuView.Controls,
    },
    {
      id: MoreId.Layout,
      icon: Hand,
      label: 'qm.editLayout',
      page: QuickMenuView.TouchEditor,
    },
    { id: MoreId.Screenshot, icon: Camera, label: 'qm.screenshot' },
  ]
  if (c.dualScreen) {
    list.push({
      id: MoreId.SwapScreens,
      icon: ArrowDownUp,
      label: 'qm.swapScreens',
      pressed: c.screens?.swapped ?? false,
    })
  }
  list.push(
    {
      id: MoreId.Cheats,
      icon: WandSparkles,
      label: 'qm.cheats',
      page: QuickMenuView.Cheats,
      ...(c.cheats ? {} : { disabled: true, why: 'details.cheats.unsupported' as const }),
    },
    { id: MoreId.Restart, icon: RefreshCw, label: 'qm.reset' },
  )
  // Only where the core has a lid (melonDS DS; Azahar has none). Last, so its place does not move
  // with the other rows (Trello #163).
  if (c.dualScreen && (c.screens?.lidSupported ?? true)) {
    list.push({ id: MoreId.CloseLid, ...lidAction(c.screens?.lidClosed ?? false) })
  }
  return list
}

/** «Rendi rapido» can make this slot the quick one: any numbered slot the page offers (1 to
 * `saves.slots`, the tenth too: the shortcuts cycle through 1–9 only, #149), not the automatic
 * one (0) nor the one already quick. */
export function canMakeQuick(slot: number, quick: number): boolean {
  return slot >= 1 && slot !== quick
}
