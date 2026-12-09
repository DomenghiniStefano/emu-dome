// The game details' tabs (#120), in their order on screen: «Salvataggi», «Impostazioni» (only
// when the game has settings of its own), «Cheat» (#287) and «Informazioni». Pure.
export const DETAILS_TABS = ['saves', 'settings', 'cheats', 'info'] as const
export type DetailsTab = (typeof DETAILS_TABS)[number]

/** Whether a value Tabs reports is one of the details' tabs. */
export function isDetailsTab(value: unknown): value is DetailsTab {
  return (DETAILS_TABS as readonly unknown[]).includes(value)
}

/** The tabs shown for a game with `overrides` settings of its own. */
export function shownTabs(overrides: number): DetailsTab[] {
  return DETAILS_TABS.filter(tab => tab !== 'settings' || overrides > 0)
}

/** The tab to show: `tab` while it is shown, else «Salvataggi» (the last setting was reset). */
export function tabShown(tab: DetailsTab, shown: readonly DetailsTab[]): DetailsTab {
  return shown.includes(tab) ? tab : 'saves'
}

/**
 * Where the page stays when the tab changes (#191): as it is while the tab row is not stuck at
 * the top yet (`scrollTop` under `stickyTop`, the row's place in the page), else with the row
 * still stuck there and the new tab seen from its top.
 */
export function keptScroll(scrollTop: number, stickyTop: number): number {
  return Math.min(scrollTop, stickyTop)
}
