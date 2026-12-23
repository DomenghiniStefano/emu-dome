import type { Component } from 'vue'
import type { ButtonEmphasis } from '@/design-system/components/button'

/** The one action of a Popover's foot («Ripristina»). */
export interface PopoverAction {
  label: string
  icon?: Component
  /** Ridisegno 27: unavailable for now («Segna tutte come lette» with nothing unread). */
  disabled?: boolean
  /** Why it is unavailable: the sheet (a Dialog) says it in its `note`, as a Dialog's disabled
   * action asks. */
  note?: string
  /** Its emphasis in the phone's sheet and TV's panel (a Dialog's foot): Medium, the Kit card's
   * Secondary and the bell's frame r13-x03-p; Low where the frame draws it so (the library's
   * filters, r02-l03-p). The desktop panel draws it Low always. */
  sheetEmphasis?: ButtonEmphasis
  run: () => void
}
