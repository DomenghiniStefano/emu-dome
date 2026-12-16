// The Cloud section's games (#190), as pure functions: two views, «Questo dispositivo» (the
// game files here) and «Su cloud» (the game files on Drive). Each shows every game of its place,
// the ones needing an action first (here: not on Drive yet, «Carica»; on the cloud: not here,
// «Scarica»), then the ones in both places, which therefore show in both views. Filtered by
// console and by the words typed, sorted by title; all computed here from the last list read
// from Drive (`cloud_games`) joined with the library, never by asking Drive again.
import type { CloudGame, ConsoleId, LibraryGame } from '@/emu'
import { fold } from '@/lib/settingsModel'
import { CONSOLES } from '@/components/library/librarySort'
import type { GameAction } from './cloud'

/** A console chip: «Tutti» (`all`) or one console, with how many games it holds. */
export interface ConsoleChip {
  id: ConsoleId | 'all'
  count: number
}

export const CloudPlace = {
  /** The game files on this device. */
  Device: 'device',
  /** The game files on Google Drive. */
  Drive: 'drive',
} as const
export type CloudPlace = (typeof CloudPlace)[keyof typeof CloudPlace]

export interface GamesFilter {
  console: ConsoleId | 'all'
  /** What was typed in the search field (every word must be in the title). */
  query: string
}

/** How long the last list stays good: older, opening a screen that shows it reads it again. */
export const GAMES_MAX_AGE_MS = 5 * 60_000

/** Whether the list read at `at` (Unix ms; null: never) is to be read again at `now`. */
export function gamesStale(at: number | null, now: number): boolean {
  return at === null || now < at || now - at >= GAMES_MAX_AGE_MS
}

/**
 * Whether the list is to be read now, with the section open: signed in, no list, no read running
 * and no failure waiting for «Riprova». This state is what the loading line shows, so it must
 * always have a read behind it: a read dropped (the list forgotten, a row answered meanwhile)
 * leaves exactly this state, and the screen reads again (#404).
 */
export function needsGamesRead(s: {
  signedIn: boolean
  loaded: boolean
  loading: boolean
  failed: boolean
}): boolean {
  return s.signedIn && !s.loaded && !s.loading && !s.failed
}

const isIn = (g: CloudGame, place: CloudPlace) => (place === CloudPlace.Device ? g.here : g.onDrive)
const otherPlace = (place: CloudPlace): CloudPlace =>
  place === CloudPlace.Device ? CloudPlace.Drive : CloudPlace.Device

/** The game's file is in `place` and missing from the other one: the view's action is for it. */
export const needsAction = (g: CloudGame, place: CloudPlace) =>
  isIn(g, place) && !isIn(g, otherPlace(place))

/** A row's button: the file up, the file down, or the file off Drive (its saves stay). */
export function rowAction(g: CloudGame): GameAction | null {
  if (g.here && !g.onDrive) return 'upload'
  if (g.onDrive && !g.here) return 'download'
  return g.onDrive ? 'remove' : null
}

/** How many games each Drive-against-device filter holds (#190): the three the Cloud redesign
 * offers. A game in neither place (a row nothing is left of) is in none of them. */
export interface PlaceCounts {
  /** Only on Drive: «Da scaricare». */
  toDownload: number
  /** Only on this device: «Da caricare». */
  toUpload: number
  /** On both: «Ovunque». */
  everywhere: number
}

/**
 * The comparison of Drive with this device by game (its content id: one row per game), counted
 * for the three filters. Pure, from the list already read: `games` is `withLibrary(cloud.games,
 * library.games)` for what is on screen now, never a new call to Drive. A game with a conflict
 * counts by where its file is, like every other.
 */
export function placeCounts(games: readonly CloudGame[]): PlaceCounts {
  const counts: PlaceCounts = { toDownload: 0, toUpload: 0, everywhere: 0 }
  for (const g of games) {
    if (g.here && g.onDrive) counts.everywhere++
    else if (g.onDrive) counts.toDownload++
    else if (g.here) counts.toUpload++
  }
  return counts
}

