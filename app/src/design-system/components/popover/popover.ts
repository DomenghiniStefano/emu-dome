import type { Component } from 'vue'

/** The one action of a Popover's foot («Ripristina»). */
export interface PopoverAction {
  label: string
  icon?: Component
  run: () => void
}
