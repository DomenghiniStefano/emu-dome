// Google Drive sync as the interface sees it (Trello #31): one reactive copy of the backend's
// `CloudStatus` (kept up to date by `cloud://status`), the transfer running (`cloud://progress`),
// the games on Drive and here, the G04 questions waiting, and the G05 question asked before a
// game opens. App.vue starts it once (useCloudEvents); the Cloud section, the game flow, the
// game's details and «Spazio» read `cloud`.
//
// After a game closed (#195): the bar of its saves going up (`cloud://push`, pushBar.ts), and
// before a game opens the wait for another device that still has it or is still pushing its saves
// (launchWait.ts), shown in the starting scene.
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
  type CloudInUse,
  type CloudProgress,
  type CloudPushEvent,
  type CloudStatus,
  type GameId,
} from '@/emu'
import { isErrorCode } from '@/i18n/labels'
import { reportError } from '@/lib/errors'
import { latest } from '@/lib/latest'
import { library } from '@/lib/library'
import { bannerError, errorKey, statusLine } from './cloud'
import { gamesStale } from './cloudGames'
import { launchStep, POLL_FAILURES, POLL_MS, type WaitReason } from './launchWait'
import { applyPushEvent, keptBars, retrying, type PushBar } from './pushBar'

/** G05: a game open on another device (`open`, since `at`), or closed there with its saves not
 * on Drive (`notUploaded`, closed at `at`). `opened`: the game already runs here (it was opened
 * without the check: at startup, «Open with»), so «Annulla» closes it and there is no «Aspetta». */
export interface InUseAsk {
  id: GameId
  title: string
  kind: 'open' | 'notUploaded'
  device: string
  /** Unix ms: open there since, or closed there at. */
  at: number
  opened: boolean
}

/** G05's answer: open it here, open nothing, or wait for the other device (#195). */
export type InUseAnswer = 'play' | 'cancel' | 'wait'

/** The starting scene waiting for another device (#195): still playing (`open`), or its saves
 * going up (`closing`, `done` of `total` bytes). */
export interface LaunchWait {
  id: GameId
  reason: WaitReason
  device: string
  done: number
  total: number
}

export const cloud = reactive({
  /** Null until the first `status` answered. */
  status: null as CloudStatus | null,
  /** `cloud_status` (the credential store asked) or «Esci» answered for the status held: only
   * then is a «signed out» in it the truth (`signInState`, #403). */
  statusChecked: false,
  /** The transfer running; null when none is (after its `done`). */
  progress: null as CloudProgress | null,
  /** The game files going up or down (Carica / Scarica), by game, from their first progress to
   * their `done`. Kept apart from `progress`, which a push, a pull or a sync running meanwhile
   * takes over: a row's bar follows its own file only, and stays when the section is left and
   * opened again. */
  transfers: {} as Partial<Record<GameId, CloudProgress>>,
  /** The saves of a game going up (its push), by game, from its first progress to its `done`:
   * kept apart from `progress` for the same reason, so a push's bar (#195) follows its own bytes
   * while a game file moves meanwhile (#237). */
  pushes: {} as Partial<Record<GameId, CloudProgress>>,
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
  /** The starting scene's wait for another device (#195); null: none. */
  launchWait: null as LaunchWait | null,
  /** The bars of the saves going up after a game closed (#195), the newest last. */
  pushBars: [] as PushBar[],
})

// ---- The status ----

// Rule 7: an event is newer than any `status` still answering; only the newest answer counts.
const statusLoads = latest()

/** Whether this device is signed in to Google, as far as the interface knows (#403). */
export type SignInState = 'unknown' | 'in' | 'out'

/**
 * The sign-in state the Cloud section decides on. «Signed in» is trusted wherever it comes from.
 * «Signed out» only once `checked`: the backend's flag starts false until the credential store was
 * asked, so a status that says signed out before `cloud_status` answered (an event, a status held
 * from before) may only mean it is not known yet. Unknown shows the loading, never the invite.
 */
export function signInState(status: CloudStatus | null, checked: boolean): SignInState {
  if (status === null) return 'unknown'
  if (status.signedIn) return 'in'
  return checked ? 'out' : 'unknown'
}

/**
 * A status from an event or a command's answer: it replaces ours, and a failure in it is told.
 * `confirmed`: the answer of «Esci», which is the truth about the sign-in; any other «signed out»
 * is doubted (`cloud.statusChecked`) and asked again of the credential store.
 */
export function applyStatus(s: CloudStatus, confirmed = false) {
  statusLoads.next()
  const wasIn = cloud.status?.signedIn === true
  cloud.status = s
  if (s.signedIn || confirmed) cloud.statusChecked = true
  else if (wasIn) cloud.statusChecked = false
  tellStatusError(s)
  // The read that was coming was just made stale: a doubt needs its own answer.
  if (!cloud.statusChecked) {
    loadStatus().catch(failCloud)
  }
}

/** The Cloud section opens: a signed-out look is held back (loading) until `cloud_status`
 * answers; a signed-in one stays on screen meanwhile. */
export function doubtSignedOut() {
  if (!cloud.status?.signedIn) cloud.statusChecked = false
}

