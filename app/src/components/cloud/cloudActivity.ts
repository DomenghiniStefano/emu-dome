// The Cloud's «Attività» (frames r10-y06): what the sync did, from the notification centre's
// notices about it (a sync done, saves not uploaded, two versions, a game played elsewhere),
// newest first. EmuDome keeps no other log of the sync, so this is the one the user can read. Pure.
import type { Notification } from '@/emu'

type Kind = Notification['notice']['kind']
const CLOUD_KINDS: ReadonlySet<Kind> = new Set<Kind>([
  'syncDone',
  'savesNotUploaded',
  'savesConflict',
  'playedElsewhere',
])

/** The notices about the sync, newest first. */
export function cloudActivity(list: readonly Notification[]): Notification[] {
  return list.filter(n => CLOUD_KINDS.has(n.notice.kind)).sort((a, b) => b.at - a.at)
}
