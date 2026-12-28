// The quick menu's levels (package SCHERMATE.md «06 · Menu rapido»): the first level and the
// pages it opens, and the attributes the focus moves by.
import type { SettingKey } from '@/emu'

export const QuickMenuView = {
  /** The first level: the pages, the tools, the speed; the base with the saves. */
  Home: 'home',
  /** «Tutti gli slot»: every quick-save slot. */
  Slots: 'slots',
  /** «Schermi e immagine»: the picture's presets and rows for this game. */
  Screens: 'screens',
  /** «Trucchi»: a switch each. */
  Cheats: 'cheats',
  /** «Riavvolgi» (#381, D1): the time bar over what the rewind keeps. */
  Rewind: 'rewind',
  /** C06, the touch controls editor over the game, in place of the menu (`touch/TouchEditor.vue`):
   * from the phone's «Controlli touch» or from «Schermi e immagine». */
  TouchEditor: 'touchEditor',
} as const
export type QuickMenuView = (typeof QuickMenuView)[keyof typeof QuickMenuView]

/**
 * The rows whose change the open game takes only when it opens again, which their line says:
 * the Game Boy palette (a core option), and `pad.gyro` (a core asks for the motion sensors once,
 * while it loads).
 */
export const APPLIES_ON_REOPEN: readonly SettingKey[] = ['consoles.gbpal', 'pad.gyro']

/**
 * The attributes the menu moves the focus by. `data-sub-initial` marks a page's first control
 * (or a block holding it); the others name the controls the focus comes back to.
 */
export const FocusMark = {
  SubInitial: 'data-sub-initial',
  /** An inner level's back arrow: the focus lands there when the page has no control yet. */
  Back: 'data-qm-back',
  ChosenSlot: 'data-qm-chosen',
  /** Carica (or «Annulla» in its place): the focus goes there when the control under it is gone,
   * and in TV after A on a full slot (a06-205). */
  Load: 'data-qm-load',
  /** «Riprendi»: the focus starts there when the menu opens (#381, B1). */
  Resume: 'data-qm-resume',
  /**
   * A control that can open a page, by an identity that survives its level being unmounted
   * while the page shows: the focus comes back to the control with that value.
   */
  Opener: 'data-qm-opener',
} as const

/** The attribute naming a control the focus can come back to (`id` unique on it). */
export function openerMark(id: string): Record<string, string> {
  return { [FocusMark.Opener]: id }
}
