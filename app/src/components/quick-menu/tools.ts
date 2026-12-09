// The tools of the quick menu (Strumenti): which ones a game gets, and why one cannot be used.
import type { MessageKey } from '@/i18n/typed'
import type { Component } from 'vue'
import {
  ArrowDownUp,
  Camera,
  Keyboard,
  Laptop,
  Maximize,
  PanelTopOpen,
  RefreshCw,
  VolumeX,
  WandSparkles,
} from '@lucide/vue'
import type { ScreenStatus } from '@/emu'

/** The lid row's icon and label as the lid is now (Trello #163): «Chiudi» while it is open,
 * «Apri» while it is closed, so the row names what the tap will do. Shared by «Strumenti» and
 * «Altro». */
export function lidAction(lidClosed: boolean): { icon: Component; label: MessageKey } {
  return lidClosed
    ? { icon: PanelTopOpen, label: 'qm.openLid' }
    : { icon: Laptop, label: 'qm.closeLid' }
}

export const ToolId = {
  Screenshot: 'shot',
  Mute: 'mute',
  Fullscreen: 'full',
  KeyTable: 'keys',
  SwapScreens: 'swap',
  CloseLid: 'lid',
  /** Opens the «Cheat» page (the game's cheats, switched on and off while it runs). */
  Cheats: 'cheats',
  Restart: 'restart',
} as const
export type ToolId = (typeof ToolId)[keyof typeof ToolId]

export interface Tool {
  id: ToolId
  icon: Component
  /** Message key of the label. */
  label: MessageKey
  /** False: shown disabled, and named in the note under the tools (`why`, or «not yet»). */
  available: boolean
  /** Why an unavailable tool cannot be used here (message key); none: no backend yet. */
  why?: MessageKey
  /** A tool that stays on (Muto, A schermo intero, Scambia): whether it is on now. */
  pressed?: boolean
}

export interface ToolContext {
  /** The phone has no full screen to toggle and no key table (it has the touch controls). */
  phone: boolean
  /** NDS and 3DS: Scambia gli schermi and Chiudi il coperchio. */
  dualScreen: boolean
  muted: boolean
  fullscreen: boolean
  /** The open game's screens (null until known: the lid then waits, enabled). */
  screens: ScreenStatus | null
  /** Whether the game's emulator takes cheats (the 3DS's does not; true until known). */
  cheats: boolean
}

/** The tools in the order the menu shows them. */
export function quickTools(c: ToolContext): Tool[] {
  const list: Tool[] = [
    { id: ToolId.Screenshot, icon: Camera, label: 'qm.screenshot', available: true },
    { id: ToolId.Mute, icon: VolumeX, label: 'qm.mute', available: true, pressed: c.muted },
  ]
  if (!c.phone)
    list.push(
      {
        id: ToolId.Fullscreen,
        icon: Maximize,
        label: 'qm.fullscreen',
        available: true,
        pressed: c.fullscreen,
      },
      // G12: resumes the game with the key table shown (its label is C03's «Tutti i tasti»).
      { id: ToolId.KeyTable, icon: Keyboard, label: 'controls.keys.keytable', available: true },
    )
  if (c.dualScreen) {
    // melonDS DS closes the lid, Azahar has none (`lidSupported`): disabled with the reason.
    const lid = c.screens?.lidSupported ?? true
    list.push(
      {
        id: ToolId.SwapScreens,
        icon: ArrowDownUp,
        label: 'qm.swapScreens',
        available: true,
        pressed: c.screens?.swapped ?? false,
      },
      {
        id: ToolId.CloseLid,
        ...lidAction(c.screens?.lidClosed ?? false),
        available: lid,
        ...(lid ? {} : { why: 'qm.lidUnsupported' }),
      },
    )
  }
  list.push({
    id: ToolId.Cheats,
    icon: WandSparkles,
    label: 'qm.cheats',
    available: c.cheats,
    ...(c.cheats ? {} : { why: 'details.cheats.unsupported' }),
  })
  list.push({ id: ToolId.Restart, icon: RefreshCw, label: 'qm.reset', available: true })
  return list
}

/** The label keys of the tools that have no backend yet, for the note under them. */
export function toolsNotYet(tools: Tool[]): MessageKey[] {
  return tools.filter(x => !x.available && !x.why).map(x => x.label)
}

/** Why the other unavailable tools cannot be used (message keys), for the same note. */
export function toolReasons(tools: Tool[]): MessageKey[] {
  return tools.flatMap(x => (!x.available && x.why ? [x.why] : []))
}
