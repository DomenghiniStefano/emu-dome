// The Cloud section's games (#190; frames r10-y02 «Giochi»), as pure functions: one list of every
// game, here or on Google Drive, each with where its file is («Su entrambi», «Solo qui», «Solo su
// Drive», or «Due versioni» while its saves have two) and its action, by place then title; all
// computed here from the last list read from Drive (`cloud_games`) joined with the library, never
// by asking Drive again.
import type { CloudDevice, CloudGame, ConsoleId, LibraryGame } from '@/emu'
import { fold } from '@/lib/settingsModel'
import { ofConsole } from '@/components/library/libraryView'
import type { GameAction } from './cloud'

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

/** A game file's action (the details' «Su Google Drive» too): the file up, the file down, or the file
 * off Drive (its saves stay). The Cloud's rows show the first two as their button and keep the
 * third behind «Altre azioni» (`rowMenu`). */
export function rowAction(g: CloudGame): GameAction | null {
  if (g.here && !g.onDrive) return 'upload'
  if (g.onDrive && !g.here) return 'download'
  return g.onDrive ? 'remove' : null
}

/** What a game's «Altre azioni» offers: its two versions to choose, its file off Drive (its saves
 * stay). Empty: no menu. */
export type RowMenuItem = 'choose' | 'remove'

export function rowMenu(g: CloudGame): RowMenuItem[] {
  const items: RowMenuItem[] = []
  if (g.state === 'conflict') items.push('choose')
  if (g.here && g.onDrive) items.push('remove')
  return items
}

/** Where a game's file is, as its badge says it; a game whose saves have two versions says that. */
export type GamePlace = 'conflict' | 'both' | 'here' | 'drive'

export function gamePlace(g: CloudGame): GamePlace {
  if (g.state === 'conflict') return 'conflict'
  if (g.here && g.onDrive) return 'both'
  return g.here ? 'here' : 'drive'
}

const byTitle = (a: CloudGame, b: CloudGame) =>
  fold(a.title).localeCompare(fold(b.title), 'en') || a.id.localeCompare(b.id, 'en')

/** The frame's order of the places: in both (two versions among them), only here, only on Drive. */
const PLACE_ORDER: Record<GamePlace, number> = { both: 0, conflict: 0, here: 1, drive: 2 }

/** The list's rows: every game, by place as the frame lists them, then by title. */
export function cloudRows(games: readonly CloudGame[]): CloudGame[] {
  return [...games].sort(
    (a, b) => PLACE_ORDER[gamePlace(a)] - PLACE_ORDER[gamePlace(b)] || byTitle(a, b),
  )
}

const words = (query: string) => fold(query).split(/\s+/).filter(Boolean)

/** The rows the console chips and the search leave (the old list's filter, #190): the consoles
 * on (none: every one, the library's `ofConsole`), then every word typed in the title. */
export function filterGames(
  games: CloudGame[],
  consoles: readonly ConsoleId[],
  query: string,
): CloudGame[] {
  const wanted = words(query)
  return ofConsole(games, consoles).filter(g => {
    const title = fold(g.title)
    return wanted.every(w => title.includes(w))
  })
}

/** The other devices that have games in their library, with how many each (`CloudGame.devices`,
 * from the last list read): Dispositivi's rows after this one, by name. */
export function otherDevices(games: readonly CloudGame[]): { name: string; games: number }[] {
  const count = new Map<string, number>()
  for (const g of games) for (const d of g.devices) count.set(d, (count.get(d) ?? 0) + 1)
  return [...count]
    .map(([name, n]) => ({ name, games: n }))
    .sort((a, b) => fold(a.name).localeCompare(fold(b.name), 'en'))
}

/** When the device called `name` last wrote its library list (the newest of two with one name);
 * `thisDevice` for this one, whatever it is called. Null: not known. */
export function deviceUpdated(
  devices: readonly CloudDevice[],
  who: { thisDevice: true } | { name: string },
): number | null {
  const dates = devices
    .filter(d => ('thisDevice' in who ? d.thisDevice : !d.thisDevice && d.name === who.name))
    .flatMap(d => (d.updated === null ? [] : [d.updated]))
  return dates.length ? Math.max(...dates) : null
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
