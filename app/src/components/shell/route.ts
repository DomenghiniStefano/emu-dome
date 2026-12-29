// Where the shell is: one typed value, held by App.vue (kept while a game is open, so closing it
// comes back here) and passed down as props. It replaces the module-level «mailbox» refs a section
// used to read and clear in its setup.
//
// - `section`: where the shell is, a section's root or an inner page of Settings («Controller e
//   tastiera»: `Place`); the Navigation lights its section (`sectionOf`). Saves and Cloud are pages of
//   Settings (Ridisegno 2 · 11 / 2 · 12), reached through its arrival (`sub`).
// - `details`: the game whose details the Library section shows (L04–L10, #34), null = the grid.
//   Kept while another section is open: Android's back and «Apri la libreria» come back to them,
//   and so does closing a game opened from them; the rail's (or a tab's) Library is the grid.
// - `arrival`: what a section is opened for, from another screen (the jumps of a game's details,
//   «Salvataggi» on a «Continua a giocare» card, back from the details onto their cover). The
//   section reads it once, when it mounts; the shell then drops it (`arrived`), so coming back to
//   the section later (after a game, say) does not repeat it.
// - `trail`: the places left for another since the last Navigation pick, the latest last
//   (`moved`): Back goes along it (`back`). Picking a section in the Navigation starts it again
//   (package animazioni/ANIMAZIONI.md: the bar's items are roots, the history restarts there).
//   Kept while a game is open, like the rest.
// Pure: every move is a function of the route before it.
import type { GameId, LibraryGame, SettingDevice, SettingKey } from '@/emu'
import { gameScopeOf, type GameFocus } from '@/lib/gameDetails'
import { sectionOf, type Place, type Section } from './sections'

/** What a section is opened for, once. */
export type Arrival =
  /**
   * Back from a game's details: the grid focuses that game's cover (`cover`); or the grid with
   * L03's «Nascosti» switch on (`hidden`: Settings' `library.hidden`, #112).
   */
  | { section: 'library'; cover?: GameId; hidden?: boolean }
  /**
   * The Settings section at «Solo questo gioco» (L06, `game`), or on one setting's page with its
   * row lit (`row`: the search everywhere, X01); `edit`: the row's layout editor or page opened at
   * once (C01's «Controlli touch», #112; E13's «Libera spazio», #29).
   */
  | {
      section: 'settings'
      game: GameFocus | null
      row: SettingKey | null
      edit?: boolean
      /** Back from an inner page of Settings: the page it was opened from (`settingsPage`); or the
       * page `sub` is on. */
      page?: string
      /** A page under a Settings page, opened at once (`SettingsSub`); its B goes back where it was
       * asked from. */
      sub?: SettingsSub
      /** With `sub` «importSave»: the game the save is for (null: found from the file's name). */
      saveGame?: GameId | null
      /** `sub` shown again by Back (`toPageLeft`), not opened for another screen: its B stays in
       * Settings. */
      returned?: boolean
    }
  /**
   * Button remapping (C02): L07 at «Solo questo gioco» (`game`), or Settings' `pad.dev1` /
   * `pad.dev2` at «Tutti i giochi» (#112) on the first controller or the keyboard (`keyboard`).
   */
  | { section: 'controls'; game: GameFocus | null; keyboard?: boolean }

/** The pages under Settings › Salvataggi and › Cloud a route can open (#497's): «Tutti i
 * salvataggi», «Importa un salvataggio» (V05), «Giochi su Google Drive». */
export type SettingsSub = 'allSaves' | 'importSave' | 'cloudGames'

export interface Route {
  section: Place
  details: GameId | null
  arrival: Arrival | null
  trail: readonly Place[]
  /** The Settings page an inner page of it («Controller e tastiera») was left for: Back to
   * Settings opens it again (package DS.md §3, the page before «così com'è»). */
  settingsPage?: string | null
  /** With `settingsPage`: the page under it that was left (`leftSettingsSub`), shown again too. */
  settingsSub?: SettingsSub | null
}

export const START: Route = { section: 'library', details: null, arrival: null, trail: [] }

/** How many sections the trail remembers. */
export const TRAIL_MAX = 8

/**
 * The route after a move from `from` to `to`: a section left for another goes onto the trail,
 * once (an older visit of it, and of the section arrived at, leave it), the latest last.
 */
export function moved(from: Route, to: Route): Route {
  if (to.section === from.section) return { ...to, trail: from.trail }
  const kept = from.trail.filter(s => s !== from.section && s !== to.section)
  return { ...to, trail: [...kept, from.section].slice(-TRAIL_MAX) }
}

/**
 * Back (package DS.md §3 «Indietro è navigazione»: Android's back and gesture, Esc, B, the app
 * bar's way back): it only navigates, to the page before as it is now. The place left last (with
 * the game's details the Library kept); else from a game's details their grid; else from an inner
 * page of Settings its root; else from a root other than the Library the Library; else null: the
 * Library is the last step, and the app leaves (the phone) or stays (the caller's choice).
 */
