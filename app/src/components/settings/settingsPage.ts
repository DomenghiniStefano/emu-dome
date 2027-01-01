// The Settings section's decisions as pure functions: which consoles the scope bar offers, which
// levels a page has, and which rows a page or a search shows.
// Everything comes from the Rust schema: nothing here lists settings.
import type {
  ConsoleId,
  LibraryGame,
  SettingEntry,
  SettingRow,
  SettingsSchema,
  SettingsScope,
  SettingValue,
} from '@/emu'
import type { MessageKey } from '@/i18n/typed'
import type { GameScope } from '@/lib/gameDetails'
import { fold, isShown, pageLevels, showIfHolds } from '@/lib/settingsModel'

/** The levels the Settings section edits (Session is the quick menu's). */
export type EditLevel = 'global' | 'console' | 'game'

/** Every console, in the order the scope menu lists them. */
export const CONSOLES: ConsoleId[] = ['gb', 'gbc', 'gba', 'nds', '3ds']

/** T01 «Impostazioni più usate»: not a page of the schema, the section's first screen. */
export const OVERVIEW = 'overview'

/** Pages too short for «Solo le modificate»: «Online e integrazioni» (r11 frames draw none). */
export const NO_FILTER: ReadonlySet<string> = new Set(['online'])

/** A row on a page leading to where its settings moved («Altrove», a11-008, a11-048): `to` the page,
 * at the top of the page or at its end. */
export interface Elsewhere {
  to: string
  title: MessageKey
  sub: MessageKey
  top: boolean
}
export const ELSEWHERE: ReadonlyMap<string, Elsewhere> = new Map([
  [
    'video',
    {
      to: 'screens',
      title: 'settingsUi.elsewhere.video.title',
      sub: 'settingsUi.elsewhere.video.sub',
      top: true,
    },
  ],
  [
    'audio',
    {
      to: 'speed',
      title: 'settingsUi.elsewhere.audio.title',
      sub: 'settingsUi.elsewhere.audio.sub',
      top: false,
    },
  ],
])

/** Pages that open with an explanation of their own (`settingsUi.intro.<page>`). */
export const INTROS: ReadonlyMap<string, MessageKey> = new Map([['bios', 'settingsUi.intro.bios']])

/**
 * The line of a page with one level, in the scope bar's place (a11-008, a11-038, a11-059): its rows
 * all of this device, «…e restano solo su questo computer / telefono, anche se usi il Cloud.»; a page
 * of the «App» group, the app-wide line (none here: the bar's own); any other, «Queste impostazioni
 * valgono per tutti i giochi.».
 */
export function pageNote(
  schema: SettingsSchema,
  page: string,
  entries: SettingEntry[],
): MessageKey | undefined {
  if (entries.length > 0 && entries.every(e => e.perDevice))
    return schema.device === 'phone'
      ? 'settingsUi.scope.pageNote.phone'
      : 'settingsUi.scope.pageNote.desktop'
  if (schema.groups.some(g => g.id === 'app' && g.pages.includes(page))) return undefined
  return 'settingsUi.scope.pageNote.games'
}

/** Settings › Libreria's block «Ricerca» (the catalogue's `library` / `search`): drawn on the page
 * «Cartelle dei giochi» (#471), not on its own page; a search still finds its rows. */
export const onFoldersPage = (sec: { page: string; id: string }): boolean =>
  sec.page === 'library' && sec.id === 'search'

/** The values of a page at the level edited, by key. */
export type PageValues = Record<string, SettingRow>

/**
 * The consoles a page's console level is for: those of its entries set per console (the
 * catalogue's `consoles`: «Schermi di DS e 3DS» is about the two-screen ones, #176). Every
 * console on a page with none.
 */
export function pageConsoles(entries: SettingEntry[]): ConsoleId[] {
  const perConsole = entries.filter(e => e.levels.includes('console'))
  if (perConsole.length === 0) return CONSOLES
  return CONSOLES.filter(c => perConsole.some(e => e.consoles.includes(c)))
}

/**
 * The consoles of the scope menu: those with games in the library, plus the ones given, among
 * the ones the page is for (`pageConsoles`).
 */
export function scopeConsoles(
  games: LibraryGame[],
  also: (ConsoleId | null | undefined)[],
  offered: readonly ConsoleId[] = CONSOLES,
) {
  return CONSOLES.filter(
    c => offered.includes(c) && (also.includes(c) || games.some(g => g.console === c)),
  )
}

