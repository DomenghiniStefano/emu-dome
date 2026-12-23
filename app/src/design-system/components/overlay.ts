// What the overlays (Dialog, Menu, Popover) share: where they open, and what takes the first focus.
import type { InjectionKey } from 'vue'

/** Where an overlay opens, by the density around `el`: anchored to its button on the desktop, in
 * the phone's sheet or the TV panel (a Dialog) where there is no pointer (Kit «Menu», «Popover»). */
export const inSheet = (el: Element | null | undefined): boolean =>
  !!el?.closest('[data-density="touch"], [data-layout="tv"]')

/** The phone's density around `el` (the Dialog's sheet and its order of actions). */
export const onPhone = (el: Element | null | undefined): boolean =>
  !!el?.closest('[data-density="touch"]')

/** The phone on its side (Kit «Dialog», DS v2.1): there the sheet is the 480 window
 * (`ed-dialog--landscape`), so a short screen keeps its height for the body. */
export const onSide = (el: Element | null | undefined): boolean =>
  onPhone(el) && window.matchMedia('(orientation: landscape)').matches

/** The first focus inside an overlay's body (Kit «Dialog» «Focus», «Popover», «Menu»): an element
 * marked `data-nav-initial`, the chosen value of a choice, else a Menu's first available item. */
export const INITIAL_FOCUS =
  '[data-nav-initial], [role="radio"][aria-checked="true"], input:checked, :is([role="menuitem"], [role="menuitemcheckbox"]):not([aria-disabled="true"])'

/** What can take the focus in an overlay's body (the first control when nothing is chosen). */
export const FOCUSABLE =
  'button:not([aria-disabled="true"]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

/** Given by a Popover to what it holds: a Dialog opened from inside the panel marks its content
 * `data-over-popover`, and the desktop panel stays open while the focus is in it. A Dialog
 * mounted elsewhere (the TV question, the close question) takes the focus away and closes it. */
export const OVER_POPOVER: InjectionKey<true> = Symbol('overPopover')
