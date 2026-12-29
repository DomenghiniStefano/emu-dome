// @vitest-environment node
// The bar of a closed game's push (#195): a short push never shows, «done» for a moment, a
// failure until dismissed or a later push went through, and the words of its causes.
import { describe, expect, it } from 'vitest'
import type { CloudProgress, CloudPushEvent, GameId } from '@/emu'
import {
  applyPushEvent,
  barShown,
  failReasonKey,
  keptBars,
  nextChange,
  pushAmount,
  PUSH_BAR_DELAY_MS,
  PUSH_DONE_VISIBLE_MS,
  retrying,
  type PushBar,
} from './pushBar'

const id = (hex: string) => `gba:${hex}` as GameId
const event = (hex: string, state: CloudPushEvent['state']): CloudPushEvent => ({
  id: id(hex),
  title: `Game ${hex}`,
  state,
})
const offline = { code: 'cloudOffline' } as const

describe('applyPushEvent', () => {
  it('keeps one bar per game, the newest last', () => {
    let bars: PushBar[] = []
    bars = applyPushEvent(bars, event('01', { kind: 'started' }), 10)
    bars = applyPushEvent(bars, event('02', { kind: 'started' }), 20)
    bars = applyPushEvent(bars, event('01', { kind: 'failed', error: offline }), 30)
    expect(bars.map(b => [b.id, b.state, b.since])).toEqual([
      [id('02'), 'pushing', 20],
      [id('01'), 'failed', 30],
    ])
    expect(bars[1]?.error).toEqual(offline)
    bars = applyPushEvent(bars, event('01', { kind: 'done' }), 40)
    expect(bars.find(b => b.id === id('01'))).toMatchObject({ state: 'done', error: null })
  })

  it('a «Riprova» shows at once and stays turning until its push ended', () => {
    let bars = applyPushEvent([], event('01', { kind: 'failed', error: offline }), 0)
    bars = retrying(bars, id('01'), 100)
    expect(bars[0]).toMatchObject({ state: 'pushing', retrying: true, error: null })
    expect(barShown(bars[0] as PushBar, 100)).toBe(true)
    bars = applyPushEvent(bars, event('01', { kind: 'started' }), 110)
    expect(bars[0]?.retrying).toBe(true)
    bars = applyPushEvent(bars, event('01', { kind: 'done' }), 120)
    expect(bars[0]?.retrying).toBe(false)
  })
})

describe('when a bar shows', () => {
  const bar = (state: PushBar['state'], since = 0): PushBar => ({
    id: id('01'),
    title: 'T',
    state,
    error: null,
    since,
    retrying: false,
  })

  it('shows a push only once it lasted', () => {
    expect(barShown(bar('pushing'), PUSH_BAR_DELAY_MS - 1)).toBe(false)
    expect(barShown(bar('pushing'), PUSH_BAR_DELAY_MS)).toBe(true)
    expect(nextChange([bar('pushing')], 500)).toBe(PUSH_BAR_DELAY_MS - 500)
  })

  it('shows «done» for a moment, then drops it', () => {
    expect(barShown(bar('done'), PUSH_DONE_VISIBLE_MS - 1)).toBe(true)
    expect(barShown(bar('done'), PUSH_DONE_VISIBLE_MS)).toBe(false)
    expect(keptBars([bar('done'), bar('failed')], PUSH_DONE_VISIBLE_MS)).toEqual([bar('failed')])
    expect(nextChange([bar('done')], 1000)).toBe(PUSH_DONE_VISIBLE_MS - 1000)
  })

  it('keeps a failure whatever the time, with nothing to wait for', () => {
    expect(barShown(bar('failed'), 10 ** 9)).toBe(true)
    expect(nextChange([bar('failed')], 10 ** 9)).toBeNull()
    expect(nextChange([], 0)).toBeNull()
  })
})

describe('pushAmount', () => {
  const p = (done: number, total: number): CloudProgress => ({
    phase: 'pushing',
    game: id('01'),
    title: null,
    cancellable: false,
    done,
    total,
    step: null,
    steps: null,
  })

  it('says the bytes only once the first went up (#237)', () => {
    // Before the first byte (the plan, the marker, Drive's checks, the upload's session): the
    // files being got ready, never «0 byte di 19 MB» standing still.
    expect(pushAmount(null)).toBeNull()
    expect(pushAmount(p(0, 0))).toBeNull()
    expect(pushAmount(p(0, 19_000_000))).toBeNull()
    expect(pushAmount(p(1_048_576, 19_000_000))).toEqual(p(1_048_576, 19_000_000))
  })
})

describe('failReasonKey', () => {
  it('words the usual causes itself, the rest through the error’s own text', () => {
    expect(failReasonKey(offline)).toBe('cloud.pushBar.reason.offline')
    expect(failReasonKey({ code: 'cloudTimedOut' })).toBe('cloud.pushBar.reason.timedOut')
    expect(failReasonKey({ code: 'cloudQuotaFull', params: { needed: 2, available: 1 } })).toBe(
      'cloud.pushBar.reason.quotaFull',
    )
    expect(failReasonKey({ code: 'cloudAccessExpired' })).toBe('cloud.pushBar.reason.signedOut')
    expect(failReasonKey({ code: 'cloudRequestFailed' })).toBeNull()
    expect(failReasonKey(null)).toBeNull()
  })
})
