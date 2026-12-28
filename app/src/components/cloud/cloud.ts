// The Cloud section's decisions as pure functions (Trello #31, #190): the saves' status line,
// the Drive space, how long a game has been open elsewhere (G05), how far a transfer is and which
// X stops it. The games' two views are cloudGames.ts's. Everything comes from the backend's
// `CloudStatus` / `CloudGame` / `CloudProgress`: nothing here decides what is synced.
import type { MessageKey } from '@/i18n/typed'
import type {
  CloudAccount,
  CloudGame,
  CloudPhase,
  CloudProgress,
  CloudStatus,
  ErrorCode,
  GameId,
} from '@/emu'
import type { CoverGame } from '@/components/cover/GameCover.vue'
import { CloudState } from '@/design-system/components/cloud-status'

/** Which Google account is signed in, under «Account Google collegato»: its name and email (one
 * of them when only one is known, the email once when it is the name too); nothing in streamer
 * mode (`streamer`) or when neither is known. */
export function accountLine(account: CloudAccount | null, streamer: boolean): string | null {
  if (streamer || !account) return null
  const parts = [account.name, account.email].filter((p): p is string => !!p)
  const shown = [...new Set(parts)]
  return shown.length ? shown.join(' · ') : null
}

/** A transfer running, as the status line names it. */
export interface TransferLine {
  kind: 'transfer'
  phase: Exclude<CloudPhase, 'done'>
  /** The game it moves (null: a whole sync between two games). */
  game: GameId | null
  /** Its title as the backend named it; null: none named (the caller looks it up). */
  title: string | null
  /** 0–100 once its size is known; null before (no bar then, only the words). */
  share: number | null
  /** Its X can stop it. */
  cancellable: boolean
  /** In a sync of several games: this one's place among them, from 1, and how many. */
  step: number | null
  steps: number | null
}

/** The one status line of the Cloud section, most pressing first. */
export type StatusLine =
  | TransferLine
  | { kind: 'busy' }
  | { kind: 'error'; error: ErrorCode }
  | { kind: 'conflicts'; n: number }
  | { kind: 'pending'; n: number }
  | { kind: 'synced'; at: number; games: number }
  | { kind: 'never' }

/** What the status line says, from what this device knows (no call to Drive): the transfer
 * running (what it moves, which game of how many, how far), else a run with no transfer of its
 * own (an account read, an answer to G04), then a failure, then the games to choose, then the
 * games not on Drive yet, then the saves safe with when and how many games (or never synced). */
export function statusLine(s: CloudStatus, p: CloudProgress | null): StatusLine {
  if (p && p.phase !== 'done') {
    return {
      kind: 'transfer',
      phase: p.phase,
      game: p.game,
      title: p.title,
      share: transferShare(p),
      cancellable: p.cancellable,
      step: p.step,
      steps: p.steps,
    }
  }
  if (s.syncing) return { kind: 'busy' }
  if (s.error) return { kind: 'error', error: s.error }
  if (s.conflicts.length) return { kind: 'conflicts', n: s.conflicts.length }
  if (s.pending.length) return { kind: 'pending', n: s.pending.length }
  return s.lastSync === null
    ? { kind: 'never' }
    : { kind: 'synced', at: s.lastSync, games: s.syncedGames }
}

/** The message key of a transfer's words (its title filled in by the caller). */
export function transferKey(t: TransferLine): MessageKey {
  if (t.phase === 'syncing') return t.game ? 'cloud.transfer.syncingGame' : 'cloud.transfer.syncing'
  // A pull first checks Drive: «downloading» only once it knows of something to download (its
  // total told, #197); saves already equal on both sides are never downloaded.
  if (t.phase === 'pulling' && t.share === null) return 'cloud.transfer.checking'
  return `cloud.transfer.${t.phase}`
}

/** Which transfer the X stops (`emu.cloud.cancel`): a sync is stopped whole, whichever game it is
 * on (null); a game file by its game. */
export const cancelTarget = (t: Pick<TransferLine, 'phase' | 'game'>): GameId | null =>
  t.phase === 'syncing' ? null : t.game

/** The Drive space bar: shares of the whole space (0–1) and the byte counts its labels show. */
export interface SpaceBar {
  /** EmuDome's own files, as a share of the space. */
  emudome: number
  /** Everything else of the account (Drive, Gmail, Photos), as a share of the space. */
  other: number
  emudomeBytes: number
  otherBytes: number
  /** Bytes still free; null with no limit. */
  free: number | null
  /** The account's space; null = unlimited (some Workspace accounts). */
  limit: number | null
}

const share = (part: number, whole: number) => Math.min(1, Math.max(0, part / whole))

