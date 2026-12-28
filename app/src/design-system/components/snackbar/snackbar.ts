// The Snackbars' queue (Kit «Snackbar», «Durata e coda»), pure: one at a time, the others waiting.

export const SnackbarTone = {
  Neutral: 'neutral',
  // A recoverable error of the user's action («Sincronizzazione non riuscita»): `role="alert"`, its
  // icon, «Riprova», and it stays until closed or retried; without an action it takes 8 s.
  Error: 'error',
} as const
export type SnackbarTone = (typeof SnackbarTone)[keyof typeof SnackbarTone]

/** Its one action, two words («Annulla», «Riprova», «Mostra»). */
export interface SnackbarAction {
  label: string
  /** Ridisegno 19: its accessible name when the two words need their object («Annulla il
   * caricamento», frame r06-g07-menu-rapido-p). */
  name?: string
  /** Ridisegno 17: pressed and working (a push sent again): its button turns. */
  busy?: boolean
  run: () => void
}

export interface SnackbarItem {
  /** One per source: an item with the key of the one shown (or waiting) updates it in place
   * («3 giochi aggiunti»). */
  key?: string
  text: string
  tone?: SnackbarTone
  /** An outcome in progress («Salvataggio in corso · non spegnere»): the turning wheel; it stays
   * until it is replaced or dismissed. */
  busy?: boolean
  action?: SnackbarAction
  /** Its «Annulla» is somewhere else (the quick menu, in TV the X key): it keeps the time of one
   * with an action, 8 s, though it draws none. */
  undoable?: boolean
  /** A system event («Controller collegato»): it replaces a plain outcome (no action, not in
   * progress, not an error) and waits behind any other. */
  system?: boolean
  /** Runs once it has left the screen: its time up, closed, its action pressed, withdrawn. */
  gone?: () => void
}

export interface SnackbarQueue {
  current: SnackbarItem | null
  waiting: SnackbarItem[]
}

export const EMPTY_QUEUE: SnackbarQueue = { current: null, waiting: [] }

/** How long `item` stays, in ms; null until it is closed. 4 s (over the game 3), 8 s with an action
 * (in TV too, where its action is a key), held while the reader or «Tempi più lunghi» are on (`hold`).
 * An error stays until closed only with its «Riprova» (PATTERNS «l'errore recuperabile resta con
 * «Riprova»»); one without an action takes the longest time, 8 s, over the game too, so it never
 * holds the queue behind it where nobody can close it. */
export function snackbarDuration(
  item: SnackbarItem,
  where: { game?: boolean; tv?: boolean; hold?: boolean } = {},
): number | null {
  if (item.busy) return null
  // TV draws no button (X is «Annulla», DS.md §3): one with an action keeps its 8 s all the same.
  if (where.tv) return item.action || item.undoable ? OUTCOME_UNDO_MS : OUTCOME_MS
  if (item.tone === SnackbarTone.Error && item.action) return null
  if (item.action || item.undoable || item.tone === SnackbarTone.Error)
    return where.hold ? null : OUTCOME_UNDO_MS
  return where.game ? 3000 : OUTCOME_MS
}

/** Ridisegno 2 · 02: an outcome's time and one with «Annulla»'s, the package's `--dur-outcome` and
 * `--dur-outcome-undo` (tokens/motion.css: 4 s, 8 s; a timer needs the number). */
export const OUTCOME_MS = 4000
export const OUTCOME_UNDO_MS = 8000

/** An outcome a system event may replace: no action, not in progress, not an error. */
const plain = (item: SnackbarItem) => !item.action && !item.busy && item.tone !== SnackbarTone.Error

/** The queue with `item` added. Ridisegno 2 · 02 (DS.md §4 «Snackbar»: «una alla volta, la nuova
 * sostituisce la vecchia»): a new item takes the place of a plain outcome shown. One with an
 * action, in progress or an error is never replaced (CLAUDE.md rule 6: an error nobody saw must not
 * vanish; an «Annulla» or a «non spegnere» must not be hidden): the new one waits its turn, a system
 * event before the plain outcomes waiting. `fresh`: the one shown arrived in this same tick and was
 * never drawn (the host says it): it is not replaced either, so several pushed together are all
 * shown, in order. */
export function enqueue(q: SnackbarQueue, item: SnackbarItem, fresh = false): SnackbarQueue {
  const same = (other: SnackbarItem) => item.key !== undefined && other.key === item.key
  if (!q.current || same(q.current)) return { current: item, waiting: q.waiting }
  if (q.waiting.some(same))
    return { current: q.current, waiting: q.waiting.map(w => (same(w) ? item : w)) }
  if (!fresh && plain(q.current)) return { current: item, waiting: q.waiting }
  const at = item.system ? q.waiting.findIndex(plain) : -1
  const waiting = [...q.waiting]
  waiting.splice(at < 0 ? waiting.length : at, 0, item)
  return { current: q.current, waiting }
}

/** The queue after the one shown leaves. */
export function dequeue(q: SnackbarQueue): SnackbarQueue {
  const [next = null, ...rest] = q.waiting
  return { current: next, waiting: rest }
}
