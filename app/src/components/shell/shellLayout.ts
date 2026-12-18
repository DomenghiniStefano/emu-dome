// How the shell lays out a place. Pure: the shell feeds it the current place.
import type { Place } from './sections'

/** Places that sit flush against the Navigation, each column scrolling on its own. */
const FLUSH: readonly Place[] = ['settings', 'controls', 'saves', 'cloud']

/**
 * The content has no padding and does not scroll as a whole (a game's details too, and the TV
 * library, whose shelves run to the screen's edge).
 */
export function isFlush(place: Place, showingDetails: boolean, tv = false): boolean {
  return showingDetails || FLUSH.includes(place) || (tv && place === 'library')
}

/**
 * TV mode (#30): whether the screen has a TV layout of its own (the library's shelves, the
 * settings' column of large rows); the others keep the desk's, scaled up (old-screens/OldScreen.vue).
 */
export function isTvLaidOut(place: Place, showingDetails: boolean): boolean {
  if (showingDetails) return false
  return place === 'library' || place === 'settings' || place === 'saves'
}

/**
 * TV's L / R (#30), once the step has rendered: whether the focus goes to the new section's tab.
 * At an end (no section change) it stays where it was. From the tabs it stays on the tabs. From the
 * page it goes to the tab unless the new section has already taken it: the tab carries
 * `aria-current`, so a section whose content arrives later still takes its own first element
 * (nav.ts `focusInitial(…, { unlessMoved })`).
 */
export function focusTabAfterStep(step: {
  changed: boolean
  fromTabs: boolean
  focusInPage: boolean
}): boolean {
  if (!step.changed) return false
  return step.fromTabs || !step.focusInPage
}
