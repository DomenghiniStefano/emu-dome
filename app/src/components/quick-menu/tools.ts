// The tools of the quick menu (Strumenti): which ones a game gets, and why one cannot be used.
import type { MessageKey } from '@/i18n/typed'
import type { Component } from 'vue'
import {
  ArrowDownUp,
  Camera,
  History,
  Laptop,
  Maximize,
  PanelTopOpen,
  RefreshCw,
  Volume2,
  VolumeX,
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
  /** Opens «Riavvolgi»: the time bar over what the rewind keeps («Torna indietro», #381). */
  Rewind: 'rewind',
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
  /** Ridisegno 2 · 10: the tile's short words («Riavvia»), `label` its accessible name. */
  short?: MessageKey
}

export interface ToolContext {
  /** The phone has no full screen to toggle and no key table (it has the touch controls). */
  phone: boolean
  /** TV mode (the TV's low tools, MainLevel). */
  tv?: boolean
  /** The rewind holds something: «Riavvolgi» first (frame r06-g07-menu-rapido-p, «Con Riavvolgi»). */
  rewind?: boolean
  /** NDS and 3DS: Scambia gli schermi and Chiudi il coperchio. */
  dualScreen: boolean
  muted: boolean
  fullscreen: boolean
  /** The open game's screens (null until known: the lid then waits, enabled). */
  screens: ScreenStatus | null
}

/**
 * The quick menu's row of tools (Ridisegno 2 · 10, frames a06-005, a06-239, a06-240): on a DS or
 * 3DS «Scambia» and «Coperchio» first, then «Riavvia», «Cattura», «Schermo intero» (the computer),
 * «Muto» («Audio spento» while on), «Riavvolgi» last when the rewind holds something. Each with
 * its short words on the tile and its full name for a screen reader. No key table: the package
 * drops it from the menu.
 */
export function menuTools(c: ToolContext): Tool[] {
  const list: Tool[] = []
  if (c.dualScreen) {
    const lid = c.screens?.lidSupported ?? true
    list.push(
      {
        id: ToolId.SwapScreens,
        icon: ArrowDownUp,
        label: 'qm.swapScreens',
        short: 'qm.tool.swap',
        available: true,
        pressed: c.screens?.swapped ?? false,
      },
      {
        id: ToolId.CloseLid,
        ...lidAction(c.screens?.lidClosed ?? false),
        short: 'qm.tool.lid',
        available: lid,
        ...(lid ? {} : { why: 'qm.lidUnsupported' }),
      },
    )
  }
  list.push(
    {
      id: ToolId.Restart,
      icon: RefreshCw,
      label: 'qm.reset',
      short: 'qm.tool.restart',
      available: true,
    },
    {
      id: ToolId.Screenshot,
      icon: Camera,
      label: 'qm.tool.captureName',
      short: 'qm.tool.capture',
      available: true,
    },
  )
  if (!c.phone && !c.tv)
    list.push({
      id: ToolId.Fullscreen,
      icon: Maximize,
      label: 'qm.fullscreen',
      short: 'qm.tool.fullscreen',
      available: true,
      pressed: c.fullscreen,
    })
  list.push({
    id: ToolId.Mute,
    // The speaker with waves while it plays, crossed once muted (a06-000, a06-002).
    icon: c.muted ? VolumeX : Volume2,
    // Its name is what the tile says («Audio spento» while on).
    label: c.muted ? 'qm.tool.muted' : 'qm.mute',
    available: true,
    pressed: c.muted,
  })
  if (c.rewind)
    list.push({
      id: ToolId.Rewind,
      icon: History,
      label: 'qm.verb.rewind',
      short: 'qm.verb.rewind',
      available: true,
    })
  return list
}
