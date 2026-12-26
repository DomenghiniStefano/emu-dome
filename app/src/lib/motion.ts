// The interface's shared motion (tokens/motion.css): a panel opening and closing, and a page coming
// in. Under «Riduci le animazioni» only the fades are left (styles.css, `motion-ok:`).

/** A panel over the game (the quick menu) opening and closing, through Vue's `<Transition>` on its
 * layer: it rises `rise-enter` while fading in, in `duration-menu`; it leaves the same way,
 * quicker (`duration-menu-out`). The layer moves and its children fade (the panel, the veil): an opacity on the layer
 * would cut the glass's blur off from the game behind until the end, then show it at once. The
 * layer's own duration is the one Vue waits for. */
export const PANEL_ENTER =
  'transition duration-menu ease-out *:transition *:duration-menu *:ease-out'
export const PANEL_LEAVE =
  'transition duration-menu-out ease-out *:transition *:duration-menu-out *:ease-out'
export const PANEL_HIDDEN = '*:opacity-0 motion-ok:translate-y-(--rise-enter)'
/** A leaving panel takes no press and no focus while it fades (`@before-leave`). */
export const inertWhileLeaving = (el: Element) => {
  if (el instanceof HTMLElement) el.inert = true
}

/** A page coming in, on the page's element (the shell's `<main>`, mounted again at each change). */
export const PAGE_IN = 'motion-ok:animate-page-in'
/** The same on each child of a container whose children are the page (the quick menu's panel):
 * only the children mounted anew come in; those that stay (its foot) do not move. */
export const PAGES_IN = '*:motion-ok:animate-page-in'

/** Where a page comes from: 1 forward (from the right), -1 back (from the left), 0 in place. */
export type Travel = -1 | 0 | 1
/** The direction from one place to another in their order (an unknown place: in place). */
export function travel<T>(order: readonly T[], from: T, to: T): Travel {
  const a = order.indexOf(from)
  const b = order.indexOf(to)
  if (a < 0 || b < 0 || a === b) return 0
  return b > a ? 1 : -1
}
/** On an ancestor of the pages: the direction they come in from (`--page-dir`). */
export const travelStyle = (t: Travel) => ({ '--page-dir': String(t) })
