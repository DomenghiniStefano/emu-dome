// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { LibraryGame, SettingEntry, SettingKey, SettingsSchema } from '@/emu'
import catalog from '@/generated/settings-catalog.json'
import {
  aboutOtherConsoles,
  anyStoredAt,
  changedCount,
  effectiveLevel,
  lastPlayedConsole,
  offersGameLevel,
  onFoldersPage,
  pageConsole,
  pageConsoles,
  pageNote,
  pageSections,
  rangedSpeeds,
  RESULTS,
  rowLevel,
  scopeAt,
  scopeConsoles,
  scopeLevels,
  searchSections,
  withScreenBlock,
  type ShownSection,
  type PageValues,
} from './settingsPage'
import { lockReason } from '@/lib/settingsModel'

// The bridge reads Tauri's globals when it loads; these functions never call it.
vi.mock('@/emu', () => ({ emu: {} }))

const entry = (key: SettingKey, over: Partial<SettingEntry> = {}): SettingEntry => ({
  key,
  page: key.split('.')[0] ?? '',
  kind: { type: 'toggle' },
  default: false,
  levels: ['default', 'global', 'console'],
  perDevice: false,
  platform: 'all',
  phase: 0,
  hiddenOptions: [],
  synonyms: [],
  mostUsed: false,
  needsNativeVideo: false,
  wired: true,
  unsupportedConsoles: [],
  consoles: ['gb', 'gbc', 'gba', 'nds', '3ds'],
  ...over,
})
const surround = entry('video.surround', {
  kind: { type: 'choice', style: 'cards', options: ['black', 'image'], moreAtRuntime: false },
  default: 'black',
})
const image = entry('video.surroundImg', {
  kind: { type: 'file' },
  default: '',
  showIf: { key: 'video.surround', values: ['image'], not: false },
})
const fps = entry('video.fps', { synonyms: ['framerate'] })
const later = entry('video.res3d', { phase: 2 })
const theme = entry('general.theme')
const schema: SettingsSchema = {
  device: 'desktop',
  currentPhase: 1,
  pages: ['video', 'general'],
  groups: [],
  sections: [
    {
      page: 'video',
      id: 'image',
      keys: ['video.surround', 'video.surroundImg', 'video.res3d'],
      untitled: false,
    },
    { page: 'video', id: 'window', keys: ['video.fps'], untitled: false },
    { page: 'general', id: 'look', keys: ['general.theme'], untitled: false },
  ],
  entries: [surround, image, fps, later, theme],
}
const byKey = new Map(schema.entries.map(e => [e.key, e]))
const rows = (over: Record<string, Partial<PageValues[string]>>): PageValues =>
  Object.fromEntries(
    Object.entries(over).map(([key, r]) => [
      key,
      { key: key as SettingKey, value: false, source: 'default', changed: false, ...r },
    ]),
  )
const keys = (secs: { entries: SettingEntry[] }[]) => secs.map(s => s.entries.map(e => e.key))

describe('pageNote', () => {
  const tree: SettingsSchema = {
    ...schema,
    groups: [
      { id: 'game', pages: ['video', 'saves'], untitled: false, folded: false },
      { id: 'app', pages: ['general'], untitled: false, folded: false },
    ],
  }
  it('rows all of this device: the device’s line, on the computer and the phone', () => {
    const device = [entry('video.fps', { perDevice: true })]
    expect(pageNote(tree, 'video', device)).toBe('settingsUi.scope.pageNote.desktop')
    expect(pageNote({ ...tree, device: 'phone' }, 'video', device)).toBe(
      'settingsUi.scope.pageNote.phone',
    )
  })
  it('a page of the «App» group: the bar’s own line; any other: for every game', () => {
    expect(pageNote(tree, 'general', [theme])).toBeUndefined()
    expect(pageNote(tree, 'saves', [entry('saves.slots')])).toBe('settingsUi.scope.pageNote.games')
  })
})

