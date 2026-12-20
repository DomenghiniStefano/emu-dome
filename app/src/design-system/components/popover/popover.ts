import type { Component } from 'vue'

/** The one action of a Popover's foot («Ripristina»). */
export interface PopoverAction {
  label: string
  icon?: Component
  /** Ridisegno 27: unavailable for now («Segna tutte come lette» with nothing unread). */
  disabled?: boolean
  /** Why it is unavailable: the sheet (a Dialog) says it in its `note`, as a Dialog's disabled
   * action asks. */
  note?: string
  run: () => void
}
