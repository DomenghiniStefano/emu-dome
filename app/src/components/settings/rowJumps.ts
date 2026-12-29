// Settings rows of a feature that lives in another section (Trello #112): the row leads there
// through the shell's route (shell/route.ts `Jump`, `jumpTo`), on the desk and in TV alike
// (useRowChoose). Each is marked carried out in the catalogue (`.carried_out()`, catalog.rs).
// Ridisegno 24: such a row is a ListItem `--jump` (PATTERNS «Una sezione che porta in un’altra»):
// the place's name and `arrow-up-right` at its end, so the change of place is known first.
import type { SettingEntry, SettingKey } from '@/emu'
import type { Jump } from '@/components/shell/route'
import type { Place } from '@/components/shell/sections'

/** Where a row leads, as its end names it (`shell.<place>`): a place of the shell, or the Settings
 * pages Salvataggi and Cloud (pages of this section since #496 / #497). */
export type JumpPlace = Place | 'saves' | 'cloud'

export const ROW_JUMPS: Partial<Record<SettingKey, Jump>> = {
  // Cloud › «Giochi su Google Drive».
  'cloud.sgames': 'cloudGames',
  // The library with L03's «Nascosti» on.
  'library.hidden': 'hiddenGames',
  // Salvataggi › «Importa un salvataggio» (V05), the game found from the file's name.
  'saves.import': 'importSave',
  // Controls › C02 on the first controller, or on the keyboard.
  'pad.dev1': 'remapPad',
  'pad.dev2': 'remapKeyboard',
}

/** The place each jump leads to (its name, `shell.<place>`, ends the row). */
const JUMP_PLACE: Partial<Record<Jump, JumpPlace>> = {
  cloudGames: 'cloud',
  hiddenGames: 'library',
  importSave: 'saves',
  remapPad: 'controls',
  remapKeyboard: 'controls',
}

/** The Google account and its space (r11 «Cloud»): they open the Cloud page (`openCloud`). */
export const opensCloud = (key: SettingKey): boolean =>
  key === 'cloud.acct' || key === 'cloud.space'

/** The place a row leads to, or null for a row that stays here: a jump row, the Google account
 * and its space (the Cloud section) or a binding list («Controller e tastiera»). */
export function jumpPlace(entry: SettingEntry): JumpPlace | null {
  const jump = ROW_JUMPS[entry.key]
  if (jump) return JUMP_PLACE[jump] ?? null
  if (opensCloud(entry.key)) return 'cloud'
  if (entry.kind.type === 'bindings') return 'controls'
  return null
}
