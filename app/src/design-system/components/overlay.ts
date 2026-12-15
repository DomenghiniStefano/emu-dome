// What the overlays (Dialog, Menu, Popover) share: where they open, and what takes the first focus.

/** Where an overlay opens, by the density around `el`: anchored to its button on the desktop, in
 * the phone's sheet or the TV panel (a Dialog) where there is no pointer (Kit «Menu», «Popover»). */
export const inSheet = (el: Element | null | undefined): boolean =>
  !!el?.closest('[data-density="touch"], [data-layout="tv"]')

/** The phone's density around `el` (the Dialog's sheet and its order of actions). */
export const onPhone = (el: Element | null | undefined): boolean =>
  !!el?.closest('[data-density="touch"]')

/** The first focus inside an overlay's body (Kit «Dialog» «Focus», «Popover», «Menu»): an element
 * marked `data-nav-initial`, the chosen value of a choice, else a Menu's first available item. */
export const INITIAL_FOCUS =
  '[data-nav-initial], [role="radio"][aria-checked="true"], input:checked, [role="menuitem"]:not([aria-disabled="true"])'

/** What can take the focus in an overlay's body (the first control when nothing is chosen). */
export const FOCUSABLE =
  'button:not([aria-disabled="true"]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'
