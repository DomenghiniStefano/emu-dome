// C03 «Scorciatoie» (package a09-010, a09-012): the controller's shortcuts in groups, «Menu e
// salvataggi» · «Velocità» · «Schermata» · «Solo DS e 3DS». The shortcuts are Rust's
// (`DEFAULT_COMBOS`, in their order); only which group each one sits in is written here, for every
// `HotkeyId`, so a shortcut Rust adds does not compile until it has its group.
import type { ComboRow, HotkeyId } from '@/emu'

export const ShortcutGroup = {
  Menu: 'menu',
  Speed: 'speed',
  Screen: 'screen',
  DualScreen: 'dualScreen',
} as const
export type ShortcutGroup = (typeof ShortcutGroup)[keyof typeof ShortcutGroup]

const GROUP_OF: Record<HotkeyId, ShortcutGroup> = {
  menu: ShortcutGroup.Menu,
  save: ShortcutGroup.Menu,
  load: ShortcutGroup.Menu,
  next_slot: ShortcutGroup.Menu,
  prev_slot: ShortcutGroup.Menu,
  ff_hold: ShortcutGroup.Speed,
  ff_toggle: ShortcutGroup.Speed,
  slow: ShortcutGroup.Speed,
  rewind: ShortcutGroup.Speed,
  pause: ShortcutGroup.Speed,
  screenshot: ShortcutGroup.Screen,
  fps: ShortcutGroup.Screen,
  swap: ShortcutGroup.DualScreen,
  layout: ShortcutGroup.DualScreen,
  lid: ShortcutGroup.DualScreen,
  mic: ShortcutGroup.DualScreen,
}

/** The groups in their order, each with its rows in Rust's order; a group with none is left out. */
export function shortcutGroups(rows: ComboRow[]): { group: ShortcutGroup; rows: ComboRow[] }[] {
  return Object.values(ShortcutGroup)
    .map(group => ({ group, rows: rows.filter(r => GROUP_OF[r.hotkey] === group) }))
    .filter(g => g.rows.length > 0)
}
