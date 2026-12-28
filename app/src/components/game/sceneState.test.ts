import { describe, expect, it } from 'vitest'
import { CloseState, OpenState } from '@/design-system/components/game-open'
import { closeStateOf, openStateOf } from './sceneState'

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

describe('closeStateOf', () => {
  it('saving: the slot step when the close writes one, else the game save step', () => {
    expect(closeStateOf('saving', true)).toBe(CloseState.Step1)
    expect(closeStateOf('saving', false)).toBe(CloseState.Step2)
    expect(closeStateOf(null, true)).toBe(CloseState.Step1)
    expect(closeStateOf(null, false)).toBe(CloseState.Step2)
  })

  it('slow, failed and saved are their own states, whatever is written', () => {
    expect(closeStateOf('timeout', true)).toBe(CloseState.Slow)
    expect(closeStateOf('failed', false)).toBe(CloseState.Error)
    expect(closeStateOf('saved', true)).toBe(CloseState.Done)
  })
})
