import { describe, expect, it, vi } from 'vitest'
import { AUTO_SLOT, type SlotInfo } from '@/emu'
import { slotsByNewest, stripSlots } from './slots'

vi.mock('@/emu', () => ({ AUTO_SLOT: 0, isAutoSlot: (slot: number) => slot === 0 }))

const at = (slot: number, savedAt: number | null): SlotInfo => ({ slot, savedAt, thumbUrl: null })

describe('the slots from the newest (Ridisegno 2 · 10)', () => {
  const slots = [at(AUTO_SLOT, 50), at(1, 30), at(2, null), at(3, 90), at(4, null)]

  it('lists the full ones newest first, then one free slot', () => {
    expect(slotsByNewest(slots).map(s => s.slot)).toEqual([3, AUTO_SLOT, 1, 2])
  })

  it('a slot just saved climbs to the top', () => {
    const saved = slots.map(s => (s.slot === 1 ? at(1, 100) : s))
    expect(slotsByNewest(saved)[0]?.slot).toBe(1)
  })

  it('no free slot when every slot is full', () => {
    expect(slotsByNewest([at(1, 1), at(2, 2)]).map(s => s.slot)).toEqual([2, 1])
  })

  it('the strip keeps the chosen slot, in its last cell when it is older', () => {
    const ordered = slotsByNewest(slots)
    expect(stripSlots(ordered, 3).map(s => s.slot)).toEqual([3, AUTO_SLOT, 1])
    expect(stripSlots(ordered, 2).map(s => s.slot)).toEqual([3, AUTO_SLOT, 2])
  })
})
