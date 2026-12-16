// ScopeBar's level type.
import type { SelectOption } from '@/design-system/components/select'

/** One level of a ScopeBar. */
export interface ScopeLevel {
  value: string
  /** «Tutti i giochi», «Questo gioco»; the console's level shows its Select instead. */
  name: string
  /** The phone's shorter name («Tutti», «Gioco»). */
  short?: string
  /** The line under the name («Il valore di partenza», the game's whole name). */
  hint?: string
  /** The console's level: the consoles its Select chooses from. */
  consoles?: readonly SelectOption[]
}
