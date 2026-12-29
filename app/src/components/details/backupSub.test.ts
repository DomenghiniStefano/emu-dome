// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { backupSub } from './backupSub'

const t = (key: string) => key
const slotName = (slot: number) => (slot === 0 || slot > 100 ? 'auto' : `slot ${slot}`)
const copy = { name: 'conflicts/1-a', at: 1, reason: 'conflict' as const, size: 1, device: null }

describe('backupSub', () => {
  it('says only why for the in-game save', () => {
    const b = { ...copy, inGame: true, slots: [], otherFiles: false }
    expect(backupSub(b, t, slotName)).toBe('saves.reason.conflict')
  })

  it('names the quick saves a conflict copy puts back', () => {
    const b = { ...copy, inGame: false, slots: [0, 1, 102], otherFiles: false }
    expect(backupSub(b, t, slotName)).toBe('saves.reason.conflict · auto, slot 1')
  })

  it('names everything a mixed copy puts back', () => {
    const b = { ...copy, inGame: true, slots: [2], otherFiles: true }
    expect(backupSub(b, t, slotName)).toBe(
      'saves.reason.conflict · saves.inGameCard, slot 2, saves.otherFiles',
    )
  })
})
