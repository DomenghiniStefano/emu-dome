// The pages one step below C01 «Controller e tastiera» (package SCHERMATE.md «09 · Controller»):
// remap (C02), shortcuts (C03), sticks and triggers (C04), each opened from a row of the hub.
import type { PadFamily } from '@/emu'

export const ControlsPage = {
  Remap: 'remap',
  Shortcuts: 'shortcuts',
  Sticks: 'sticks',
} as const
export type ControlsPage = (typeof ControlsPage)[keyof typeof ControlsPage]

/** Whether a device has the page: the keyboard only remaps (its shortcuts are fixed, listed on
 * the hub, and it has no sticks). */
export const hasPage = (family: PadFamily, page: ControlsPage): boolean =>
  family !== 'keyboard' || page === ControlsPage.Remap

/** The page to keep once the page shown changed: a page that stops being shown (its controller
 * gone, the keyboard taking its place) is closed, so the hub stays when the controller comes back
 * or another device is picked. A page not shown yet (an arrival waiting for the devices) is kept. */
export const pageAfter = (
  page: ControlsPage | null,
  shownNow: ControlsPage | null,
  shownBefore: ControlsPage | null,
): ControlsPage | null => (shownNow === null && shownBefore !== null ? null : page)