/** Where else the game is, as its row says it. */
export type PlaceNote = 'onlyHere' | 'alsoDrive' | 'onlyDrive' | 'devices' | 'alsoHere'

export function placeNote(g: CloudGame, place: CloudPlace): PlaceNote {
  if (place === CloudPlace.Device) return g.onDrive ? 'alsoDrive' : 'onlyHere'
  if (g.here) return 'alsoHere'
  return g.devices.length ? 'devices' : 'onlyDrive'
}

const words = (query: string) => fold(query).split(/\s+/).filter(Boolean)

function matches(g: CloudGame, filter: GamesFilter, wanted: readonly string[]): boolean {
  if (filter.console !== 'all' && g.console !== filter.console) return false
  const title = fold(g.title)
  return wanted.every(w => title.includes(w))
}

const byTitle = (a: CloudGame, b: CloudGame) =>
  fold(a.title).localeCompare(fold(b.title), 'en') || a.id.localeCompare(b.id, 'en')

/** The rows of a view: its place's games filtered, the ones needing an action first, each part
 * by title. */
export function placeRows(
  games: readonly CloudGame[],
  place: CloudPlace,
  filter: GamesFilter,
): CloudGame[] {
  const wanted = words(filter.query)
  const shown = games.filter(g => isIn(g, place) && matches(g, filter, wanted))
  const first = shown.filter(g => needsAction(g, place)).sort(byTitle)
  const rest = shown.filter(g => !needsAction(g, place)).sort(byTitle)
  return [...first, ...rest]
}

/** «Tutti» and each console present in a view, with how many games each (the library's chips). */
export function placeChips(games: readonly CloudGame[], place: CloudPlace): ConsoleChip[] {
  const there = games.filter(g => isIn(g, place))
  const count = (c: ConsoleId) => there.filter(g => g.console === c).length
  return [
    { id: 'all', count: there.length },
    ...CONSOLES.filter(c => count(c) > 0).map(c => ({ id: c, count: count(c) })),
  ]
}

/** A library game the list has not seen (added since it was read): only here. */
const libraryRow = (g: LibraryGame): CloudGame => ({
  id: g.id,
  title: g.title,
  console: g.console,
  size: g.size,
  state: 'localOnly',
  here: true,
  onDrive: false,
  savesOnDrive: false,
  devices: [],
})

/** The row's state once `here` changed: a conflict (about its saves) stays one. */
function placeState(row: CloudGame, here: boolean): CloudGame['state'] {
  if (row.state === 'conflict') return 'conflict'
  if (here && row.onDrive) return 'both'
  return here ? 'localOnly' : 'driveOnly'
}

/** A row as the library has the game now (`own`: its library row; none: gone from it), as the
 * backend decides it at a listing (`here`: available, or with no copy on Drive to bring back);
 * null when nothing of it is left to show. */
function rowNow(row: CloudGame, own: LibraryGame | undefined): CloudGame | null {
  const here = own !== undefined && (own.available || !row.onDrive)
  if (!here && !row.onDrive) return null
  return { ...row, title: own?.title ?? row.title, here, state: placeState(row, here) }
}

/**
 * The list joined with the library as it is now (`library://changed` since the list was read):
 * a game added shows as only here, a game removed as only on Drive (or not at all), a renamed one
 * by its new name. No call to Drive.
 */
export function withLibrary(
  games: readonly CloudGame[],
  library: readonly LibraryGame[],
): CloudGame[] {
  const own = new Map(library.map(g => [g.id, g]))
  const known = new Set(games.map(g => g.id))
  const rows = games.map(g => rowNow(g, own.get(g.id))).filter((g): g is CloudGame => g !== null)
  return [...rows, ...library.filter(g => !known.has(g.id)).map(libraryRow)]
}