/** The console of the game played last, if any was (among `among`). */
export function lastPlayedConsole(
  games: LibraryGame[],
  among: readonly ConsoleId[] = CONSOLES,
): ConsoleId | null {
  const last = games
    .filter(g => g.lastPlayed !== null && among.includes(g.console))
    .sort((a, b) => (b.lastPlayed ?? 0) - (a.lastPlayed ?? 0))[0]
  return last?.console ?? null
}

/**
 * The console the scope bar shows on a page: the one chosen when the page offers it, else the
 * page's console played last, else its first; null when it offers none. The choice itself is
 * kept: a GBA chosen on «Video» comes back on the next page that has it (#176).
 */
export function pageConsole(
  chosen: ConsoleId | null,
  offered: readonly ConsoleId[],
  games: LibraryGame[],
): ConsoleId | null {
  if (chosen && offered.includes(chosen)) return chosen
  return lastPlayedConsole(games, offered) ?? offered[0] ?? null
}

/** «Solo questo gioco» is offered: the section opened for a game and the page has entries it can
 * change. */
export function offersGameLevel(entries: SettingEntry[], forGame: boolean): boolean {
  return forGame && entries.some(e => e.levels.includes('game'))
}

/** The levels of a page's scope bar: «Tutti i giochi», the console's when the page has settings per
 * console and a console is chosen, the game's when `offersGameLevel`. */
export function scopeLevels(
  entries: SettingEntry[],
  console: ConsoleId | null,
  forGame: boolean,
): EditLevel[] {
  const out: EditLevel[] = ['global']
  if (pageLevels(entries).has('console') && console) out.push('console')
  if (offersGameLevel(entries, forGame)) out.push('game')
  return out
}

/** The level in effect: the one chosen, when the page has it, else «Tutti i giochi». */
export function effectiveLevel(levels: EditLevel[], chosen: EditLevel): EditLevel {
  return levels.includes(chosen) ? chosen : 'global'
}

/** The scope a level edits, with the console and the game it is for. */
export function scopeAt(
  level: EditLevel,
  console: ConsoleId | null,
  game: GameScope | null,
): SettingsScope {
  if (level === 'game' && game) return game
  if (level === 'console' && console) return { level: 'console', console }
  return { level: 'global' }
}

/** The schema's entries shown on page `page` (later phases stay hidden). */
export function shownOn(schema: SettingsSchema, page: string): SettingEntry[] {
  return schema.entries.filter(e => e.page === page && isShown(e, schema))
}

/** A row's `showIf` holds with the values of its page (`rows`), else the other row's default. */
export function rowVisible(
  entry: SettingEntry,
  rows: PageValues | undefined,
  byKey: Map<string, SettingEntry>,
): boolean {
  return showIfHolds(
    entry,
    (key): SettingValue | null | undefined => rows?.[key]?.value ?? byKey.get(key)?.default,
  )
}

/** A heading and its rows, as a page or a search shows them. */
export interface ShownSection {
  id: string
  page: string
  entries: SettingEntry[]
}

/** «Lento e Veloce (scorciatoie)»: `speed.slow` and `speed.ffval` drawn on one range row. */
export const RANGE_SLOW = 'speed.slow'
export const RANGE_FAST = 'speed.ffval'

/**
 * The block draws the two speeds on one range row (SpeedRangeRow, a11-049) when it holds both and
 * neither is locked at the level edited (`locked`: the row's lock, lockReason): `speed.slow` is a
 * «Tutti i giochi» setting only, `speed.ffval` also a game's. Else each keeps its own row and lock.
 */
export function rangedSpeeds(sec: ShownSection, locked: (e: SettingEntry) => boolean): boolean {
  const slow = sec.entries.find(e => e.key === RANGE_SLOW)
  const fast = sec.entries.find(e => e.key === RANGE_FAST)
  return !!slow && !!fast && !locked(slow) && !locked(fast)
}

/**
 * A block whose every row is about other consoles' games (the catalogue's `consoles`): left out at
 * a console's or a game's level of a console it is not about (package «Livello console»: the
 * screen layout and «Schermi di DS e 3DS» only at Tutti i giochi, DS and 3DS; a11-025, a11-222).
 */
export const aboutOtherConsoles = (sec: ShownSection, console: ConsoleId | null): boolean =>
  console !== null && sec.entries.every(e => !e.consoles.includes(console))

/**
 * «Schermi e immagine»'s layout rows drawn in the «Schermi di DS e 3DS» block (a11-035, 046), one
 * block: first at a DS or 3DS console's level (and its games'), else where that block stands.
 */
