// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { startsFresh, type ResumePoint } from './gameDetails'

const never = { lastPlayed: null, playTimeSecs: 0 }
const played = { lastPlayed: 1_000, playTimeSecs: 600 }
const nothing: ResumePoint = { slot: null, thumbUrl: null, none: true }
const inGameOnly: ResumePoint = { slot: null, thumbUrl: null, none: false }
const quick: ResumePoint = { slot: 0, thumbUrl: null, none: false }

describe('startsFresh («Gioca» or «Riprendi»)', () => {
  it('says «Gioca» for a game with nothing saved', () => {
    expect(startsFresh(never, nothing)).toBe(true)
    expect(startsFresh(played, nothing)).toBe(true)
  })

  it('says «Gioca» for a game never played while the saves are not read or not readable', () => {
    expect(startsFresh(never, null)).toBe(true)
  })

  it('says «Riprendi» for a game played whose saves are not read', () => {
    expect(startsFresh(played, null)).toBe(false)
  })

  it('says «Gioca» for a game never played that only has an in-game save', () => {
    expect(startsFresh(never, inGameOnly)).toBe(true)
  })

  it('says «Riprendi» for an in-game save of a game played', () => {
    expect(startsFresh(played, inGameOnly)).toBe(false)
  })

  it('says «Riprendi» whenever a quick save is there', () => {
    expect(startsFresh(never, quick)).toBe(false)
    expect(startsFresh(played, quick)).toBe(false)
  })
})
