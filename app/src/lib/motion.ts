// The interface's shared motion (tokens/motion.css): a panel opening and closing, and a page coming
// in. Under «Riduci le animazioni» only the fades are left (styles.css, `motion-ok:`).

/** The quick menu opening and closing, through Vue's `<Transition>` on its layer (bundle.css
 * «Movimento del menu», `ed-enter-sheet` / `ed-enter-drawer`): the phone's sheet comes up from the
 * bottom edge, the side panel in from the right edge, moving only, in `duration-menu`; it leaves
 * the same way, quicker (`duration-menu-out`). The form is read from the panel inside
 * (`data-qm`). Under «Riduci le animazioni» a fade only. */
export const PANEL_ENTER = 'transition duration-menu ease-out'
export const PANEL_LEAVE = 'transition duration-menu-out ease-out'
export const PANEL_HIDDEN =
  'opacity-0 motion-ok:opacity-100 motion-ok:has-[[data-qm=sheet]]:translate-y-full motion-ok:has-[[data-qm=drawer]]:translate-x-full'
/** A leaving panel takes no press and no focus while it fades (`@before-leave`). */
export const inertWhileLeaving = (el: Element) => {
  if (el instanceof HTMLElement) el.inert = true
}

/** A level coming in on each child of a container whose children are the level (the quick menu's
 * panel; bundle.css `ed-enter-page` / `ed-enter-page-back`, the direction from `travelStyle`): only the children mounted anew come in; those that stay (its foot) do not move. The
 * shell's pages change through components/shell/pageMotion.ts (Ridisegno 2 · 05). */
export const PAGES_IN = '*:motion-ok:animate-page-in'

/** Where a page comes from: 1 forward (from the right), -1 back (from the left), 0 in place. */
export type Travel = -1 | 0 | 1
/** On an ancestor of the pages: the direction they come in from (`--page-dir`). */
export const travelStyle = (t: Travel) => ({ '--page-dir': String(t) })
