// Google Drive sync as the interface sees it (Trello #31): one reactive copy of the backend's
// `CloudStatus` (kept up to date by `cloud://status`), the transfer running (`cloud://progress`),
// the games on Drive and here, the G04 questions waiting, and the G05 question asked before a
// game opens. App.vue starts it once (useCloudEvents); the Cloud section, the game flow, the
// game's details and «Gestisci lo spazio» read `cloud`.
//
// The games list (#190) is ONE read of Drive shared by every screen: `ensureGames` reads it when
// there is none or it is older than `GAMES_MAX_AGE_MS`, else the last one serves; `loadGames`
// reads it again («Aggiorna»); a read already running is joined, never doubled. An action answers
// its own row (`applyGame`), so it never reads the list again. Signing out or another folder
// forgets it (`forgetGames`). It is replaced whole on every change, never changed in place
// (`markRaw`), like the library's.
import { markRaw, reactive } from 'vue'
import {
  emu,
  type CloudGame,
  type CloudGameConflict,
  type CloudProgress,
  type CloudStatus,
  type GameId,
} from '@/emu'
import { isErrorCode } from '@/i18n/labels'
import { reportError } from '@/lib/errors'
import { latest } from '@/lib/latest'
import { library } from '@/lib/library'
import { errorKey } from './cloud'
import { gamesStale } from './cloudGames'

/** G05: a game open on another device. `opened`: the game already runs here (it was opened
 * without the check: at startup, «Open with»), so «Annulla» closes it. */
export interface InUseAsk {
  id: GameId
  title: string
  device: string
  /** Unix ms: open there since. */
  since: number
  opened: boolean
}

export const cloud = reactive({
  /** Null until the first `status` answered. */
  status: null as CloudStatus | null,
  /** The transfer running; null when none is (after its `done`). */
  progress: null as CloudProgress | null,
  /** The game files going up or down (Carica / Scarica), by game, from their first progress to
   * their `done`. Kept apart from `progress`, which a push, a pull or a sync running meanwhile
   * takes over: a row's bar follows its own file only, and stays when the section is left and
   * opened again. */
  transfers: {} as Partial<Record<GameId, CloudProgress>>,
  /** G14: the game whose saves were just copied to Drive (the strip's «Copiati»), for a moment. */
  pushed: null as GameId | null,
  /** The games of the last list read from Drive (`cloud_games`): replaced whole, never changed
   * in place (not deeply reactive). */
  games: markRaw([]) as CloudGame[],
  gamesLoaded: false,
  /** When the list was read (Unix ms); null: not read since the start, the sign-in or a folder
   * change. */
  gamesAt: null as number | null,
  /** A read of the list is running (the first, or a reload over the rows shown). */
  gamesLoading: false,
  /** The first read failed (nothing to show yet): the list offers to read it again. */
  gamesError: null as unknown,
  /** G04: the games with two versions waiting for an answer, the one shown first. */
  conflicts: [] as CloudGameConflict[],
  /** G05: the question shown. */
  inUse: null as InUseAsk | null,
})

// ---- The status ----

// Rule 7: an event is newer than any `status` still answering; only the newest answer counts.
const statusLoads = latest()

/** A status from an event or a command's answer: it replaces ours, and a failure in it is told. */
export function applyStatus(s: CloudStatus) {
  statusLoads.next()
  cloud.status = s
  tellStatusError(s)
}

export async function loadStatus() {
  const fresh = statusLoads.next()
  const s = await emu.cloud.status()
  if (fresh()) {
    cloud.status = s
    tellStatusError(s)
  }
}

// ---- Failures, told once while they last ----
//
// E07 offline, E08 access expired, E09 Drive full… arrive in the status (`error`) and as the
// rejection of the command that met them: the toast says it once while the status keeps it, and
// again only after it cleared and came back. That holds for what the app does by itself (a push
// in the background, a list read again). An action the user started (a button: Carica, Sincronizza
// ora…) always says how it ended, even when it failed the same way as the time before: its
// failure is told by its own rejection (`userAction`), and the status it sends meanwhile tells
// nothing, so it is never told twice.

let told: string | null = null
/** User actions running. */
let acting = 0
/** A status failure kept quiet while an action ran: told after it, if the action did not fail. */
let held: CloudStatus['error'] = null

function tellStatusError(s: CloudStatus) {
  const key = errorKey(s.error)
  if (key !== null && key !== told) {
    if (acting > 0) held = s.error
    else reportError(s.error)
  }
  told = key
}

/** A command's failure: told, unless it is the failure the status already told. */
export function failCloud(e: unknown) {
  if (isErrorCode(e) && e.code === told) {
    console.warn('cloud: already told', e)
    return
  }
  reportError(e)
}

/**
 * Runs a Drive action the user started (`run` applies its answer). Its failure is always told
 * (the same failure again included), once; true when it went through. A failure the status met
 * meanwhile in something else is told after it, when the action itself went through.
 */
export async function userAction(run: () => Promise<unknown>): Promise<boolean> {
  acting++
  let failed = false
  try {
    await run()
    return true
  } catch (e) {
    failed = true
    reportError(e)
    if (isErrorCode(e)) told = e.code
    return false
  } finally {
    acting--
    if (acting === 0) {
      const late = held
      held = null
      if (!failed && late && errorKey(cloud.status?.error ?? null) === errorKey(late)) {
        reportError(late)
      }
    }
  }
}

// ---- Transfers ----

/** How long G14's «Copiati su Google Drive» stays after the push ended. */
export const PUSHED_VISIBLE_MS = 1500
let pushedTimer: number | undefined

