// The bar at the bottom of the shell for a game's saves going up after it closed (#195): what
// each game's bar is from the `cloud://push` events, when it shows and for how long, and the
// words its failure says. Pure: cloudState.ts keeps the bars, CloudPushBars.vue draws them.
import type { MessageKey } from '@/i18n/typed'
import type { CloudProgress, CloudPushEvent, ErrorCode, GameId } from '@/emu'

/** A push of a closed game, as its bar shows it. */
export interface PushBar {
  id: GameId
  title: string
  state: 'pushing' | 'done' | 'failed'
  /** With `failed`: why. */
  error: ErrorCode | null
  /** When it entered its state (Unix ms). */
  since: number
  /** The user pressed «Riprova»: shown at once, its button turning. */
  retrying: boolean
}

/** A push shorter than this never shows: the bar appears only for one that lasts. */
export const PUSH_BAR_DELAY_MS = 2000
/** How long «Salvataggi su Google Drive» stays. */
export const PUSH_DONE_VISIBLE_MS = 3000

/** `bars` after `e` (at `now`): a game's bar replaced by its newer state, the newest last. */
export function applyPushEvent(
  bars: readonly PushBar[],
  e: CloudPushEvent,
  now: number,
): PushBar[] {
  const before = bars.find(b => b.id === e.id)
  const rest = bars.filter(b => b.id !== e.id)
  const base = { id: e.id, title: e.title, since: now, error: null, retrying: false }
  switch (e.state.kind) {
    case 'started':
      return [...rest, { ...base, state: 'pushing', retrying: before?.retrying ?? false }]
    case 'done':
      return [...rest, { ...base, state: 'done' }]
    case 'failed':
      return [...rest, { ...base, state: 'failed', error: e.state.error }]
  }
}

/** `bars` with the one of `id` turning for its «Riprova» (shown at once). */
export function retrying(bars: readonly PushBar[], id: GameId, now: number): PushBar[] {
  return bars.map(b =>
    b.id === id ? { ...b, state: 'pushing', error: null, since: now, retrying: true } : b,
  )
}

/** Whether `bar` shows at `now`: a push once it lasted, «done» for a moment, a failure until
 * it is dismissed or a later push of that game went through. */
export function barShown(bar: PushBar, now: number): boolean {
  switch (bar.state) {
    case 'pushing':
      return bar.retrying || now - bar.since >= PUSH_BAR_DELAY_MS
    case 'done':
      return now - bar.since < PUSH_DONE_VISIBLE_MS
    case 'failed':
      return true
  }
}

/** The bars still to keep at `now` («done» ones gone once shown). */
export function keptBars(bars: readonly PushBar[], now: number): PushBar[] {
  return bars.filter(b => b.state !== 'done' || barShown(b, now))
}

/** Ms until a bar shows or goes on its own (a push reaching its delay, «done» ending); null:
 * none will. */
export function nextChange(bars: readonly PushBar[], now: number): number | null {
  const at = bars.flatMap(b => {
    if (b.state === 'pushing' && !b.retrying && now - b.since < PUSH_BAR_DELAY_MS)
      return [b.since + PUSH_BAR_DELAY_MS]
    if (b.state === 'done') return [b.since + PUSH_DONE_VISIBLE_MS]
    return []
  })
  return at.length ? Math.max(0, Math.min(...at) - now) : null
}

/** The amount a pushing bar says (`p`, its push's progress), once the first byte went up; null
 * before it (the plan, the marker, Drive's checks, the upload's session: «getting the files
 * ready», the band sweeping), never «0 of 19 MB» standing still (#237). */
export function pushAmount(p: CloudProgress | null): CloudProgress | null {
  return p && p.total > 0 && p.done > 0 ? p : null
}

/** The message key of a failure's second line: the causes the bar words itself, else null (the
 * error's own text then, `errorText`). */
export function failReasonKey(error: ErrorCode | null): MessageKey | null {
  switch (error?.code) {
    case 'cloudOffline':
      return 'cloud.pushBar.reason.offline'
    case 'cloudTimedOut':
      return 'cloud.pushBar.reason.timedOut'
    case 'cloudQuotaFull':
      return 'cloud.pushBar.reason.quotaFull'
    case 'cloudAccessExpired':
    case 'cloudNotSignedIn':
      return 'cloud.pushBar.reason.signedOut'
    default:
      return null
  }
}

/** The bars' column in the Snackbar place: fixed, one under the other, 8 apart. */
export const PUSH_BARS = 'fixed flex-col items-center gap-2'
/** The gap between the column and the toasts above it (toastLift.ts), as `gap-2`, in CSS px. */
export const PUSH_BARS_GAP = 8
