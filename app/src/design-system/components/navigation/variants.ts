import type { Component } from 'vue'
import { cva } from 'class-variance-authority'

/** One section of the app (Kit «Navigation»: Libreria, Salvataggi, Cloud, Impostazioni). */
export interface NavigationItem {
  id: string
  /** Its name, translated. */
  label: string
  /** Its Lucide icon. */
  icon: Component
}

// Where the phone's section bar sits (touch density only: the desktop's is always the side bar on
// the left, TV's the tabs at the top, decided by the density).
export const NavigationEdge = {
  // Held upright: the tab bar at the bottom, the whole width, in the glass of the bar.
  Bottom: 'bottom',
  // On its side: a column 96 wide on the left (bundle.css `.ed-shell--rail`).
  Left: 'left',
} as const
export type NavigationEdge = (typeof NavigationEdge)[keyof typeof NavigationEdge]

// The bar (bundle.css `.ed-nav`, the v2 rules last): the desktop's side bar, 96 wide, with no
// surface and no edge; the phone's bar in `glass-bar` with the system's insets; TV's tabs in a row.
export const navigationVariants = cva(
  'flex w-nav-rail flex-col items-stretch gap-1 bg-transparent p-1 font-sans touch:glass-bar tv:w-auto tv:flex-row tv:items-center tv:gap-2 tv:p-0',
  {
    variants: {
      edge: {
        [NavigationEdge.Bottom]:
          'touch:w-full touch:flex-row touch:gap-0 touch:pt-1.5 touch:pr-nav-bar-right-touch touch:pb-nav-bar-bottom-touch touch:pl-nav-bar-left-touch',
        // 4 above, 4 and the system's bar below, the system's left inset; the items keep the 96
        // (NAVIGATION_RAIL_ITEM).
        [NavigationEdge.Left]:
          'touch:w-auto touch:pt-1 touch:pr-0 touch:pb-nav-bar-bottom-touch touch:pl-safe-left-touch',
      },
    },
    defaultVariants: { edge: NavigationEdge.Bottom },
  },
)

// An item: icon over name (TV: in a row), `ink-muted`, `ink` under the pointer, with the focus or
// when current. The current one's icon sits on a `selected` pill in `selected-mark`; in TV the
// whole tab is the `selected` pill. A press gives `tonal-hover` (the Kit's `surface-hover`). On the
// phone the items share the width (on its side, the height) and the ring is drawn inside.
export const NAVIGATION_ITEM =
  'group/nav relative flex min-h-nav-item cursor-pointer flex-col items-center justify-center gap-1 rounded-sm border-0 bg-transparent p-1 font-sans text-ink-muted no-underline motion-ok:transition-colors motion-ok:duration-fast motion-ok:ease-out not-aria-[current=page]:nav-focus:text-ink not-aria-[current=page]:pointer-hover:text-ink aria-[current=page]:text-ink active:bg-tonal-hover touch:min-h-(--d-ctl-lg) touch:min-w-0 touch:flex-1 touch:rounded-none touch:px-0 touch:py-1 tv:min-h-(--d-ctl) tv:flex-row tv:gap-3 tv:rounded-full tv:px-7 tv:py-0 tv:aria-[current=page]:bg-selected tv:aria-[current=page]:text-on-selected'

/** An item of the phone's column (on its side): the column's 96. */
export const NAVIGATION_RAIL_ITEM = 'touch:w-nav-rail'

/** The pill around the item's icon (4 · 16 around it) that the current one fills; in TV no pill.
 * A box of its own: the page's `box-sizing: border-box` (styles.css, unlayered) would eat padding
 * set on the icon itself. */
export const NAVIGATION_PILL =
  'flex rounded-full px-4 py-1 motion-ok:transition-colors motion-ok:duration-fast motion-ok:ease-out group-aria-[current=page]/nav:bg-selected group-aria-[current=page]/nav:text-selected-mark tv:p-0 tv:group-aria-[current=page]/nav:bg-transparent'

export const NAVIGATION_ICON = 'icon size-(--d-icon-solo) tv:size-(--d-icon)'

/** The item's name: the component's 12 · 500 (TV the `label`), cut with dots on the phone. */
export const NAVIGATION_LABEL =
  'text-caption font-medium whitespace-nowrap touch:max-w-full touch:truncate tv:text-(length:--d-label-fs) tv:leading-(--d-label-lh)'

/** TV's shoulder keys at the tabs' sides, 16 from them; not drawn elsewhere. */
export const NAVIGATION_KEY = 'mx-4 hidden tv:inline-flex'