/** The bar from the last measure; null until Drive answered one. */
export function spaceBar(s: CloudStatus): SpaceBar | null {
  if (!s.quota) return null
  const { usage, limit } = s.quota
  const emudomeBytes = Math.min(Math.max(0, s.emudomeBytes ?? 0), usage)
  const otherBytes = Math.max(0, usage - emudomeBytes)
  if (limit === null || limit <= 0)
    return { emudome: 0, other: 0, emudomeBytes, otherBytes, free: null, limit: null }
  const emudome = share(emudomeBytes, limit)
  return {
    emudome,
    // Never past the bar's end, whatever Drive counted.
    other: Math.min(1 - emudome, share(otherBytes, limit)),
    emudomeBytes,
    otherBytes,
    free: Math.max(0, limit - usage),
    limit,
  }
}

/** What a row of the games offers: the file up, the file down, the file off Drive (its saves
 * stay). */
export type GameAction = 'upload' | 'download' | 'remove'

/** G05 «Da N minuti»: whole minutes since `since`, at least 1. */
export function minutesSince(since: number, now = Date.now()): number {
  return Math.max(1, Math.round((now - since) / 60_000))
}

/** How far a transfer is, 0–100; null while its size is not known (nothing measured yet). */
export function transferShare(p: CloudProgress | null): number | null {
  if (!p || p.total <= 0) return null
  return Math.min(100, Math.max(0, (p.done / p.total) * 100))
}

/** The progress of a transfer of `game` in `phase`, if that is the one running. */
export function progressOf(
  p: CloudProgress | null,
  phase: CloudProgress['phase'],
  game: GameId | null,
): CloudProgress | null {
  return p && p.phase === phase && (game === null || p.game === game) ? p : null
}

/**
 * The Cloud's state in the shell (package DS.md §4 «AppShell», `ed-cloud` `data-state`): nothing
 * without a connected Cloud (not signed in); `sync` while a transfer or a sync runs; `offline`
 * when Google Drive cannot be reached (E07); `attention` for anything that asks the user (another
 * failure, such as access expired E08 or Drive full E09, two versions to choose, a folder to
 * choose); else `ok`.
 */
export function cloudStateOf(s: CloudStatus | null, p: CloudProgress | null): CloudState | null {
  if (!s?.signedIn) return null
  if ((p && p.phase !== 'done') || s.syncing) return CloudState.Sync
  if (s.error?.code === 'cloudOffline') return CloudState.Offline
  if (s.error || s.conflicts.length > 0 || s.chooseFolder) return CloudState.Attention
  return CloudState.Ok
}

/**
 * What a screen reader is told when the Cloud's state changes (the shell's live region): a sync
 * starting, and how it ended; nothing for other changes, nor while there is no Cloud.
 */
export function cloudToSay(before: CloudState | null, now: CloudState | null): CloudState | null {
  if (now === null || now === before) return null
  if (now === CloudState.Sync || before === CloudState.Sync) return now
  return null
}

/** What a cover shows of a Drive game: the library's own row when this device has it, else its
 * title on the neutral surface (Drive knows no colour or picture). */
export function coverOf(g: CloudGame, own: CoverGame | undefined): CoverGame {
  return (
    own ?? {
      console: g.console,
      title: g.title,
      colour: 'var(--surface-raised)',
      cover: 'generated',
      coverUrl: null,
    }
  )
}

/** The failures the status card writes out as a title and what to do (r10-y02: E07 offline, E08
 * access expired, E09 Drive full); any other is its error's own text. */
export type BannerError = 'offline' | 'expired' | 'full'

export function bannerError(e: ErrorCode): BannerError | null {
  if (e.code === 'cloudOffline') return 'offline'
  if (e.code === 'cloudAccessExpired') return 'expired'
  if (e.code === 'cloudQuotaFull') return 'full'
  return null
}

/** A cloud error's identity, for telling it once while it lasts (E07 / E08 / E09). */
export const errorKey = (e: ErrorCode | null): string | null => (e ? e.code : null)

/** Whether the focus is on the Cloud section's tabs or in their panel (inside `root`), so L1 / R1
 * moves it to the shown tab: read before the change, while the panel that goes still holds it. */
export const focusOnTabs = (root: HTMLElement | null, focus: Element | null): boolean =>
  !!root &&
  !!focus &&
  root.contains(focus) &&
  !!focus.closest('[role="tablist"], [role="tabpanel"]')

/** Whether `focus` is in `block` with no control of the block below it (its last row), so ↓
 * leaves the block. The block's controls are its buttons, links and fields. */
export function lastRowOf(block: HTMLElement | null, focus: HTMLElement): boolean {
  if (!block?.contains(focus)) return false
  const bottom = focus.getBoundingClientRect().bottom
  const controls = 'button, a[href], input'
  const usable = ':not(:disabled):not([aria-disabled="true"])'
  return ![...block.querySelectorAll<HTMLElement>(`:is(${controls})${usable}`)].some(
    el => el !== focus && el.getBoundingClientRect().top >= bottom - 2,
  )
}

/** The shown panel when the focus is on one of the Cloud section's tabs (inside `root`), for ↓
 * to enter it; null when the focus is anywhere else. */
export function panelUnderTab(root: HTMLElement | null, focus: Element | null): HTMLElement | null {
  if (!root || !focus || !root.contains(focus) || focus.getAttribute('role') !== 'tab') return null
  return root.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden])')
}