export function back(r: Route): Route | null {
  const previous = r.trail.at(-1)
  if (previous !== undefined)
    return toPageLeft({ ...openSection(r, previous), trail: r.trail.slice(0, -1) })
  if (showingDetails(r)) return closeDetails(r)
  const parent = sectionOf(r.section)
  // An inner page with nothing behind it but the game's details kept (the trail's Library dropped
  // by `moved`): back to the details.
  if (parent !== r.section && r.details !== null) return openSection(r, 'library')
  if (parent !== r.section) return toPageLeft(openSection(r, parent))
  if (r.section !== 'library') return pickSection(r, 'library')
  return null
}

/** Back onto Settings: the page an inner page was opened from, as it was (`settingsPage`). */
function toPageLeft(r: Route): Route {
  if (r.section !== 'settings' || !r.settingsPage) return r
  const sub = r.settingsSub ? { sub: r.settingsSub, returned: true } : {}
  return {
    ...r,
    arrival: { section: 'settings', game: null, row: null, page: r.settingsPage, ...sub },
    settingsPage: null,
    settingsSub: null,
  }
}

/** A place opened from a page under Settings (a game's details from «Tutti i salvataggi»): Back
 * to Settings shows that page again (`toPageLeft`). */
export const leftSettingsSub = (to: Route, page: string, sub: SettingsSub): Route => ({
  ...to,
  settingsPage: page,
  settingsSub: sub,
})

/** Settings on its page `page`, with `sub` under it opened at once (Saves, Cloud: #497). */
export const settingsSub = (
  r: Route,
  page: string,
  sub: SettingsSub | null = null,
  saveGame: GameId | null = null,
): Route => ({
  ...r,
  section: 'settings',
  arrival: { section: 'settings', game: null, row: null, page, ...(sub ? { sub, saveGame } : {}) },
})

/**
 * From an inner page to its section's root by the section's own means (Settings' list of pages
 * picked from «Controller e tastiera»): not a move, so the page left never goes onto the trail.
 * The section's own visit comes off the trail when it is the one just left; otherwise the trail
 * stays as it is.
 */
export function upTo(r: Route, section: Section): Route {
  const trail = r.trail.at(-1) === section ? r.trail.slice(0, -1) : r.trail
  return { ...openSection(r, section), trail }
}

/** Settings' page `page` picked from «Controller e tastiera» (the desk's and TV's SideNav): Settings
 * as `upTo` gives it, opened on that page. */
export const upToSettingsPage = (r: Route, page: string): Route => ({
  ...upTo(r, 'settings'),
  arrival: { section: 'settings', game: null, row: null, page },
})

/** The arrival meant for `section`, if the route has one. */
export function arrivalFor<S extends Arrival['section']>(
  r: Route,
  section: S,
): Extract<Arrival, { section: S }> | null {
  const a = r.arrival
  return a && a.section === section ? (a as Extract<Arrival, { section: S }>) : null
}

/** The Library section shows a game's details now. */
export const showingDetails = (r: Route): boolean => r.section === 'library' && r.details !== null

/** What the shell's page shows: a game's details, or a section («Controller e tastiera» is
 * Settings' own page: the same mount, so its search stays). `visits` mounts it again. */
export const shownKey = (r: Route, visits: number): string =>
  `${showingDetails(r) ? r.details : sectionOf(r.section)}:${visits}`

/** A section (or Settings' «Controller e tastiera»), as it is (the details the Library keeps
 * stay). */
export const openSection = (r: Route, section: Place): Route => ({
  ...r,
  section,
  arrival: null,
})

/**
 * The Navigation (the side bar, the phone's tab bar or column, TV's tabs): a section at its root,
 * where the history starts again (an empty trail). Its Library is the grid, even when the details
 * were left open behind another section (#127); its Settings the list of pages.
 */
export const pickSection = (r: Route, section: Section): Route => ({
  ...(section === 'library' && r.details !== null ? closeDetails(r) : openSection(r, section)),
  trail: [],
  settingsPage: null,
  settingsSub: null,
})

/** L04: a game's details, in the Library section. */
export const openDetails = (r: Route, game: GameId): Route => ({
  ...r,
  section: 'library',
  details: game,
  arrival: null,
})

/** Back to the grid, on the game's cover. */
export const closeDetails = (r: Route): Route => ({
  ...r,
  section: 'library',
  details: null,
  arrival: r.details ? { section: 'library', cover: r.details } : null,
})

/** Settings › Salvataggi's «Tutti i salvataggi» (L01 «Salvataggi», L05 «Mostra i backup»), or its
 * import for `game` (L05). */
export const savesFor = (r: Route, game: GameId, importing = false): Route =>
  settingsSub(r, SAVES_PAGE, importing ? 'importSave' : 'allSaves', game)

/** The Settings pages of the saves and the Cloud (the catalogue's ids). */
export const SAVES_PAGE = 'saves'
export const CLOUD_PAGE = 'cloud'

