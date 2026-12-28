import { describe, expect, it } from 'vitest'
import type { GameId } from '@/emu'
import {
  START,
  back,
  closeDetails,
  moved,
  openDetails,
  openSection,
  pickSection,
  type Route,
} from './route'
import { PAGE_TRANSITION, PageMotion, pageMotion, pageMove } from './pageMotion'

const game = 'gba:01' as GameId
const step = (from: Route, to: Route | null) => pageMove(from, to ?? START)

describe('pageMove', () => {
  it('a bottom-bar root from another section is a root, whatever the trail held', () => {
    const settings = pickSection(START, 'settings')
    expect(pageMove(START, settings)).toBe('root')
    const details = moved(START, openDetails(START, game))
    expect(pageMove(details, pickSection(details, 'notifications'))).toBe('root')
    // Back from a root other than the Library goes to the Library as a root too.
    expect(step(settings, back(settings))).toBe('root')
  })

  it('a move into a page is forward, Back from it back', () => {
    const settings = pickSection(START, 'settings')
    const saves = moved(settings, openSection(settings, 'saves'))
    expect(pageMove(settings, saves)).toBe('forward')
    expect(step(saves, back(saves))).toBe('back')
    const details = moved(START, openDetails(START, game))
    expect(pageMove(START, details)).toBe('forward')
    expect(pageMove(details, closeDetails(details))).toBe('back')
  })
})

describe('pageMotion', () => {
  it('the phone pushes, pops and fades through; desktop and TV always fade', () => {
    expect(pageMotion(true, 'forward')).toBe(PageMotion.Push)
    expect(pageMotion(true, 'back')).toBe(PageMotion.Pop)
    expect(pageMotion(true, 'root')).toBe(PageMotion.Through)
    for (const move of ['forward', 'back', 'root'] as const)
      expect(pageMotion(false, move)).toBe(PageMotion.Fade)
  })

  it('no motion names a `leave-from`: a leave starts from where the page is', () => {
    for (const classes of Object.values(PAGE_TRANSITION))
      expect(Object.keys(classes)).not.toContain('leaveFromClass')
  })
})
