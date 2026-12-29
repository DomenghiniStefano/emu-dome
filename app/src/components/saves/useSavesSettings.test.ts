// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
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

beforeEach(() => mocks.readSetting.mockReset())

describe('useSavesSettings (#474)', () => {
  it("reads the auto save of «Tutti i giochi», E03's sentence", async () => {
    mocks.readSetting.mockResolvedValue({ value: 'never' })
    const s = useSavesSettings(vi.fn())
    await s.load()
    expect(mocks.readSetting).toHaveBeenCalledWith('saves.autoq', { level: 'global' })
    expect(s.autoq.value).toBe('never')
  })

  it('drops the answer of a load a newer one overtook', async () => {
    let answerOld!: (v: { value: string }) => void
    mocks.readSetting
      .mockReturnValueOnce(new Promise(r => (answerOld = r)))
      .mockResolvedValueOnce({ value: '1min' })
    const s = useSavesSettings(vi.fn())
    const old = s.load()
    await s.load()
    answerOld({ value: 'never' })
    await old
    expect(s.autoq.value).toBe('1min')
  })
})
