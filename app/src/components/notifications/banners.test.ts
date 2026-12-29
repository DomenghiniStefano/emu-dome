// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { Notification } from '@/emu'
import { BANNER_MS, BANNERS_SHOWN, arrive, bannerMs, dismiss, shownBanners } from './banners'

const n = (id: number, read = false): Notification => ({
  id,
  at: id,
  read,
  notice: { kind: 'gamesFound', count: 1 },
})

describe('banners', () => {
  it('the list read at start raises none', () => {
    const s = arrive(null, [n(3), n(2), n(1)], 10)
    expect(s.queue).toEqual([])
    expect(s.known).toEqual(new Set([1, 2, 3]))
  })

  it('one that came after the banners were mounted, before the first list, still shows', () => {
    // The shell mounts again as a game closes; a push failing at once is recorded meanwhile.
    const s = arrive(null, [n(12), n(3)], 10)
    expect(s.queue).toEqual([12])
  })

  it('a new unread one arrives as a banner; a read or known one does not', () => {
    let s = arrive(null, [n(1)], 10)
    s = arrive(s, [n(3, true), n(2), n(1)])
    expect(s.queue).toEqual([2])
    expect(s.known.has(3)).toBe(true)
  })

  it('several at once queue oldest first; two show, the rest is «+N»', () => {
    let s = arrive(null, [], 10)
    s = arrive(s, [n(4), n(3), n(2), n(1)])
    expect(s.queue).toEqual([1, 2, 3, 4])
    expect(shownBanners(s)).toEqual({ ids: [1, 2], more: 2 })
    expect(BANNERS_SHOWN).toBe(2)
  })

  it('one removed or settled meanwhile leaves; a dismissed one leaves the queue only', () => {
    let s = arrive(null, [], 10)
    s = arrive(s, [n(2), n(1)])
    s = arrive(s, [n(2)])
    expect(s.queue).toEqual([2])
    s = dismiss(s, 2)
    expect(s.queue).toEqual([])
    // Still known: the same list again raises nothing.
    expect(arrive(s, [n(2)]).queue).toEqual([])
  })

  it('six seconds in the shell, three in game', () => {
    expect(bannerMs(false)).toBe(BANNER_MS)
    expect(BANNER_MS).toBe(6000)
    expect(bannerMs(true)).toBe(3000)
  })
})
