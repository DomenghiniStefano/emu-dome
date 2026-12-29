// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { GameId, LibraryGame } from '@/emu'
import {
  START,
  TRAIL_MAX,
  arrivalFor,
  arrived,
  back,
  closeDetails,
  jumpTo,
  openDetails,
  moved,
  openSection,
  pickSection,
  remapFor,
  leftSettingsSub,
  savesFor,
  settingRowFor,
  settingsFor,
  showingDetails,
  shownKey,
  upTo,
  upToSettingsPage,
  type Route,
} from './route'
import { SECTIONS, leavesNotifications, navSections, sectionOf } from './sections'

const id = 'gba:00ff' as GameId
const game = { id, console: 'gba', title: 'Test' } as Pick<LibraryGame, 'id' | 'console' | 'title'>

describe('the shell route', () => {
  it('starts on the library grid with nothing to arrive at', () => {
    expect(START).toEqual({ section: 'library', details: null, arrival: null, trail: [] })
    expect(showingDetails(START)).toBe(false)
  })

  it('back from the details is the grid, its cover focused once', () => {
    const d = openDetails(START, id)
    expect(showingDetails(d)).toBe(true)
    const back = closeDetails(d)
    expect(showingDetails(back)).toBe(false)
    expect(arrivalFor(back, 'library')).toEqual({ section: 'library', cover: id })
    expect(arrivalFor(arrived(back), 'library')).toBeNull()
  })

  it('keeps the details while another section is open; the rail goes to the grid (#127)', () => {
    const away = pickSection(openDetails(START, id), 'settings')
    expect(away.section).toBe('settings')
    expect(showingDetails(away)).toBe(false)
    // The rail's (or the tab bar's) Library: the grid, on the game's cover.
    const again = pickSection(away, 'library')
    expect(showingDetails(again)).toBe(false)
    expect(arrivalFor(again, 'library')).toEqual({ section: 'library', cover: id })
    // The rail's Library on the details themselves: back to the grid.
    expect(showingDetails(pickSection(openDetails(START, id), 'library'))).toBe(false)
    // «Apri la libreria» from another place, and a back along the trail, are the library as it is.
    expect(showingDetails(openSection(away, 'library'))).toBe(true)
  })

  it('the jumps from a game carry it to the section they open, typed per section', () => {
    const d = openDetails(START, id)
    expect(arrivalFor(savesFor(d, id), 'settings')).toEqual({
      section: 'settings',
      game: null,
      row: null,
      page: 'saves',
      sub: 'allSaves',
      saveGame: id,
    })
    expect(arrivalFor(savesFor(d, id, true), 'settings')?.sub).toBe('importSave')
    const settings = settingsFor(d, game)
    expect(settings.section).toBe('settings')
    expect(arrivalFor(settings, 'settings')?.game).toEqual({
      scope: { level: 'game', console: 'gba', game: id },
      title: 'Test',
    })
    expect(arrivalFor(settings, 'settings')?.row).toBeNull()
    // A row of the details' «Impostazioni»: the game's level and that row, together.
    const onRow = arrivalFor(settingsFor(d, game, 'video.filter'), 'settings')
    expect(onRow?.row).toBe('video.filter')
    expect(onRow?.game?.scope.level).toBe('game')
    expect(arrivalFor(settings, 'controls')).toBeNull()
    expect(arrivalFor(remapFor(d, game), 'controls')?.game?.title).toBe('Test')
    // The details stay remembered behind every jump.
    expect(remapFor(d, game).details).toBe(id)
  })

  it('the search opens one setting on its page, for every game, the details kept', () => {
    const r = settingRowFor(openDetails(START, id), 'video.vsync')
    expect(r.section).toBe('settings')
    expect(arrivalFor(r, 'settings')).toEqual({
      section: 'settings',
      game: null,
      row: 'video.vsync',
    })
    expect(r.details).toBe(id)
  })

  it('a jump opens the section where a feature lives, for what it is about (#112)', () => {
    const from = openSection(START, 'settings')
    expect(arrivalFor(jumpTo(from, 'cloudGames'), 'settings')).toMatchObject({
      page: 'cloud',
      sub: 'cloudGames',
    })
    const hidden = jumpTo(openDetails(START, id), 'hiddenGames')
    expect(showingDetails(hidden)).toBe(false)
    expect(arrivalFor(hidden, 'library')).toEqual({ section: 'library', hidden: true })
    expect(arrivalFor(jumpTo(from, 'importSave'), 'settings')).toEqual({
      section: 'settings',
      game: null,
      row: null,
      page: 'saves',
      sub: 'importSave',
      saveGame: null,
    })
    expect(arrivalFor(jumpTo(from, 'remapPad'), 'controls')).toEqual({
      section: 'controls',
      game: null,
      keyboard: false,
    })
    expect(arrivalFor(jumpTo(from, 'remapKeyboard'), 'controls')?.keyboard).toBe(true)
    expect(arrivalFor(jumpTo(openSection(START, 'controls'), 'touchEditor'), 'settings')).toEqual({
      section: 'settings',
      game: null,
      row: 'touch.tedit',
      edit: true,
    })
    // E05's «Usa i controlli touch»: the page, its editor's row lit, the editor not opened.
    expect(arrivalFor(jumpTo(openSection(START, 'controls'), 'touchSettings'), 'settings')).toEqual(
      { section: 'settings', game: null, row: 'touch.tedit' },
    )
    // X03's notice of a new version: Settings › Informazioni with «Novità» open (#209).
    expect(arrivalFor(jumpTo(from, 'news'), 'settings')).toEqual({
      section: 'settings',
      game: null,
      row: 'about.news',
      edit: true,
    })
    // A notice of no audio: the output row on a computer, the latency on a phone (no output row).
    expect(arrivalFor(jumpTo(START, 'audioSettings', 'desktop'), 'settings')?.row).toBe('audio.out')
    expect(arrivalFor(jumpTo(START, 'audioSettings', 'phone'), 'settings')?.row).toBe('audio.lat')
  })

  it('the roots are Libreria, Notifiche, Impostazioni; the phone shows three, elsewhere two', () => {
    expect(SECTIONS).toEqual(['library', 'notifications', 'settings'])
    expect(navSections(true)).toEqual(['library', 'notifications', 'settings'])
    expect(navSections(false)).toEqual(['library', 'settings'])
  })

  it('Notifiche stays while the device is unknown (the shell back after a game)', () => {
    expect(leavesNotifications('notifications', false, false)).toBe(false)
    expect(leavesNotifications('notifications', true, true)).toBe(false)
    expect(leavesNotifications('notifications', false, true)).toBe(true)
    expect(leavesNotifications('settings', false, true)).toBe(false)
  })

  it('Controller e tastiera is an inner page of Settings, Saves and Cloud pages of it', () => {
    expect(sectionOf('controls')).toBe('settings')
    // The jumps that led to the old Saves and Cloud sections land on their pages under Settings.
    expect(sectionOf(jumpTo(START, 'remapPad').section)).toBe('settings')
    expect(sectionOf(jumpTo(START, 'cloudGames').section)).toBe('settings')
    expect(sectionOf(jumpTo(START, 'importSave').section)).toBe('settings')
    expect(sectionOf(savesFor(openDetails(START, id), id).section)).toBe('settings')
    // The Navigation's Settings goes back to the list of pages.
    expect(pickSection(openSection(START, 'controls'), 'settings').section).toBe('settings')
  })

  it('an arrival is dropped once read; a route without one is left as it is', () => {
    const r = savesFor(START, id)
    expect(arrived(r).arrival).toBeNull()
    expect(arrived(START)).toBe(START)
    // Opening a section drops what was meant for another.
    expect(openSection(r, 'controls').arrival).toBeNull()
  })

  it('remembers the places left, the latest last, each once (#29)', () => {
    const go = (r: Route, to: Route) => moved(r, to)
    const settings = go(START, openSection(START, 'settings'))
    expect(settings.trail).toEqual(['library'])
    const notices = go(settings, openSection(settings, 'notifications'))
    expect(notices.trail).toEqual(['library', 'settings'])
    // Back to a place already on the trail: it leaves its older place.
    const again = go(notices, openSection(notices, 'settings'))
    expect(again.trail).toEqual(['library', 'notifications'])
    // A move inside the section (a game's details in the Library) adds nothing.
    expect(moved(START, openDetails(START, id)).trail).toEqual([])
  })

  it('remembers at most TRAIL_MAX places', () => {
    let r = START
    for (let i = 0; i < 3 * TRAIL_MAX; i++)
      r = moved(r, openSection(r, i % 2 ? 'library' : i % 3 ? 'settings' : 'notifications'))
    expect(r.trail.length).toBeLessThanOrEqual(TRAIL_MAX)
  })

  it('Settings picked from «Controller e tastiera» never puts the page on the trail', () => {
    const settings = pickSection(START, 'settings')
    const controls = moved(settings, openSection(settings, 'controls'))
    const up = upTo(controls, 'settings')
    expect(up).toMatchObject({ section: 'settings', trail: [] })
    expect(back(up)?.section).toBe('library')
    // Reached by a jump (no Settings visit on the trail): the trail stays.
    const jumped = moved(START, jumpTo(START, 'remapPad'))
    expect(upTo(jumped, 'settings').trail).toEqual(['library'])
    // A page picked there (the SideNav): Settings opens on it, the trail as `upTo` leaves it.
    expect(upToSettingsPage(controls, 'audio')).toMatchObject({
      section: 'settings',
      trail: [],
      arrival: { section: 'settings', page: 'audio' },
    })
  })

  it('a Navigation pick is a root: the history starts again there', () => {
    const deep = moved(openSection(START, 'controls'), openSection(START, 'notifications'))
    expect(deep.trail).not.toEqual([])
    expect(pickSection(deep, 'settings')).toMatchObject({ section: 'settings', trail: [] })
    expect(pickSection(deep, 'notifications')).toMatchObject({
      section: 'notifications',
      trail: [],
    })
  })

  describe('back only navigates (package DS.md §3 «Indietro è navigazione»)', () => {
    it('an inner page goes back to the page it was opened from, as it is', () => {
      // Settings › «Controller e tastiera», then a game's details from it.
      const settings = pickSection(START, 'settings')
      const controls = moved(settings, openSection(settings, 'controls'))
      const details = moved(controls, openDetails(controls, id))
      expect(back(details)).toMatchObject({ section: 'controls', trail: ['settings'] })
      // Its details stay remembered behind it.
      expect(back(details)?.details).toBe(id)
      expect(back(back(details)!)).toMatchObject({ section: 'settings', trail: [] })
    })

    it('details › backups › «Dettagli» › Back shows «Tutti i salvataggi» again', () => {
      const details = moved(START, openDetails(START, id))
      const saves = moved(details, savesFor(details, id))
      const again = moved(saves, leftSettingsSub(openDetails(saves, id), 'saves', 'allSaves'))
      const one = back(again)!
      expect(one.section).toBe('settings')
      // Shown again by Back: its own B stays in Settings.
      expect(arrivalFor(one, 'settings')).toMatchObject({
        page: 'saves',
        sub: 'allSaves',
        returned: true,
      })
      expect(one.settingsSub).toBeNull()
    })

    it('a game opened from «Tutti i salvataggi» goes back to it, once', () => {
      const settings = pickSection(START, 'settings')
      const inner = moved(settings, leftSettingsSub(openDetails(settings, id), 'saves', 'allSaves'))
      const left = back(inner)!
      expect(left.section).toBe('settings')
      expect(arrivalFor(left, 'settings')).toMatchObject({ page: 'saves', sub: 'allSaves' })
      // Read once: a later Back to Settings does not repeat it.
      expect(left.settingsPage).toBeNull()
      // A Navigation pick forgets it.
      expect(pickSection(inner, 'settings')).toMatchObject({
        settingsPage: null,
        settingsSub: null,
      })
    })

    it('an inner page with nothing behind it goes up to its root', () => {
      const lone = { ...openSection(START, 'controls'), trail: [] }
      expect(back(lone)).toMatchObject({ section: 'settings', trail: [] })
      // A game's details go back to the grid, on their cover.
      const d = openDetails(START, id)
      expect(showingDetails(back(d)!)).toBe(false)
      expect(arrivalFor(back(d)!, 'library')).toEqual({ section: 'library', cover: id })
    })

    it('a root other than the Library goes to the Library, then back leaves', () => {
      for (const root of ['notifications', 'settings'] as const) {
        const r = pickSection(openDetails(START, id), root)
        const lib = back(r)
        expect(lib).toMatchObject({ section: 'library', trail: [] })
        // The Library's root is its grid, not the details left behind.
        expect(showingDetails(lib!)).toBe(false)
        expect(back(lib!)).toBeNull()
      }
      expect(back(START)).toBeNull()
    })

    it('never changes what the page holds: no arrival comes back', () => {
      const lit = moved(START, settingRowFor(START, 'video.vsync'))
      expect(back(lit)?.arrival).toBeNull()
      expect(back({ ...lit, trail: [] })).toMatchObject({ section: 'library', arrival: null })
    })
  })
})

describe('what the shell’s page shows', () => {
  it('keeps one mount between Settings and «Controller e tastiera», so a search survives', () => {
    const settings = openSection(START, 'settings')
    expect(shownKey(openSection(settings, 'controls'), 0)).toBe(shownKey(settings, 0))
    expect(shownKey(settings, 1)).not.toBe(shownKey(settings, 0))
    expect(shownKey(openSection(settings, 'library'), 0)).not.toBe(shownKey(settings, 0))
    expect(shownKey(openDetails(START, 'gba:01'), 0)).toBe('gba:01:0')
  })
})