describe('pageSections', () => {
  it('shows a row only while its showIf holds, and hides later phases', () => {
    expect(keys(pageSections(schema, 'video', {}, byKey, null))).toEqual([
      ['video.surround'],
      ['video.fps'],
    ])
    const values = { video: rows({ 'video.surround': { value: 'image' } }) }
    expect(keys(pageSections(schema, 'video', values, byKey, null))[0]).toEqual([
      'video.surround',
      'video.surroundImg',
    ])
  })

  it('keeps only the rows changed at the level, dropping empty sections', () => {
    const values = { video: rows({ 'video.fps': { source: 'console' } }) }
    const secs = pageSections(schema, 'video', values, byKey, 'console')
    expect(secs.map(s => s.id)).toEqual(['window'])
  })
})

describe('searchSections', () => {
  const words = (e: SettingEntry) => `${e.key} ${e.synonyms.join(' ')}`

  it('finds by synonym, accents and case aside, one section per page', () => {
    const secs = searchSections(schema, '  FRÁMERATE ', {}, byKey, words)
    expect(secs).toEqual([{ id: RESULTS, page: 'video', entries: [fps] }])
  })

  it('finds nothing for an empty query or a word nobody has', () => {
    expect(searchSections(schema, '  ', {}, byKey, words)).toEqual([])
    expect(searchSections(schema, 'zzzz', {}, byKey, words)).toEqual([])
  })
})

describe('anyStoredAt', () => {
  it('is true only for a value stored at the level itself, on any page', () => {
    const values = { video: rows({ 'video.fps': { source: 'global' } }) }
    expect(anyStoredAt(schema, values, 'global')).toBe(true)
    expect(anyStoredAt(schema, values, 'console')).toBe(false)
    expect(anyStoredAt(schema, {}, 'global')).toBe(false)
  })
})

describe('changedCount', () => {
  it('counts the shown rows set at the level', () => {
    const values = rows({ 'video.fps': { source: 'global' }, 'video.res3d': { source: 'global' } })
    expect(changedCount(schema, 'video', values, 'global')).toBe(1)
    expect(changedCount(schema, 'video', undefined, 'global')).toBe(0)
  })

  // #170: «Vibrazione» (per device, «Tutti i giochi» only) off.
  const vib = entry('touch.tvib', { levels: ['default', 'global'], perDevice: true })
  const port = entry('touch.tport', { levels: ['default', 'global', 'console', 'game'] })
  const clock = entry('saves.rtc', { levels: ['default', 'game', 'session'] })
  const touch: SettingsSchema = {
    ...schema,
    pages: ['touch', 'saves'],
    entries: [vib, port, clock],
  }
  const vibOff = rows({ 'touch.tvib': { value: false, source: 'global', changed: true } })

  it('counts a per-device value changed at the level edited (#170)', () => {
    expect(changedCount(touch, 'touch', vibOff, 'global')).toBe(1)
  })

  it('counts a row only «Tutti i giochi» sets at a console or a game too (#170)', () => {
    expect(changedCount(touch, 'touch', vibOff, 'console')).toBe(1)
    expect(changedCount(touch, 'touch', vibOff, 'game')).toBe(1)
    // A row the console can set counts only when the console set it.
    const inherited = rows({ 'touch.tport': { source: 'global' } })
    expect(changedCount(touch, 'touch', inherited, 'console')).toBe(0)
    expect(changedCount(touch, 'touch', inherited, 'global')).toBe(1)
    // A game's row never counts at a console's level.
    const game = rows({ 'saves.rtc': { source: 'game' } })
    expect(changedCount(touch, 'saves', game, 'console')).toBe(0)
    expect(changedCount(touch, 'saves', game, 'game')).toBe(1)
  })

  it('«Mostra solo le impostazioni modificate» shows what the count counts', () => {
    const tSchema: SettingsSchema = {
      ...touch,
      sections: [
        { page: 'touch', id: 'all', keys: ['touch.tvib', 'touch.tport'], untitled: false },
      ],
    }
    const map = new Map(tSchema.entries.map(e => [e.key, e]))
    const secs = pageSections(tSchema, 'touch', { touch: vibOff }, map, 'console')
    expect(keys(secs)).toEqual([['touch.tvib']])
  })

  it('Libreria counts the folders’ row, not the rows drawn on «Cartelle dei giochi» (#471)', () => {
    const lib: SettingsSchema = {
      ...schema,
      pages: ['library'],
      sections: [
        { page: 'library', id: 'folders', keys: ['library.folders'], untitled: false },
        { page: 'library', id: 'search', keys: ['library.watch'], untitled: false },
      ],
      entries: [
        entry('library.folders', { kind: { type: 'folders' }, default: [] }),
        entry('library.watch'),
      ],
    }
    const map = new Map(lib.entries.map(e => [e.key, e]))
    const watch = rows({ 'library.watch': { source: 'global' } })
    expect(changedCount(lib, 'library', watch, 'global')).toBe(0)
    const both = rows({
      'library.watch': { source: 'global' },
      'library.folders': { value: ['D:/A'], source: 'global' },
    })
    expect(changedCount(lib, 'library', both, 'global')).toBe(1)
    // What «Solo le modificate» draws on the page (SettingsView leaves «Ricerca» to its page).
    const drawn = pageSections(lib, 'library', { library: both }, map, 'global').filter(
      s => !onFoldersPage(s),
    )
    expect(keys(drawn)).toEqual([['library.folders']])
  })

  it('names the level a row is set at', () => {
    expect(rowLevel(vib, 'console')).toBe('global')
    expect(rowLevel(port, 'console')).toBe('console')
    expect(rowLevel(clock, 'console')).toBeNull()
    expect(rowLevel(clock, 'game')).toBe('game')
  })
})