/** Reads the status from the backend, which asks the credential store again: its answer is the
 * one that tells signed in from signed out. A failure is thrown (and the screen stops waiting). */
export async function loadStatus() {
  const fresh = statusLoads.next()
  try {
    const s = await emu.cloud.status()
    if (fresh()) {
      cloud.status = s
      cloud.statusChecked = true
      tellStatusError(s)
    }
  } catch (e) {
    if (fresh()) cloud.statusChecked = true
    throw e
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

// One message per state (a10-005, 020, 022): while the Cloud page's status card is on screen and
// says offline, expired or full, that failure is not also a toast. An action the user started keeps its toast
// when the card already said it before the press: nothing on screen would change.

/** Status cards the user can see: a card under a sub-page is not one. */
let cards = 0

/** The Cloud page shows its status card; call the answer when it is covered or leaves. */
export function coverStatusError(): () => void {
  cards++
  return () => {
    cards--
  }
}

/** The failure the status card says now (offline, expired, full), null while it says none: also
 * while it says what is moving instead of the failure. */
export function cardError() {
  const s = cloud.status
  if (s?.signedIn !== true || statusLine(s, cloud.progress).kind !== 'error') return null
  return s.error !== null && bannerError(s.error) !== null ? s.error : null
}

const onCard = (e: unknown) => cards > 0 && isErrorCode(e) && cardError()?.code === e.code

let told: string | null = null
/** User actions running. */
let acting = 0
/** A status failure kept quiet while an action ran: told after it, if the action did not fail. */
let held: CloudStatus['error'] = null

function tellStatusError(s: CloudStatus) {
  const key = errorKey(s.error)
  if (key !== null && key !== told) {
    if (acting > 0) held = s.error
    else if (!onCard(s.error)) reportError(s.error)
  }
  told = key
}

/** A command's failure: told, unless it is the failure the status already told or the card
 * shows. */
export function failCloud(e: unknown) {
  if (onCard(e)) return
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
  const before = cloud.status?.error?.code
  let failed = false
  try {
    await run()
    return true
  } catch (e) {
    failed = true
    if (!onCard(e) || (isErrorCode(e) && e.code === before)) reportError(e)
    if (isErrorCode(e)) told = e.code
    return false
  } finally {
    acting--
    if (acting === 0) {
      const late = held
      held = null
      const still = errorKey(cloud.status?.error ?? null) === errorKey(late)
      if (!failed && late && still && !onCard(late)) {
        reportError(late)
      }
    }
  }
}

// ---- Transfers ----

export function applyProgress(p: CloudProgress) {
  if (p.game !== null) {
    if (p.phase === 'uploading' || p.phase === 'downloading') cloud.transfers[p.game] = p
    else if (p.phase === 'pushing') cloud.pushes[p.game] = p
    else if (p.phase === 'done') {
      delete cloud.transfers[p.game]
      delete cloud.pushes[p.game]
    }
  }
  if (p.phase !== 'done') {
    cloud.progress = p
    return
  }
  cloud.progress = null
}

/** The progress of `id`'s push of saves, for its bar; null when none is running. */
export function pushProgress(id: GameId): CloudProgress | null {
  return cloud.pushes[id] ?? null
}

// ---- The saves going up after a game closed (#195) ----

let barTimer: number | undefined

/** `cloud://push`: a game's bar takes its newer state. A failure is told on its bar only (the
 * status that follows carries the same failure: not told again as a toast). */
export function applyPush(e: CloudPushEvent, now = Date.now()) {
  if (e.state.kind === 'failed') told = e.state.error.code
  cloud.pushBars = applyPushEvent(cloud.pushBars, e, now)
}

/** The bars still to keep (a «done» one goes once it was shown long enough). */
export function tidyPushBars(now = Date.now()) {
  const kept = keptBars(cloud.pushBars, now)
  if (kept.length !== cloud.pushBars.length) cloud.pushBars = kept
}

/** The user closed a failed push's bar: the game stays pending (the Cloud section says so). */
export function dismissPushBar(id: GameId) {
  cloud.pushBars = cloud.pushBars.filter(b => b.id !== id)
}

/**
 * «Riprova» on a failed push's bar: the game's saves go up again; its bar turns at once and
 * follows the push on `cloud://push`. A refusal before the push started (signed out, the game
 * open again) is told on the bar as its failure.
 */
export async function retryPush(id: GameId) {
  cloud.pushBars = retrying(cloud.pushBars, id, Date.now())
  try {
    await emu.cloud.gamePush(id)
  } catch (e) {
    const bar = cloud.pushBars.find(b => b.id === id)
    // The push ran and failed: its bar already says why.
    if (bar?.state === 'failed') return
    // No bar to tell it (the notification centre's «Riprova», #386): told as any failure.
    if (!isErrorCode(e) || !bar) reportError(e)
    if (bar && isErrorCode(e)) {
      told = e.code
      cloud.pushBars = cloud.pushBars.map(b =>
        b.id === id ? { ...b, state: 'failed', error: e, retrying: false } : b,
      )
    }
  }
}

/** Runs `tick` when a bar next shows or goes by itself (one timer for them all). */
export function schedulePushBars(next: number | null, tick: () => void) {
  window.clearTimeout(barTimer)
  if (next !== null) barTimer = window.setTimeout(tick, next)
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

let answer: ((a: InUseAnswer) => void) | null = null
/** The game the user chose to play anyway: its own `cloud://in-use` is not asked again. */
let accepted: GameId | null = null

/** Shows G05; resolves with the answer (a newer question answers the older one «Annulla»). */
export function askInUse(ask: InUseAsk): Promise<InUseAnswer> {
  answer?.('cancel')
  cloud.inUse = ask
  return new Promise(resolve => (answer = resolve))
}

export function answerInUse(a: InUseAnswer) {
  // Answered already (the dialog closes on the first press): a second press changes nothing,
  // so `accepted` keeps the game the user chose to play.
  if (answer === null) return
  const id = cloud.inUse?.id ?? null
  cloud.inUse = null
  if (a === 'play') accepted = id
  const resolve = answer
  answer = null
  resolve?.(a)
}

/** Whether `cloud://in-use` for `id` is still to ask (not already answered «Gioca comunque»). */
export const inUseToAsk = (id: GameId) => id !== accepted

// ---- The wait for another device (#195) ----

/** What ends a pause of the wait: its time, or the user. */
type WaitEnd = 'tick' | 'skip' | 'cancel'
let waitEnd: ((end: WaitEnd) => void) | null = null
// Rule 7: a newer open (or the user leaving the wait) makes an older wait's answers stale.
const launches = latest()

/** Waits `ms`, or less if the user answers the wait. */
function pause(ms: number): Promise<WaitEnd> {
  return new Promise(resolve => {
    const timer = window.setTimeout(() => end('tick'), ms)
    const end = (e: WaitEnd) => {
      window.clearTimeout(timer)
      if (waitEnd === end) waitEnd = null
      resolve(e)
    }
    waitEnd = end
  })
}

/** The starting scene's «Gioca senza aspettare» (`skip`) or «Annulla» / B (`cancel`). */
export function answerWait(end: 'skip' | 'cancel') {
  waitEnd?.(end)
}

/** The check before the open; null when it failed (logged: the status tells the sync's
 * failure). */
async function check(id: GameId): Promise<CloudInUse | null> {
  try {
    return await emu.cloud.launchCheck(id)
  } catch (e) {
    // Deliberate: the open goes on with this device's files; the status tells the failure.
    console.warn('cloud: launch check failed', e)
    return null
  }
}

/**
 * Before a library game opens (G05, #195): free or here → true; open on another device → G05
 * («Gioca comunque» → true, «Aspetta» → wait); its saves going up there → wait in the starting
 * scene until they arrived (then true: the pull before launch brings them), «Gioca senza
 * aspettare» → true with this device's saves, «Annulla» → false; closed there without its saves
 * on Drive → the question, «Gioca comunque» → true. Asked only while signed in. A check that
 * fails before the open, or `POLL_FAILURES` in a row while waiting, never keeps the game from
 * opening: the status card and its toast say what is wrong with the sync.
 */
export async function clearToLaunch(game: { id: GameId; title: string }): Promise<boolean> {
  accepted = null
  const fresh = launches.next()
  try {
    return await launchFlow(game, fresh)
  } finally {
    if (fresh()) cloud.launchWait = null
  }
}

async function launchFlow(game: { id: GameId; title: string }, fresh: () => boolean) {
  let inUse = cloud.status?.signedIn ? await check(game.id) : null
  let waiting = false
  let failures = 0
  for (;;) {
    if (!fresh()) return false
    if (inUse === null || !cloud.status?.signedIn) return true
    const step = launchStep(inUse, waiting)
    switch (step.kind) {
      case 'open':
        return true
      case 'askOpen': {
        const a = await askInUse({
          id: game.id,
          title: game.title,
          kind: 'open',
          device: step.device,
          at: step.since,
          opened: false,
        })
        if (a !== 'wait') return a === 'play'
        waiting = true
        cloud.launchWait = { id: game.id, reason: 'open', device: step.device, done: 0, total: 0 }
        break
      }
      case 'askNotUploaded':
        cloud.launchWait = null
        return (
          (await askInUse({
            id: game.id,
            title: game.title,
            kind: 'notUploaded',
            device: step.device,
            at: step.closed,
            opened: false,
          })) === 'play'
        )
      case 'wait': {
        const { reason, device, done, total } = step
        cloud.launchWait = { id: game.id, reason, device, done, total }
        const end = await pause(POLL_MS)
        if (!fresh()) return false
        if (end === 'cancel') return false
        if (end === 'skip') {
          // The saves half way there are left for the next open: this one starts with this
          // device's own, its pull skipped.
          try {
            await emu.cloud.skipNextPull(game.id)
          } catch (e) {
            reportError(e)
          }
          return true
        }
        break
      }
    }
    const next = await check(game.id)
    if (next === null) {
      failures++
      if (failures >= POLL_FAILURES) return true
    } else {
      failures = 0
      inUse = next
    }
  }
}
