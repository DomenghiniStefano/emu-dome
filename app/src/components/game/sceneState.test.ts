import { describe, expect, it } from 'vitest'
import { OpenState } from '@/design-system/components/game-open'
import { openStateOf } from './sceneState'

describe('openStateOf', () => {
  it('draws the quarters downloaded, rounded down', () => {
    expect(openStateOf(0)).toBe(OpenState.P0)
    expect(openStateOf(24.9)).toBe(OpenState.P0)
    expect(openStateOf(30)).toBe(OpenState.P25)
    expect(openStateOf(50)).toBe(OpenState.P50)
    expect(openStateOf(99.9)).toBe(OpenState.P75)
    expect(openStateOf(100)).toBe(OpenState.P100)
  })

  it('nothing known yet (the pull checking Drive) is the empty slot', () => {
    expect(openStateOf(null)).toBe(OpenState.P0)
  })
})
