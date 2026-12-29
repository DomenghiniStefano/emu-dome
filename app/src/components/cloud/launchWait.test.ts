// @vitest-environment node
// The steps of opening a game another device has (#195), for every answer of the check.
import { describe, expect, it } from 'vitest'
import { launchStep, waitShare } from './launchWait'

describe('launchStep', () => {
  it('opens when nobody else has it', () => {
    expect(launchStep({ kind: 'free' }, false)).toEqual({ kind: 'open' })
    expect(launchStep({ kind: 'here' }, true)).toEqual({ kind: 'open' })
  })

  it('waits for a push running there, asked or not', () => {
    const closing = { kind: 'closing', name: 'Phone', done: 3, total: 9, beat: 1 } as const
    const wait = { kind: 'wait', reason: 'closing', device: 'Phone', done: 3, total: 9 }
    expect(launchStep(closing, false)).toEqual(wait)
    expect(launchStep(closing, true)).toEqual(wait)
  })

  it('asks about a device still playing, and waits for it after «Aspetta»', () => {
    const open = { kind: 'elsewhere', name: 'PC', since: 5, beat: 9 } as const
    expect(launchStep(open, false)).toEqual({ kind: 'askOpen', device: 'PC', since: 5 })
    expect(launchStep(open, true)).toEqual({
      kind: 'wait',
      reason: 'open',
      device: 'PC',
      done: 0,
      total: 0,
    })
  })

  it('asks about saves that did not go up there, waiting or not', () => {
    const failed = { kind: 'notUploaded', name: 'PC', closed: 7 } as const
    const ask = { kind: 'askNotUploaded', device: 'PC', closed: 7 }
    expect(launchStep(failed, false)).toEqual(ask)
    expect(launchStep(failed, true)).toEqual(ask)
  })
})

describe('waitShare', () => {
  it('is null until the size is known, then 0–100', () => {
    expect(waitShare(0, 0)).toBeNull()
    expect(waitShare(5, 10)).toBe(50)
    expect(waitShare(20, 10)).toBe(100)
  })
})