const focusOf = (g: Pick<LibraryGame, 'id' | 'console' | 'title'>): GameFocus => ({
  scope: gameScopeOf(g),
  title: g.title,
})

/** L06: the Settings section at «Solo questo gioco»; with `row`, on that setting's page, its row
 * lit (the game details' «Impostazioni» rows). */
export const settingsFor = (
  r: Route,
  g: Pick<LibraryGame, 'id' | 'console' | 'title'>,
  row: SettingKey | null = null,
): Route => ({
  ...r,
  section: 'settings',
  arrival: { section: 'settings', game: focusOf(g), row },
})

/** X01: the Settings section on `key`'s page, its row lit («Tutti i giochi»). */
export const settingRowFor = (r: Route, key: SettingKey): Route => ({
  ...r,
  section: 'settings',
  arrival: { section: 'settings', game: null, row: key },
})

/** L07: button remapping (C02) at «Solo questo gioco». */
export const remapFor = (r: Route, g: Pick<LibraryGame, 'id' | 'console' | 'title'>): Route => ({
  ...r,
  section: 'controls',
  arrival: { section: 'controls', game: focusOf(g) },
})

/**
 * Where a button of another screen leads (#112): a section, opened for what the button is about.
 * Settings' rows `cloud.sgames`, `library.hidden`, `saves.import`, `pad.dev1`, `pad.dev2`
 * (settings/rowJumps.ts, through useShellJump), and C01's «Controlli touch».
 */
export type Jump =
  /** Settings › Cloud › «Giochi su Google Drive». */
  | 'cloudGames'
  /** The library's grid with the hidden games shown. */
  | 'hiddenGames'
  /** Settings › Salvataggi › «Importa un salvataggio» (V05), no game chosen yet. */
  | 'importSave'
  /** C02 on the first controller, at «Tutti i giochi». */
  | 'remapPad'
  /** C02 on the keyboard, at «Tutti i giochi». */
  | 'remapKeyboard'
  /** Settings › Controlli touch with the C06 editor opened (its console chosen first). */
  | 'touchEditor'
  /** Settings › Controlli touch, its editor's row lit, the editor not opened (E05's «Usa i
   * controlli touch»). */
  | 'touchSettings'
  /** Settings › Salvataggi with «Spazio» opened (E13's button, #29). */
  | 'manageSpace'
  /** Settings › Libreria with «Cartelle dei giochi» opened (E01's and «Aggiungi giochi»'s
   * «Gestisci cartelle», #471). */
  | 'manageFolders'
  /** Settings › Informazioni with «Novità» opened (X03's notice of a new version, #209). */
  | 'news'
  /** The library (a notification of games found, #386). */
  | 'library'
  /** Settings › Audio, its output row lit (a notification of no audio, #386). */
  | 'audioSettings'
  /** Settings › Video, its graphics API row lit (a notification of the video, #386). */
  | 'videoSettings'

/** The Settings row whose editor or page a jump opens. */
const EDITED_ROWS = {
  touchEditor: 'touch.tedit',
  manageSpace: 'saves.space',
  manageFolders: 'library.folders',
  news: 'about.news',
} as const satisfies Partial<Record<Jump, SettingKey>>

/** The route a jump leads to. `device`: the schema's, for a row only one kind of device shows. */
export function jumpTo(r: Route, j: Jump, device: SettingDevice | null = null): Route {
  switch (j) {
    case 'cloudGames':
      return settingsSub(r, CLOUD_PAGE, 'cloudGames')
    case 'hiddenGames':
      return {
        ...r,
        section: 'library',
        details: null,
        arrival: { section: 'library', hidden: true },
      }
    case 'importSave':
      return settingsSub(r, SAVES_PAGE, 'importSave')
    case 'remapPad':
    case 'remapKeyboard':
      return {
        ...r,
        section: 'controls',
        arrival: { section: 'controls', game: null, keyboard: j === 'remapKeyboard' },
      }
    case 'touchEditor':
    case 'manageSpace':
    case 'manageFolders':
    case 'news':
      return {
        ...r,
        section: 'settings',
        arrival: { section: 'settings', game: null, row: EDITED_ROWS[j], edit: true },
      }
    case 'library':
      return { ...openSection(r, 'library'), details: null }
    case 'audioSettings':
    case 'videoSettings':
      return {
        ...r,
        section: 'settings',
        arrival: {
          section: 'settings',
          game: null,
          // The phone has no output row (computer only): its latency, the audio row it shows.
          row: j === 'videoSettings' ? 'video.api' : device === 'phone' ? 'audio.lat' : 'audio.out',
        },
      }
    case 'touchSettings':
      return {
        ...r,
        section: 'settings',
        arrival: { section: 'settings', game: null, row: 'touch.tedit' },
      }
  }
}

/** The section has read its arrival: the route without it (the same route when it had none). */
export const arrived = (r: Route): Route => (r.arrival ? { ...r, arrival: null } : r)
