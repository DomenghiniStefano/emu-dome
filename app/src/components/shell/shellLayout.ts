// How the shell moves the focus between its sections. Pure: the shell feeds it the step.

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
