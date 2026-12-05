import { describe, expect, it } from 'vitest'
import type { LibraryGame } from '@/emu'
import { previewGames, previewStatus } from './cloudPreview'

const game = (id: string, lastPlayed: number | null, hidden = false): LibraryGame =>
  ({
    id,
    console: 'gba',
    title: `T ${id}`,
    size: 10,
    addedAt: 1,
    lastPlayed,
    hidden,
  }) as unknown as LibraryGame

const name = (c: string) => `name ${c}`

describe('previewGames', () => {
  it('takes the user games, last played first, hidden ones left out', () => {
    const rows = previewGames(
      [game('a', 1), game('b', 5), game('h', 9, true), game('c', null)],
      3,
      name,
    )
    expect(rows.map(r => r.id)).toEqual(['b', 'a', 'c'])
  })

  it('fills with placeholders named for their console, never a made-up title', () => {
    const rows = previewGames([game('a', 1)], 3, name)
    expect(rows.map(r => r.title)).toEqual(['T a', 'name gba', 'name nds'])
    expect(rows[1]?.id).toBe('preview:0')
  })

  it('has every row on both sides', () => {
    for (const r of previewGames([], 2, name))
      expect([r.here, r.onDrive, r.state]).toEqual([true, true, 'both'])
  })
})

describe('previewStatus', () => {
  it('is safe: no account, no transfer, no error', () => {
    const s = previewStatus(10_000_000, 4)
    expect([s.syncing, s.error, s.account, s.conflicts, s.pending]).toEqual([
      false,
      null,
      null,
      [],
      [],
    ])
    expect(s.lastSync).toBeLessThan(10_000_000)
    expect(s.syncedGames).toBe(4)
  })
})
