// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ClosingProgress } from '@/emu'
import { closingView } from './closing'

const progress = (
  phase: ClosingProgress['phase'],
  purpose: ClosingProgress['purpose'] = 'quit',
  error: ClosingProgress['error'] = null,
): ClosingProgress => ({ phase, purpose, error })

const diskFull = { code: 'saveFileFailed', params: { cause: 'other' } } as const

describe('closingView', () => {
  it('shows nothing before a close', () => {
    expect(closingView(null)).toEqual({ quitting: false, ask: null })
  })

  it('shields the app while it quits, saving then saved', () => {
    expect(closingView(progress('saving'))).toEqual({ quitting: true, ask: null })
    expect(closingView(progress('saved'))).toEqual({ quitting: true, ask: null })
  })

  it('keeps the shield behind the question when the app closes', () => {
    expect(closingView(progress('timeout'))).toEqual({
      quitting: true,
      ask: { kind: 'timeout' },
    })
    expect(closingView(progress('failed', 'quit', diskFull))).toEqual({
      quitting: true,
      ask: { kind: 'failed', error: diskFull },
    })
  })

  it('leaves a game closing to the library to G14, but still asks', () => {
    expect(closingView(progress('saving', 'game'))).toEqual({ quitting: false, ask: null })
    expect(closingView(progress('saved', 'game'))).toEqual({ quitting: false, ask: null })
    expect(closingView(progress('timeout', 'game'))).toEqual({
      quitting: false,
      ask: { kind: 'timeout' },
    })
    expect(closingView(progress('failed', 'game', diskFull))).toEqual({
      quitting: false,
      ask: { kind: 'failed', error: diskFull },
    })
  })

  it('clears once the close is over', () => {
    expect(closingView(progress('closed'))).toEqual({ quitting: false, ask: null })
    expect(closingView(progress('closed', 'game'))).toEqual({ quitting: false, ask: null })
  })
})
