// Which of the Settings' own keys work where the focus is, for the shell's TV keys' bar
// (shell/tvHints.ts). In the categories (r11 «Impostazioni» -t): A chooses, Start goes into the
// category's page, Y searches. On the page: Start opens the page of a row that has one, ◀ ▶ on
// setting rows (a schema page, «In primo piano», the search's results), X where a row can be
// reset (not on «In primo piano», whose rows are compact, nor on the game folders), the level keys
// where the scope bar has two levels or more (C02's own bar too, controls/remapSteps.ts).
// «Spazio», the licences and «Novità» have none of them. SettingsView writes it as its page and
// the focus change.
import { ref } from 'vue'

export interface SettingsKeys {
  /** The focus is in the categories' column (SideNav). */
  inNav: boolean
  /** The focus is on the scope bar's console (its Select): A changes the console. */
  atConsole?: boolean
  /** ◀ ▶ change a setting row's value in place (not on choice cards, where they move the focus). */
  change: boolean
  /** X resets a row changed at this level. */
  reset: boolean
  /** The scope bar has more than one level to step through. */
  levels: boolean
  /** The focus is on a row that opens its page (`ed-setting--go`): Start goes there. */
  go?: boolean
  /** The focus is on a button's row of C02: A changes its key, X resets it when changed. */
  atBind?: { changed: boolean }
  /** V01 «Tutti i salvataggi»: its hints are «A Apri · Y Cerca · B Indietro» (a08-021). */
  allSaves?: boolean
}

export const tvSettingsKeys = ref<SettingsKeys>({
  inNav: false,
  change: true,
  reset: true,
  levels: false,
})
