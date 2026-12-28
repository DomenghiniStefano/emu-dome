import type { Component } from 'vue'
import { cva } from 'class-variance-authority'

/** One section of the app (package DS.md §4 «Navigation»: on the phone Libreria · Notifiche ·
 * Impostazioni, on the desktop and in TV Libreria · Impostazioni; which ones is the app's). */
export interface NavigationItem {
  id: string
  /** Its name, translated. */
  label: string
  /** Its Lucide icon. */
  icon: Component
  /** Ridisegno 2 · 02: what waits behind it (the phone's Notifiche): a number in the red circle on
   * the icon's corner (`ed-nav__badge`, «9+» past 9), also said in the item's name («Notifiche: 2
   * da leggere»); `true`, the dot alone (`ed-nav__badge--dot`). */
  badge?: number | true
}

// Where the phone's section bar sits (touch density only: the desktop's is always the side bar on
// the left, TV's the tabs at the top, decided by the density).
export const NavigationEdge = {
  // Held upright: the tab bar at the bottom, the whole width, in the glass of the bar.
  Bottom: 'bottom',
  // On its side: a column 96 wide on the left (bundle.css `.ed-shell--rail`).
  Left: 'left',
  // Ridisegno 2 · 05: on its side with the camera on the right, the same column on the right (the
  // AppShell's `railEnd`), keeping clear of the notch on its right.
  Right: 'right',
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
        // Ridisegno 2 · 02: the items gathered in the middle, 12 apart (bundle.css 2330-2331).
        [NavigationEdge.Left]:
          'touch:w-auto touch:justify-center touch:gap-3 touch:pt-1 touch:pr-0 touch:pb-nav-bar-bottom-touch touch:pl-safe-left-touch',
        [NavigationEdge.Right]:
          'touch:w-auto touch:justify-center touch:gap-3 touch:pt-1 touch:pr-safe-right-touch touch:pb-nav-bar-bottom-touch touch:pl-0',
      },
      // Ridisegno 2 · 02: two sections (`ed-nav--two`, the desktop's column and TV's tabs: Libreria ·
      // Impostazioni, bundle.css 1952-1953): from the start, TV's tabs 12 apart. Read through `cn()`.
      two: { true: 'justify-start tv:gap-3', false: '' },
    },
    defaultVariants: { edge: NavigationEdge.Bottom, two: false },
  },
)

// An item: icon over name (TV: in a row), `ink-muted`, `ink` under the pointer, with the focus or
// when current. The current one's icon sits on a `selected` pill in `selected-mark`; in TV the
// whole tab is the `selected` pill. A press gives `tonal-hover` (the Kit's `surface-hover`). On the
// phone the items share the width (on its side, the height) and the ring is drawn inside.
export const NAVIGATION_ITEM =
  'group/nav relative flex min-h-nav-item cursor-pointer flex-col items-center justify-center gap-1 rounded-sm border-0 bg-transparent p-1 font-sans text-ink-muted no-underline motion-ok:transition-colors motion-ok:duration-fast motion-ok:ease-out not-aria-[current=page]:nav-focus:text-ink not-aria-[current=page]:pointer-hover:text-ink aria-[current=page]:text-ink active:bg-tonal-hover touch:min-h-(--d-ctl-lg) touch:min-w-0 touch:flex-1 touch:rounded-none touch:px-0 touch:py-1 tv:min-h-(--d-ctl) tv:flex-row tv:gap-3 tv:rounded-full tv:px-7 tv:py-0 tv:aria-[current=page]:bg-selected tv:aria-[current=page]:text-on-selected'

/** An item of the phone's column (on its side): the column's 96, gathered (no share of the
 * height). Read through `cn()` with NAVIGATION_ITEM. */
export const NAVIGATION_RAIL_ITEM = 'touch:w-nav-rail touch:flex-none'

/** The pill around the item's icon (4 · 16 around it) that the current one fills; in TV no pill.
 * A box of its own: the page's `box-sizing: border-box` (styles.css, unlayered) would eat padding
 * set on the icon itself. */
export const NAVIGATION_PILL =
  'relative flex rounded-full px-4 py-1 motion-ok:transition-colors motion-ok:duration-fast motion-ok:ease-out group-aria-[current=page]/nav:bg-selected group-aria-[current=page]/nav:text-selected-mark tv:p-0 tv:group-aria-[current=page]/nav:bg-transparent'

export const NAVIGATION_ICON = 'icon size-(--d-icon-solo) tv:size-(--d-icon)'

/** The item's name: the component's 12 · 500 (TV the `label`), cut with dots on the phone. */
export const NAVIGATION_LABEL =
  'text-caption font-medium whitespace-nowrap touch:max-w-full touch:truncate tv:text-(length:--d-label-fs) tv:leading-(--d-label-lh)'

/** Ridisegno 2 · 02: the red circle on the icon's top right corner (`ed-nav__badge`, bundle.css
 * 2295-2302): the count's look (`badge-count`, on the phone's bar ringed in `surface`), placed on
 * the icon inside its pill (`nav-badge`); the dot alone 8 (`badge-dot`). Hidden from the screen
 * reader: the item's name says the number. */
export const NAVIGATION_BADGE = 'badge-count nav-badge'
export const NAVIGATION_BADGE_DOT = 'badge-count badge-dot nav-badge'

/** TV's shoulder keys at the tabs' sides, 16 from them; not drawn elsewhere. */
export const NAVIGATION_KEY = 'mx-4 hidden tv:inline-flex'
