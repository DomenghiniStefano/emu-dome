// Which keys the TV bar names for the Settings section (tvSettingsKeys.ts): what the focused
// element is (`focusInfo`) and what page is shown (`settingsKeys`). Pure, tested.
import type { SettingEntry } from '@/emu'
import { neverReset } from './settingRowModel'
import type { SettingsKeys } from './tvSettingsKeys'
import { stepsInPlace } from './tvStep'

export interface FocusInfo {
  /** The focus is in the categories' column: the bar names choosing and the search there. */
  inNav: boolean
  /** The focus is on the scope bar's console (its Select, in the level's name): A changes it. */
  atConsole: boolean
  /** The focus is on a button's row of C02, and whether that row is changed. */
  atBind: { changed: boolean } | undefined
  /** The focus is on a row that opens its page: Start goes there. */
  go: boolean
  /** The focus is on a setting's row (the search's results mix them with rows that open a page). */
  atRow: boolean
  /** The focus is on a row X does not reset (the game folders): the bar does not name X there. */
  atNeverReset: boolean
  /** The focus is on a row whose value ◀ ▶ change in place (tvStep.ts `stepsInPlace`); elsewhere
   * (choice cards, a button, the scope bar) they only move, and the bar does not say «Cambia». */
  atStepped: boolean
}

export const NO_FOCUS: FocusInfo = {
  inNav: false,
  atConsole: false,
  atBind: undefined,
  go: false,
  atRow: false,
  atNeverReset: false,
  atStepped: false,
}

export function focusInfo(el: Element | null, entries: readonly SettingEntry[]): FocusInfo {
  const bind = el?.closest('[data-slot="ed-bind"]')
  const key = el?.closest<HTMLElement>('[data-setting-key]')?.dataset.settingKey
  const entry = entries.find(e => e.key === key)
  return {
    inNav: !!el?.closest('[data-slot="ed-sidenav"]'),
    atConsole: !!el?.closest('[data-slot="ed-scope__name"]'),
    atBind: bind ? { changed: !!bind.querySelector('[data-slot="ed-setting__mark"]') } : undefined,
    go: !!el?.closest('[data-slot="ed-setting"]')?.querySelector('[data-slot="ed-setting__go"]'),
    atRow: !!key,
    atNeverReset: !!entry && neverReset(entry),
    atStepped: !!entry && stepsInPlace(entry),
  }
}

export interface ShownPage {
  searching: boolean
  /** A page over the page's place («Licenze», «Novità», «Cartelle dei giochi»). */
  aside: 'licences' | 'news' | 'folders' | null
  /** A page of rows from the schema. */
  schemaPage: boolean
  /** «Impostazioni più usate». */
  overview: boolean
  /** «Controller e tastiera». */
  controls: boolean
  /** V01 «Tutti i salvataggi» is the subpage. */
  allSaves: boolean
  /** «Impostazioni più usate» lists a change made at «Tutti i giochi». */
  recentGlobal: boolean
  /** The scope bar is shown with two levels or more. */
  twoLevels: boolean
  /** C02's own scope bar has two levels or more. */
  remapLevels: boolean
}

export function settingsKeys(f: FocusInfo, p: ShownPage): SettingsKeys {
  const rowsPage = (!p.aside || p.aside === 'folders') && (p.searching ? f.atRow : p.schemaPage)
  const overview = !p.aside && !p.searching && p.overview
  return {
    inNav: f.inNav,
    atConsole: f.atConsole,
    atBind: f.atBind,
    go: f.go,
    allSaves: p.allSaves && !p.searching,
    change: (rowsPage || overview) && f.atStepped,
    // «Impostazioni più usate»: its recent changes at «Tutti i giochi» are full rows, reset with X.
    reset: !f.atNeverReset && (rowsPage || (overview && p.recentGlobal)),
    levels:
      (rowsPage && !p.searching && p.twoLevels) ||
      // C02's own scope bar (a09-016 «L2 R2 Livello»).
      (p.controls && !p.searching && p.remapLevels),
  }
}
