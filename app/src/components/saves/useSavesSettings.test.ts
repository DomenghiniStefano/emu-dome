import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameId, LibraryGame } from '@/emu'
import { library } from '@/lib/library'
import { useSavesSettings } from './useSavesSettings'

const mocks = vi.hoisted(() => ({ readSetting: vi.fn() }))
vi.mock('@/emu', () => ({ emu: {} }))
vi.mock('@/lib/settingsModel', () => ({
  GLOBAL: { level: 'global' },
  readSetting: mocks.readSetting,
}))
vi.mock('@/components/details/gameSaves', () => ({
  DEFAULT_SLOT_COUNT: 4,
  loadSlotCount: () => Promise.resolve(4),
}))

const kirby = { id: 'gba:01' as GameId, console: 'gba', title: 'Kirby' } as LibraryGame

beforeEach(() => {
  mocks.readSetting.mockReset()
  library.games = [kirby]
})

describe('useSavesSettings (#474)', () => {
  it("reads the auto save of the game the section is opened for, E03's sentence", async () => {
    mocks.readSetting.mockResolvedValue({ value: 'never' })
    const s = useSavesSettings(vi.fn(), kirby.id)
    await s.load()
    expect(mocks.readSetting).toHaveBeenCalledWith('saves.autoq', {
      level: 'game',
      console: 'gba',
      game: 'gba:01',
    })
    expect(s.autoq.value).toBe('never')
  })

  it('drops the answer of a load a newer one overtook', async () => {
    let answerOld!: (v: { value: string }) => void
    mocks.readSetting
      .mockReturnValueOnce(new Promise(r => (answerOld = r)))
      .mockResolvedValueOnce({ value: '1min' })
    const s = useSavesSettings(vi.fn(), kirby.id)
    const old = s.load()
    await s.load()
    answerOld({ value: 'never' })
    await old
    expect(s.autoq.value).toBe('1min')
  })

  it('reads «Tutti i giochi» without a game, or for a game not in the library', async () => {
    mocks.readSetting.mockResolvedValue({ value: '1min' })
    await useSavesSettings(vi.fn()).load()
    await useSavesSettings(vi.fn(), 'gba:ff' as GameId).load()
    expect(mocks.readSetting.mock.calls).toEqual([
      ['saves.autoq', { level: 'global' }],
      ['saves.autoq', { level: 'global' }],
    ])
  })
})
