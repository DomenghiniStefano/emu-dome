// The settings «Controller e tastiera» draws, and by which view. The views take their rows from
// these lists, and the Settings search asks `controlsPlace` where a row it found is: a `pad` setting
// on none of them is drawn on no page.
import type { SettingKey } from '@/emu'
import { ControlsPage } from './pages'

/** C01 with a controller chosen: «Nei menu di EmuDome». */
export const MENU_ROWS: readonly SettingKey[] = ['pad.confirm', 'pad.repeat']
/** C01 with the keyboard chosen. */
export const KEYBOARD_ROWS: readonly SettingKey[] = ['pad.keytable', 'pad.inputdisp']
/** C03's rows above the shortcuts. */
export const SHORTCUT_ROWS: readonly SettingKey[] = ['pad.mod', 'pad.lid']
/** C04. */
export const STICK_ROWS: readonly SettingKey[] = [
  'pad.dead',
  'pad.stickdpad',
  'pad.trig',
  'pad.rumble',
]
/** Drawn by parts of their own: C02's «Pulsanti A e B» and table, C03's shortcuts. */
export const AB_ROW: SettingKey = 'pad.ab'
export const REMAP_ROW: SettingKey = 'pad.remap'
export const COMBOS_ROW: SettingKey = 'pad.combos'

export interface ControlsPlace {
  /** The page one step below the hub; null = the hub. */
  page: ControlsPage | null
  /** With the keyboard as the device. */
  keyboard: boolean
}

/**
 * Where `key` is drawn with these devices (`pad`: a controller connected; `keyboard`: the keyboard
 * offered), or null: nowhere. The binding lists are only ever edited there, so they always have
 * their place.
 */
export function controlsPlace(
  key: SettingKey,
  has: { pad: boolean; keyboard: boolean },
): ControlsPlace | null {
  const at = (page: ControlsPage | null): ControlsPlace => ({ page, keyboard: false })
  if (key === REMAP_ROW) return at(ControlsPage.Remap)
  if (key === COMBOS_ROW) return at(ControlsPage.Shortcuts)
  if (KEYBOARD_ROWS.includes(key)) return has.keyboard ? { page: null, keyboard: true } : null
  if (!has.pad) return null
  if (MENU_ROWS.includes(key)) return at(null)
  if (key === AB_ROW) return at(ControlsPage.Remap)
  if (SHORTCUT_ROWS.includes(key)) return at(ControlsPage.Shortcuts)
  if (STICK_ROWS.includes(key)) return at(ControlsPage.Sticks)
  return null
}
