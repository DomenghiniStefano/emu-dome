// The game details' tabs (#120; Screens r03), in their order on screen: «Salvataggi»,
// «Impostazioni» (the game's own settings and its controls, an empty state when it has none),
// «Cheat» (#287, no frame) and «File». Pure.
export const DETAILS_TABS = ['saves', 'settings', 'cheats', 'files'] as const
export type DetailsTab = (typeof DETAILS_TABS)[number]

/** Whether a value Tabs reports is one of the details' tabs. */
export function isDetailsTab(value: unknown): value is DetailsTab {
  return (DETAILS_TABS as readonly unknown[]).includes(value)
}

/**
 * Where the page stays when the tab changes (#191): as it is while the tab row is not stuck at
 * the top yet (`scrollTop` under `stickyTop`, the row's place in the page), else with the row
 * still stuck there and the new tab seen from its top.
 */
export function keptScroll(scrollTop: number, stickyTop: number): number {
  return Math.min(scrollTop, stickyTop)
}
