/** Ridisegno 2 · 02: the number in the red circle on an icon (`ed-btn__badge`, `ed-nav__badge`):
 * «9+» past 9 (package DS.md §4 «Button»). */
export const iconBadgeText = (n: number): string => (n > 9 ? '9+' : String(n))
