// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  Step,
  canSkipShow,
  footActions,
  foldersState,
  nextStep,
  prevStep,
  stepNumber,
  stepScene,
  type StepContext,
} from './steps'

const ctx: StepContext = {
  folders: 'found',
  pad: false,
  tried: false,
  imported: false,
  games: true,
}

describe('nextStep / prevStep', () => {
  it('runs the presentation, then the setup, then «Tutto pronto», then ends', () => {
    const seen: string[] = []
    for (let s: Step | null = Step.Welcome; s; s = nextStep(s, true)) seen.push(s)
    expect(seen).toEqual([
      'welcome',
      'find',
      'resume',
      'play',
      'folders',
      'controller',
      'saves',
      'ready',
    ])
  })

  it('leaves the saves step out while the library has no games, both ways', () => {
    expect(nextStep(Step.Controller, false)).toBe('ready')
    expect(prevStep(Step.Ready, false)).toBe('controller')
    expect(prevStep(Step.Ready, true)).toBe('saves')
  })

  it('has nothing before the welcome', () => {
    expect(prevStep(Step.Welcome, true)).toBeNull()
    expect(prevStep(Step.Folders, true)).toBe('play')
  })
})

describe('stepNumber', () => {
  it('lights the presentation dot and the setup segment, «Tutto pronto» past the last', () => {
    expect([Step.Welcome, Step.Play].map(stepNumber)).toEqual([1, 4])
    expect([Step.Folders, Step.Controller, Step.Saves, Step.Ready].map(stepNumber)).toEqual([
      1, 2, 3, 4,
    ])
  })
})

describe('foldersState', () => {
  it('follows the library: empty, searching, found, folders with no game', () => {
    expect(foldersState({ scanning: false, folders: [], games: [] })).toBe('empty')
    expect(foldersState({ scanning: true, folders: [], games: [] })).toBe('search')
    expect(foldersState({ scanning: true, folders: [1], games: [1] })).toBe('search')
    expect(foldersState({ scanning: false, folders: [1], games: [1] })).toBe('found')
    expect(foldersState({ scanning: false, folders: [1], games: [] })).toBe('none')
  })
})

describe('stepScene', () => {
  it('the controller scene waits, then connects, then plays the test once a key was pressed', () => {
    expect(stepScene(Step.Controller, ctx)).toBe('padWaiting')
    expect(stepScene(Step.Controller, { ...ctx, pad: true })).toBe('padConnected')
    expect(stepScene(Step.Controller, { ...ctx, pad: true, tried: true })).toBe('padTest')
  })
  it('the saves and «Tutto pronto» follow what was done', () => {
    expect(stepScene(Step.Saves, { ...ctx, imported: true })).toBe('savesImported')
    expect(stepScene(Step.Ready, { ...ctx, games: false })).toBe('readyNoGames')
    expect(stepScene(Step.Folders, { ...ctx, folders: 'none' })).toBe('none')
  })
  it('«Tutto pronto» shows the search, never «no games», while a search runs', () => {
    expect(stepScene(Step.Ready, { ...ctx, folders: 'search', games: false })).toBe('search')
    expect(stepScene(Step.Ready, { ...ctx, folders: 'search', games: true })).toBe('search')
  })
})

describe('footActions', () => {
  it('«Salta la presentazione» on the welcome and the presentation but its last scene', () => {
    expect(canSkipShow(Step.Resume)).toBe(true)
    expect(footActions(Step.Welcome, ctx)).toEqual({ main: 'next', low: 'skipShow' })
    expect(footActions(Step.Play, ctx)).toEqual({ main: 'next' })
  })
  it('step 1 picks a folder until games are found or searched for', () => {
    expect(footActions(Step.Folders, { ...ctx, folders: 'empty' })).toEqual({
      main: 'pick',
      low: 'skip',
    })
    expect(footActions(Step.Folders, { ...ctx, folders: 'none' })).toEqual({
      main: 'pickOther',
      low: 'skip',
    })
    expect(footActions(Step.Folders, { ...ctx, folders: 'search' })).toEqual({ main: 'next' })
  })
  it('the controller step offers «Salta» only with a controller connected; the end finishes', () => {
    expect(footActions(Step.Controller, ctx)).toEqual({ main: 'next' })
    expect(footActions(Step.Controller, { ...ctx, pad: true })).toEqual({
      main: 'next',
      low: 'skip',
    })
    expect(footActions(Step.Ready, ctx)).toEqual({ main: 'finish' })
  })
})
