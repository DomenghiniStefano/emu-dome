import type { Component } from 'vue'

/** The one action of a Popover's foot («Ripristina»). */
export interface PopoverAction {
  label: string
  icon?: Component
  /** Ridisegno 27: unavailable for now («Segna tutte come lette» with nothing unread). */
  disabled?: boolean
  run: () => void
}
