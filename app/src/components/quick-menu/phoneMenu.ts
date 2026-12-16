// The phone's quick menu (owner, 2026-11-22, proposal «A» of the mockup): what its first level's
// strip shows and what its second level «Altro» lists. Pure: QuickMenu.vue carries them out.
import type { MessageKey } from '@/i18n/typed'
import type { Component } from 'vue'
import {
  Camera,
  FastForward,
  Gamepad2,
  Gauge,
  Hand,
  History,
  LayoutGrid,
  Power,
  RefreshCw,
  Rows2,
  SaveAll,
  Volume2,
  VolumeX,
  WandSparkles,
} from '@lucide/vue'
import { QuickMenuView } from './view'

export const StripId = {
  /** «Riavvolgi»: the time bar over what the rewind keeps, while it holds something. */
  Rewind: 'rewind',
  /** Fast forward on / off at the chosen speed. */
  FastForward: 'ff',
  /** Sound off / on for this game. */
  Mute: 'mute',
  /** «Chiudi il gioco» (Trello #121): the close flow, as the desktop's foot. */
  Close: 'close',
  /** «Altro»: the phone's second level. */
  More: 'more',
} as const
export type StripId = (typeof StripId)[keyof typeof StripId]

export interface StripButton {
  id: StripId
  icon: Component
  /** Message key of its name. */
  label: MessageKey
  /** On now (fast forward running, sound off): `aria-pressed`. Undefined: not a toggle. */
  pressed?: boolean
  /** Message key of its accessible name when the short label says less («Chiudi» for «Chiudi
   * il gioco»). */
  name?: MessageKey
}

export interface StripContext {
  /** The game runs at the fast forward speed. */
  fastForward: boolean
  muted: boolean
  /** The rewind holds something: «Riavvolgi» first. */
  rewind: boolean
}

/** The phone's first-level tools (frame r06-g07-menu-rapido-p): «Riavvolgi» while the rewind
 * holds something, «Veloce» and «Muto» as switches, «Chiudi» (the close flow, Trello #121) and
 * «Altro» last. «Cattura» moved to «Altro». */
export function stripButtons(c: StripContext): StripButton[] {
  return [
    ...(c.rewind ? [{ id: StripId.Rewind, icon: History, label: 'qm.verb.rewind' as const }] : []),
    { id: StripId.FastForward, icon: FastForward, label: 'qm.fast', pressed: c.fastForward },
    { id: StripId.Mute, icon: VolumeX, label: 'qm.mute', pressed: c.muted },
    { id: StripId.Close, icon: Power, label: 'qm.verb.close', name: 'qm.close' },
    { id: StripId.More, icon: LayoutGrid, label: 'qm.moreLabel' },
  ]
}

export const MoreId = {
  Saves: 'saves',
  Speed: 'speed',
  /** «Cattura schermata» as a row, where it is the only tool (GB, GBC, GBA). */
  Screenshot: 'shot',
  Screens: 'screens',
  Controls: 'controls',
  /** «Modifica la disposizione»: the C06 touch controls editor, one tap less than through
   * «Controlli» (Trello #111). */
  Layout: 'layout',
  /** «Audio»: the game's volume and this device's output (not drawn by the frames, kept). */
  Audio: 'audio',
  /** «Cheat»: the game's cheats (not drawn by the frames, kept). */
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
  /** The row cannot be used: shown disabled, with `why` under it (the phone has no tooltip). */
  disabled?: boolean
  /** Message key of the reason a disabled row cannot be used. */
  why?: MessageKey
}

export interface MoreContext {
  /** Whether the game's emulator takes cheats (the 3DS's does not). */
  cheats: boolean
  /** NDS and 3DS: their tools (Cattura, Scambia, Coperchio) are tiles between the rows. */
  dualScreen: boolean
}

/** «Altro» (frames r06-g07-altro-p / -l): `head` above the tools' tiles (on a DS or 3DS game),
 * `pages` under them, then a separator and «Riavvia il gioco». «Chiudi il gioco» is in the first
 * level's tools (Trello #121). */
export interface MoreRows {
  head: MoreRow[]
  pages: MoreRow[]
  restart: MoreRow
}

export function moreRows(c: MoreContext): MoreRows {
  return {
    head: [
      { id: MoreId.Saves, icon: SaveAll, label: 'qm.allSlots', page: QuickMenuView.Slots },
      { id: MoreId.Speed, icon: Gauge, label: 'qm.speedPage', page: QuickMenuView.Speed },
      ...(c.dualScreen
        ? []
        : [{ id: MoreId.Screenshot, icon: Camera, label: 'qm.screenshot' as const }]),
    ],
    pages: [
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
      { id: MoreId.Layout, icon: Hand, label: 'qm.editLayout', page: QuickMenuView.TouchEditor },
      { id: MoreId.Audio, icon: Volume2, label: 'qm.tab.audio', page: QuickMenuView.Audio },
      {
        id: MoreId.Cheats,
        icon: WandSparkles,
        label: 'qm.cheats',
        page: QuickMenuView.Cheats,
        ...(c.cheats ? {} : { disabled: true, why: 'details.cheats.unsupported' as const }),
      },
    ],
    restart: { id: MoreId.Restart, icon: RefreshCw, label: 'qm.reset' },
  }
}

/** «Rendi rapido» can make this slot the quick one: any numbered slot the page offers (1 to
 * `saves.slots`, the tenth too: the shortcuts cycle through 1–9 only, #149), not the automatic
 * one (0) nor the one already quick. */
export function canMakeQuick(slot: number, quick: number): boolean {
  return slot >= 1 && slot !== quick
}
