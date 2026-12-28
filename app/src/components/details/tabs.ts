// The game details' tabs (#120; package SCHERMATE.md «03 · Scheda del gioco»), in their order on
// screen: «Salvataggi», «Trucchi» (#287, always there), «Impostazioni» (the game's own settings,
// its controls at the end) and «File». Pure.
export const DETAILS_TABS = ['saves', 'cheats', 'settings', 'files'] as const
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