export function withScreenBlock(
  sections: ShownSection[],
  console: ConsoleId | null,
): ShownSection[] {
  const is = (id: string) => (sec: ShownSection) => sec.page === 'screens' && sec.id === id
  const layout = sections.find(is('layout'))
  if (!layout) return sections
  const own = sections.find(is('screens'))
  const merged: ShownSection = {
    page: 'screens',
    id: 'screens',
    entries: [...layout.entries, ...(own?.entries ?? [])],
  }
  const rest = sections.filter(sec => sec !== layout && sec !== own)
  const first = console !== null && layout.entries.some(e => e.consoles.includes(console))
  const image = rest.findIndex(is('image'))
  const at = first ? 0 : image < 0 ? rest.length : image + 1
  return [...rest.slice(0, at), merged, ...rest.slice(at)]
}

/** The search's sections have this id: their heading is the page's name. */
export const RESULTS = 'results'

/**
 * The sections of `page` with the rows shown, empty sections dropped. With `onlyChangedAt`, only
 * the rows changed at that level («Mostra solo le impostazioni modificate»).
 */
export function pageSections(
  schema: SettingsSchema,
  page: string,
  values: Record<string, PageValues>,
  byKey: Map<string, SettingEntry>,
  onlyChangedAt: EditLevel | null,
): ShownSection[] {
  const rows = values[page] ?? {}
  return schema.sections
    .filter(sec => sec.page === page)
    .map(sec => ({
      id: sec.id,
      page: sec.page,
      entries: sec.keys
        .map(k => byKey.get(k))
        .filter(
          (e): e is SettingEntry =>
            !!e && isShown(e, schema) && rowVisible(e, values[e.page], byKey),
        )
        .filter(e => !onlyChangedAt || changedAt(e, rows, onlyChangedAt)),
    }))
    .filter(sec => sec.entries.length > 0)
}

/**
 * A search across every page: one section per page with hits. `words(entry)` is what an entry
 * is found by (its name and description in the current language, its key, its synonyms).
 */
export function searchSections(
  schema: SettingsSchema,
  query: string,
  values: Record<string, PageValues>,
  byKey: Map<string, SettingEntry>,
  words: (e: SettingEntry) => string,
): ShownSection[] {
  const q = fold(query.trim())
  if (!q) return []
  const out: ShownSection[] = []
  for (const page of schema.pages) {
    const hits = shownOn(schema, page).filter(
      e => rowVisible(e, values[e.page], byKey) && fold(words(e)).includes(q),
    )
    if (hits.length) out.push({ id: RESULTS, page, entries: hits })
  }
  return out
}

/** The levels the Settings section edits, weakest first. */
const EDIT_LEVELS: EditLevel[] = ['global', 'console', 'game']

/**
 * The level a row is set at while `level` is edited: `level` itself when the row accepts it,
 * else the strongest level below it that the row accepts («Tutti i giochi» for «Vibrazione»
 * while a console is edited); null when none does (a game's row at a console).
 */
export function rowLevel(entry: SettingEntry, level: EditLevel): EditLevel | null {
  const below = EDIT_LEVELS.slice(0, EDIT_LEVELS.indexOf(level) + 1).reverse()
  return below.find(l => entry.levels.includes(l)) ?? null
}

/**
 * Whether a row counts as changed while `level` is edited: its value comes from the level it is
 * set at there (`rowLevel`), per-device values included (#170).
 */
export function changedAt(entry: SettingEntry, rows: PageValues, level: EditLevel): boolean {
  const at = rowLevel(entry, level)
  return at !== null && rows[entry.key]?.source === at
}

/**
 * Whether any value is stored at `level` itself, on any page: what Settings' «Ripristina tutte»
 * removes (`settings_reset_level`), so it is offered only then. A row that writes a weaker level
 * here («Tutti i giochi» while a console is edited) is not counted: that level keeps its value.
 */
export function anyStoredAt(
  schema: SettingsSchema,
  values: Record<string, PageValues>,
  level: EditLevel,
): boolean {
  return schema.entries.some(
    e => e.levels.includes(level) && values[e.page]?.[e.key]?.source === level,
  )
}

/** How many shown rows of `page` are changed at `level` (what «Mostra solo le modificate» shows). */
export function changedCount(
  schema: SettingsSchema,
  page: string,
  rows: PageValues | undefined,
  level: EditLevel,
): number {
  if (!rows) return 0
  // The rows drawn on «Cartelle dei giochi» (#471) are not on the page «Solo le modificate» filters,
  // as «Novità» and the licences are not: they are not counted there.
  const aside = new Set(schema.sections.filter(onFoldersPage).flatMap(s => s.keys))
  return shownOn(schema, page).filter(e => !aside.has(e.key) && changedAt(e, rows, level)).length
}
