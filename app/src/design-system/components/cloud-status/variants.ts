// The Cloud's state (package DS.md §4 «AppShell», `ed-cloud` with `data-state`, bundle.css
// 2305-2316): always in view while the Cloud is connected, absent without it.
import { CloudAlert, CloudCheck, CloudOff, CloudSync } from '@lucide/vue'

/** The four states, the package's `data-state` values. */
export const CloudState = {
  // Synced: `cloud-check`.
  Ok: 'ok',
  // Syncing now: `cloud-sync`, pulsing gently, stopped by «Riduci le animazioni» (`motion-ok:`).
  Sync: 'sync',
  // Google Drive not reachable: `cloud-off`.
  Offline: 'offline',
  // Something to do (access expired, Drive full, two versions): `cloud-alert` in `warning`.
  Attention: 'attention',
} as const
export type CloudState = (typeof CloudState)[keyof typeof CloudState]

/** Each state's icon (the button, TV's label, a list's Cloud row). */
export const CLOUD_ICONS = {
  [CloudState.Ok]: CloudCheck,
  [CloudState.Sync]: CloudSync,
  [CloudState.Offline]: CloudOff,
  [CloudState.Attention]: CloudAlert,
} as const

/** The IconButton (a Low icon alone), not drawn in TV; `attention` in `warning`, under the pointer
 * too; `sync`'s icon pulses where movement is allowed. */
export const CLOUD_BUTTON = 'tv:hidden'
export const CLOUD_ATTENTION = 'text-warning pointer-hover:text-warning'
export const CLOUD_SYNC = 'motion-ok:cloud-pulse'
// TV's label beside the controller's name (`ed-shell__device ed-cloud`) is AppShell's SHELL_DEVICE:
// the caption at 500, `ink-muted` (`warning` when it needs attention); never focused.