describe('levels and consoles', () => {
  const game = (console: LibraryGame['console'], lastPlayed: number | null) =>
    ({ console, lastPlayed }) as LibraryGame

  it('offers the consoles with games, plus the open one, in the fixed order', () => {
    const games = [game('nds', null), game('gb', 5)]
    expect(scopeConsoles(games, ['3ds', null])).toEqual(['gb', 'nds', '3ds'])
  })

  it('finds the console played last', () => {
    expect(lastPlayedConsole([game('gb', 5), game('nds', 9), game('gba', null)])).toBe('nds')
    expect(lastPlayedConsole([game('gba', null)])).toBeNull()
    expect(lastPlayedConsole([game('gb', 5), game('nds', 9)], ['gb'])).toBe('gb')
  })

  it('offers only the consoles the page is for (#176)', () => {
    const games = [game('nds', null), game('gba', 5)]
    expect(scopeConsoles(games, ['3ds'], ['nds', '3ds'])).toEqual(['nds', '3ds'])
    expect(pageConsole('gba', ['nds', '3ds'], [game('3ds', 2), game('nds', 1)])).toBe('3ds')
    expect(pageConsole('gba', ['nds', '3ds'], [])).toBe('nds')
    expect(pageConsole('nds', ['nds', '3ds'], [game('3ds', 2)])).toBe('nds')
    expect(pageConsole('gba', [], [])).toBeNull()
  })

  // The real catalogue (the generated fixture): each page's console level is for the consoles
  // of its rows set per console, never a list typed here.
  it('each page of the catalogue offers the consoles its rows are about (#176)', () => {
    const byPage = new Map<string, SettingEntry[]>()
    for (const e of catalog.entries) {
      const real = entry(e.key as SettingKey, {
        page: e.page,
        levels: e.levels as SettingEntry['levels'],
        consoles: e.consoles as SettingEntry['consoles'],
      })
      byPage.set(e.page, [...(byPage.get(e.page) ?? []), real])
    }
    for (const page of catalog.pages) {
      const consoles = pageConsoles(byPage.get(page) ?? [])
      // Every page has rows for every console (or none per console): all of them. «Schermi e
      // immagine» too since it holds the picture (Ridisegno 2 · 11); its DS / 3DS block alone is
      // about the two-screen consoles.
      expect(consoles, page).toEqual(['gb', 'gbc', 'gba', 'nds', '3ds'])
    }
  })
})