export function applyProgress(p: CloudProgress) {
  const before = cloud.progress
  if (p.game !== null) {
    if (p.phase === 'uploading' || p.phase === 'downloading') cloud.transfers[p.game] = p
    else if (p.phase === 'done') delete cloud.transfers[p.game]
  }
  if (p.phase !== 'done') {
    cloud.progress = p
    return
  }
  cloud.progress = null
  if (before?.phase === 'pushing') {
    cloud.pushed = before.game
    window.clearTimeout(pushedTimer)
    pushedTimer = window.setTimeout(() => (cloud.pushed = null), PUSHED_VISIBLE_MS)
  }
}

// ---- Games on Drive ----

const gameLoads = latest()
/** The read running, joined by a second caller. */
let reading: Promise<void> | null = null

async function readGames() {
  const fresh = gameLoads.next()
  cloud.gamesLoading = true
  try {
    const games = await emu.cloud.games()
    if (!fresh()) return
    cloud.games = markRaw(games)
    cloud.gamesLoaded = true
    cloud.gamesAt = Date.now()
    cloud.gamesError = null
  } catch (e) {
    if (fresh() && !cloud.gamesLoaded) cloud.gamesError = e
    throw e
  } finally {
    if (fresh()) cloud.gamesLoading = false
  }
}

/** Reads the list again («Aggiorna»), or joins the read running. The rows shown stay meanwhile
 * (`gamesLoading`); a first read that fails leaves `gamesError` for the list to offer another
 * try. Throws the failure. */
export function loadGames(): Promise<void> {
  if (reading) return reading
  const run = readGames()
  reading = run
  const done = () => {
    if (reading === run) reading = null
  }
  run.then(done, done)
  return run
}

/** The list for a screen that shows it: the last one while fresh, else read (once). */
export function ensureGames(now = Date.now()): Promise<void> {
  if (cloud.gamesLoaded && !gamesStale(cloud.gamesAt, now)) return Promise.resolve()
  return loadGames()
}

/** Forgets the list (signed out, another folder): the next screen reads the new one. */
export function forgetGames() {
  gameLoads.next()
  reading = null
  cloud.games = markRaw([])
  cloud.gamesLoaded = false
  cloud.gamesLoading = false
  cloud.gamesError = null
  cloud.gamesAt = null
}

/** One game's row as an action answered it (Carica / Scarica / Rimuovi, or stopped by its X):
 * it replaces ours; null: nothing of it is left to list. */
export function applyGame(id: GameId, row: CloudGame | null) {
  // A read still running is dropped: this row is newer than its answer.
  if (reading) {
    gameLoads.next()
    reading = null
    cloud.gamesLoading = false
  }
  cloud.games = markRaw(withRow(cloud.games, id, row))
}

/** `games` with the row of `id` replaced by `row` (added when new, taken out when null). */
function withRow(games: readonly CloudGame[], id: GameId, row: CloudGame | null): CloudGame[] {
  if (row === null) return games.filter(x => x.id !== id)
  if (games.some(x => x.id === id)) return games.map(x => (x.id === id ? row : x))
  return [...games, row]
}

/** A game's title: the library's (the name the user gave it), else Drive's list, else its id. */
export function gameTitle(id: GameId): string {
  return (
    library.games.find(g => g.id === id)?.title ?? cloud.games.find(g => g.id === id)?.title ?? id
  )
}

// ---- G04: two versions ----

/** A conflict to ask about (`cloud://conflict`, or the status card's link): a newer question for
 * the same game replaces the one waiting. */
export function askConflict(c: CloudGameConflict) {
  const i = cloud.conflicts.findIndex(x => x.id === c.id)
  if (i >= 0) cloud.conflicts.splice(i, 1, c)
  else cloud.conflicts.push(c)
}

/** The question about `id` is answered, or put off (it stays in the status card). */
export function dropConflict(id: GameId) {
  cloud.conflicts = cloud.conflicts.filter(c => c.id !== id)
}

// ---- G05: open on another device ----

let answer: ((play: boolean) => void) | null = null
/** The game the user chose to play anyway: its own `cloud://in-use` is not asked again. */
let accepted: GameId | null = null

/** Shows G05; resolves with the answer (a newer question answers the older one «Annulla»). */
export function askInUse(ask: InUseAsk): Promise<boolean> {
  answer?.(false)
  cloud.inUse = ask
  return new Promise(resolve => (answer = resolve))
}

export function answerInUse(play: boolean) {
  const id = cloud.inUse?.id ?? null
  cloud.inUse = null
  if (play) accepted = id
  const a = answer
  answer = null
  a?.(play)
}

/** Whether `cloud://in-use` for `id` is still to ask (not already answered «Gioca comunque»). */
export const inUseToAsk = (id: GameId) => id !== accepted

/**
 * G05 before a library game opens: free, here, or the user's «Gioca comunque» → true. Asked only
 * while signed in. A check that fails never keeps the game from opening: the status card and
 * its toast say what is wrong with the sync.
 */
export async function clearToLaunch(game: { id: GameId; title: string }): Promise<boolean> {
  accepted = null
  if (!cloud.status?.signedIn) return true
  let inUse
  try {
    inUse = await emu.cloud.launchCheck(game.id)
  } catch (e) {
    // Deliberate: the open goes on with this device's files; the status tells the failure.
    console.warn('cloud: launch check failed', e)
    return true
  }
  if (inUse.kind !== 'elsewhere') return true
  return askInUse({
    id: game.id,
    title: game.title,
    device: inUse.name,
    since: inUse.since,
    opened: false,
  })
}
