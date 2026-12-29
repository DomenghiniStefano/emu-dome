// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { KeyAction } from '@/lib/keyboard'
import { actionReason } from './searchContext'

describe('actionReason', () => {
  it('lets only fullscreen run, the others needing a game', () => {
    expect(actionReason('fullscreen')).toBeNull()
    const others: KeyAction[] = ['menu', 'save', 'load', 'pause', 'screenshot', 'swap', 'lid']
    for (const id of others) expect(actionReason(id)).toEqual({ key: 'search.needsGame' })
  })
})