describe('the scope bar', () => {
  const globalOnly = entry('general.theme', { levels: ['default', 'global'] })
  const perConsole = entry('video.fps')
  const perGame = entry('video.scale', { levels: ['default', 'global', 'game'] })
  const zelda = { level: 'game', console: 'gba', game: 'gba:01' } as const

  it('offers «Solo questo gioco» only for a game, on a page it can change', () => {
    expect(offersGameLevel([perGame], true)).toBe(true)
    expect(offersGameLevel([perGame], false)).toBe(false)
    expect(offersGameLevel([perConsole, globalOnly], true)).toBe(false)
  })

  it('lists the console’s level only with settings per console and a console chosen', () => {
    expect(scopeLevels([globalOnly], 'gba', true)).toEqual(['global'])
    expect(scopeLevels([perConsole], null, false)).toEqual(['global'])
    expect(scopeLevels([perConsole], 'gba', false)).toEqual(['global', 'console'])
    expect(scopeLevels([perConsole, perGame], 'gba', true)).toEqual(['global', 'console', 'game'])
    expect(scopeLevels([perGame], 'gba', true)).toEqual(['global', 'game'])
  })

  it('falls back to «Tutti i giochi» when the page has not the level chosen', () => {
    expect(effectiveLevel(['global', 'console'], 'console')).toBe('console')
    expect(effectiveLevel(['global', 'console'], 'game')).toBe('global')
  })

  it('edits the game’s or the console’s scope only when it has one', () => {
    expect(scopeAt('game', 'gb', zelda)).toEqual(zelda)
    expect(scopeAt('game', 'gb', null)).toEqual({ level: 'global' })
    expect(scopeAt('console', 'gb', zelda)).toEqual({ level: 'console', console: 'gb' })
    expect(scopeAt('console', null, null)).toEqual({ level: 'global' })
    expect(scopeAt('global', 'gb', zelda)).toEqual({ level: 'global' })
  })
})

describe('rangedSpeeds', () => {
  // The catalogue's own levels: `speed.slow` only at «Tutti i giochi», `speed.ffval` also a game's.
  const real = (key: SettingKey) =>
    entry(key, {
      levels: catalog.entries.find(e => e.key === key)!.levels as SettingEntry['levels'],
    })
  const sec = { id: 'speed', page: 'speed', entries: [real('speed.ffval'), real('speed.slow')] }
  const speedSchema = { ...schema, entries: sec.entries }
  const lockedAt = (level: 'global' | 'console' | 'game') => (e: SettingEntry) =>
    lockReason(e, speedSchema, level, level === 'global' ? null : 'gba') !== null

  it('one range row only where both speeds can change at the level edited', () => {
    expect(rangedSpeeds(sec, lockedAt('global'))).toBe(true)
    // A console's level: neither accepts it; a game's: «Lento» does not.
    expect(rangedSpeeds(sec, lockedAt('console'))).toBe(false)
    expect(rangedSpeeds(sec, lockedAt('game'))).toBe(false)
    // A block with one of the two (a search): their own rows.
    expect(rangedSpeeds({ ...sec, entries: [sec.entries[0]!] }, lockedAt('global'))).toBe(false)
  })
})

describe('aboutOtherConsoles', () => {
  const ds = (key: SettingKey) => entry(key, { consoles: ['nds', '3ds'] })
  const screens = {
    id: 'screens',
    page: 'screens',
    entries: [ds('screens.gap'), ds('screens.rot')],
  }
  const mixed = { ...screens, entries: [ds('screens.gap'), entry('video.scale')] }

  it('leaves out the DS / 3DS blocks at a one-screen console’s level only', () => {
    expect(aboutOtherConsoles(screens, 'gba')).toBe(true)
    expect(aboutOtherConsoles(screens, 'gb')).toBe(true)
    expect(aboutOtherConsoles(screens, 'nds')).toBe(false)
    // «Tutti i giochi»: no console, every block.
    expect(aboutOtherConsoles(screens, null)).toBe(false)
    // A block with one row for every console stays (that row locked with its reason).
    expect(aboutOtherConsoles(mixed, 'gba')).toBe(false)
  })
})

describe('withScreenBlock', () => {
  const sec = (id: string, ...consoles: string[]) =>
    ({ page: 'screens', id, entries: [{ key: id, consoles }] }) as unknown as ShownSection
  const all = [sec('layout', 'nds', '3ds'), sec('effect'), sec('image'), sec('screens', 'nds')]
  const shape = (s: ShownSection[]) => s.map(x => `${x.id}:${x.entries.map(e => e.key).join('+')}`)

  it('puts the layout rows first in one DS block at a DS level (a11-035)', () => {
    expect(shape(withScreenBlock(all, 'nds'))).toEqual([
      'screens:layout+screens',
      'effect:effect',
      'image:image',
    ])
  })
  it('keeps the block after «Immagine» at «Tutti i giochi»', () => {
    expect(shape(withScreenBlock(all, null))).toEqual([
      'effect:effect',
      'image:image',
      'screens:layout+screens',
    ])
  })
})
