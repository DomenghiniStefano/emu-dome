// Which of the Settings' own keys work on the page shown, for the shell's TV keys' bar
// (shell/tvHints.ts): ◀ ▶ on setting rows (a schema page, «In primo piano», the search's results),
// X where a row can be reset (not on «In primo piano», whose rows are compact), the level keys
// where the scope bar has two levels or more. «Spazio», the licences and «Novità» have none of
// them. SettingsView writes it as its page changes.
import { ref } from 'vue'

export interface SettingsKeys {
  /** ◀ ▶ change a setting row's value in place. */
  change: boolean
  /** X resets a row changed at this level. */
  reset: boolean
  /** The scope bar has more than one level to step through. */
  levels: boolean
}

export const tvSettingsKeys = ref<SettingsKeys>({ change: true, reset: true, levels: false })
