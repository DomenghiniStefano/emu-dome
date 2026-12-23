import { describe, expect, it } from 'vitest'
import type { GameId, LibraryGame } from '@/emu'
import {
  START,
  TRAIL_MAX,
  arrivalFor,
  arrived,
  backFrom,
  closeDetails,
  jumpTo,
  openDetails,
  moved,
  openSection,
  pickSection,
  remapFor,
  savesFor,
  settingRowFor,
  settingsFor,
  showingDetails,
  upTo,
} from './route'
import { SECTIONS, sectionOf } from './sections'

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
    const away = pickSection(openDetails(START, id), 'saves')
    expect(away.section).toBe('saves')
    expect(showingDetails(away)).toBe(false)
    // The rail's (or the tab bar's) Library: the grid, on the game's cover.
    const again = pickSection(away, 'library')
    expect(showingDetails(again)).toBe(false)
    expect(arrivalFor(again, 'library')).toEqual({ section: 'library', cover: id })
    // The rail's Library on the details themselves: back to the grid.
    expect(showingDetails(pickSection(openDetails(START, id), 'library'))).toBe(false)
    // «Apri la libreria» from Saves, and Android's back, are the library as it is.
    expect(showingDetails(openSection(away, 'library'))).toBe(true)
  })

  it('the jumps from a game carry it to the section they open, typed per section', () => {
    const d = openDetails(START, id)
    expect(arrivalFor(savesFor(d, id), 'saves')).toEqual({
      section: 'saves',
      game: id,
      importing: false,
    })
    expect(arrivalFor(savesFor(d, id, true), 'saves')?.importing).toBe(true)
    const settings = settingsFor(d, game)
    expect(settings.section).toBe('settings')
    expect(arrivalFor(settings, 'settings')?.game).toEqual({
      scope: { level: 'game', console: 'gba', game: id },
      title: 'Test',
    })
    expect(arrivalFor(settings, 'settings')?.row).toBeNull()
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
    expect(jumpTo(from, 'cloudGames')).toMatchObject({ section: 'cloud', arrival: null })
    const hidden = jumpTo(openDetails(START, id), 'hiddenGames')
    expect(showingDetails(hidden)).toBe(false)
    expect(arrivalFor(hidden, 'library')).toEqual({ section: 'library', hidden: true })
    expect(arrivalFor(jumpTo(from, 'importSave'), 'saves')).toEqual({
      section: 'saves',
      game: null,
      importing: true,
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
    // X03's notice of a new version: Settings › Informazioni with «Novità» open (#209).
    expect(arrivalFor(jumpTo(from, 'news'), 'settings')).toEqual({
      section: 'settings',
      game: null,
      row: 'about.news',
      edit: true,
    })
    // The Cloud section's «Impostazioni di sincronizzazione»: Settings › Cloud, its row lit.
    expect(arrivalFor(jumpTo(openSection(START, 'cloud'), 'syncSettings'), 'settings')).toEqual({
      section: 'settings',
      game: null,
      row: 'cloud.ssaves',
    })
    // A notice of no audio: the output row on a computer, the latency on a phone (no output row).
    expect(arrivalFor(jumpTo(START, 'audioSettings', 'desktop'), 'settings')?.row).toBe('audio.out')
    expect(arrivalFor(jumpTo(START, 'audioSettings', 'phone'), 'settings')?.row).toBe('audio.lat')
  })

  it('«Controller e tastiera» is a page of Settings: lit as Settings, left by it, back to it', () => {
    expect(SECTIONS).toEqual(['library', 'saves', 'cloud', 'settings'])
    const settings = moved(START, pickSection(START, 'settings'))
    const controls = moved(settings, openSection(settings, 'controls'))
    expect(sectionOf(controls.section)).toBe('settings')
    // The remap jumps land on it, lit as Settings too.
    expect(sectionOf(jumpTo(START, 'remapPad').section)).toBe('settings')
    // The Navigation's Settings goes back to the list of pages; the phone's back too.
    expect(pickSection(controls, 'settings').section).toBe('settings')
    expect(backFrom(controls)?.section).toBe('settings')
  })

  it('«‹ Impostazioni» on «Controller e tastiera» is a back: the page never goes onto the trail', () => {
    const settings = moved(START, pickSection(START, 'settings'))
    const controls = moved(settings, openSection(settings, 'controls'))
    const up = upTo(controls, 'settings')
    expect(up.section).toBe('settings')
    expect(up.trail).toEqual(['library'])
    // Android's back from there goes to the Library, not to the controls page again.
    expect(backFrom(up)?.section).toBe('library')
    // Reached by a jump (no Settings visit on the trail): the trail stays.
    const jumped = moved(START, jumpTo(START, 'remapPad'))
    expect(upTo(jumped, 'settings').trail).toEqual(['library'])
  })

  it('an arrival is dropped once read; a route without one is left as it is', () => {
    const r = savesFor(START, id)
    expect(arrived(r).arrival).toBeNull()
    expect(arrived(START)).toBe(START)
    // Opening a section drops what was meant for another.
    expect(openSection(r, 'controls').arrival).toBeNull()
  })

  it('remembers the sections left, the latest last, each once (#29)', () => {
    const saves = moved(START, pickSection(START, 'saves'))
    expect(saves.trail).toEqual(['library'])
    const settings = moved(saves, pickSection(saves, 'settings'))
    expect(settings.trail).toEqual(['library', 'saves'])
    // Back to a section already on the trail: it leaves its older place.
    const again = moved(settings, pickSection(settings, 'saves'))
    expect(again.trail).toEqual(['library', 'settings'])
    // A move inside the section (a game's details in the Library) adds nothing.
    expect(moved(START, openDetails(START, id)).trail).toEqual([])
  })

  it('remembers at most TRAIL_MAX sections', () => {
    let r = START
    for (let i = 0; i < 3 * TRAIL_MAX; i++)
      r = moved(r, pickSection(r, i % 2 ? 'library' : i % 3 ? 'saves' : 'cloud'))
    expect(r.trail.length).toBeLessThanOrEqual(TRAIL_MAX)
  })

  it('back on the phone goes along the trail, then to the Library, then leaves (#29)', () => {
    const saves = moved(START, pickSection(START, 'saves'))
    const cloud = moved(saves, pickSection(saves, 'cloud'))
    const one = backFrom(cloud)
    expect(one?.section).toBe('saves')
    expect(one?.trail).toEqual(['library'])
    const two = one && backFrom(one)
    expect(two?.section).toBe('library')
    expect(two && backFrom(two)).toBeNull()
    // No trail left (after a restart of the shell, say): the Library first.
    const lone = { ...cloud, trail: [] }
    expect(backFrom(lone)?.section).toBe('library')
    // The details the Library kept come back with it.
    const away = moved(openDetails(START, id), pickSection(openDetails(START, id), 'saves'))
    expect(showingDetails(backFrom(away)!)).toBe(true)
  })
})
