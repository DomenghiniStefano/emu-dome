import { describe, expect, it, vi } from 'vitest'
import { choiceNext, coverChoices, shotChoice } from './coverChoice'
import { screenshotName } from './useCoverRequest'

// libraryView reads the automatic slots from the bridge, which needs Tauri.
vi.mock('@/emu', () => ({
  AUTO_SLOT: 0,
  isAutoSlot: (s: number) => [0, 102, 103, 104, 105].includes(s),
}))

describe('coverChoice', () => {
  const shots = [{ name: 'b.png' }, { name: 'a.png' }]

  it('offers the icon only when the ROM has one, the image shown now, then each screenshot', () => {
    expect(coverChoices({ hasIcon: true, cover: 'generated' }, shots)).toEqual([
      'generated',
      'icon',
      'shot:b.png',
      'shot:a.png',
    ])
    expect(coverChoices({ hasIcon: false, cover: 'user' }, [])).toEqual(['generated', 'user'])
  })

  it('applies generated and icon at once, keeps the image shown, frames a screenshot', () => {
    expect(choiceNext('generated')).toEqual({ kind: 'apply', cover: 'generated' })
    expect(choiceNext('icon')).toEqual({ kind: 'apply', cover: 'icon' })
    expect(choiceNext('user')).toEqual({ kind: 'keep' })
    // A name holding the prefix's colon comes back whole.
    expect(choiceNext(shotChoice('shot:2026.png'))).toEqual({ kind: 'crop', shot: 'shot:2026.png' })
  })

  it('reads the screenshot name from the saved path on every platform', () => {
    expect(screenshotName('C:\\data\\saves\\screenshots\\gba\\1a\\2026-11-22_10-11-12.png')).toBe(
      '2026-11-22_10-11-12.png',
    )
    expect(screenshotName('/data/saves/screenshots/nds/2b/2026-11-22_10-11-12-2.png')).toBe(
      '2026-11-22_10-11-12-2.png',
    )
  })
})
