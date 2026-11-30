// Opening a game another device has (#195): what the check before the open (`cloud_launch_check`)
// means at each step of the wait. Pure: cloudState.ts's `clearToLaunch` runs it.
//
//   free / here ─────────────────────────────▶ open (the pull before launch brings the saves)
//   closing (its saves going up there) ──────▶ wait, checking again every POLL_MS
//   open there ──▶ G05: «Annulla» · «Gioca comunque» · «Aspetta» ──▶ wait (then as above)
//   not uploaded there ──▶ «Su Drive ci sono salvataggi più vecchi»: «Annulla» · «Gioca comunque»
//
// While it waits, «Gioca senza aspettare» opens the game with this device's saves and «Annulla»
// (or B) opens nothing.
import type { CloudInUse } from '@/emu'

/** How often the wait checks the other device's marker again (one light request). */
export const POLL_MS = 3000
/** Checks in a row that fail before the wait gives up and the game opens (as a check that
 * fails before the open: the sync's status tells what is wrong). */
export const POLL_FAILURES = 3

/** What the wait is for: the other device still playing, or its saves going up. */
export type WaitReason = 'open' | 'closing'

export type LaunchStep =
  | { kind: 'open' }
  | { kind: 'askOpen'; device: string; since: number }
  | { kind: 'askNotUploaded'; device: string; closed: number }
  | { kind: 'wait'; reason: WaitReason; device: string; done: number; total: number }

/** The step for the check's answer `inUse`; `waiting`: the user chose «Aspetta» already, so a
 * device still playing is waited for instead of asked about again. */
export function launchStep(inUse: CloudInUse, waiting: boolean): LaunchStep {
  switch (inUse.kind) {
    case 'free':
    case 'here':
      return { kind: 'open' }
    case 'closing':
      return {
        kind: 'wait',
        reason: 'closing',
        device: inUse.name,
        done: inUse.done,
        total: inUse.total,
      }
    case 'elsewhere':
      return waiting
        ? { kind: 'wait', reason: 'open', device: inUse.name, done: 0, total: 0 }
        : { kind: 'askOpen', device: inUse.name, since: inUse.since }
    case 'notUploaded':
      return { kind: 'askNotUploaded', device: inUse.name, closed: inUse.closed }
  }
}

/** How far the other device's push is, 0–100; null while its size is not known. */
export function waitShare(done: number, total: number): number | null {
  if (total <= 0) return null
  return Math.min(100, Math.max(0, (done / total) * 100))
}
