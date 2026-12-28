import { describe, expect, it, vi } from 'vitest'
import { AUTO_SLOT, type SlotInfo } from '@/emu'
import { freeSlot, slotsByNewest, stripSlots } from './slots'

vi.mock('@/emu', () => ({ AUTO_SLOT: 0, isAutoSlot: (slot: number) => slot === 0 }))

const at = (slot: number, savedAt: number | null): SlotInfo => ({ slot, savedAt, thumbUrl: null })

describe('the slots from the newest (Ridisegno 2 · 10)', () => {
  const slots = [at(AUTO_SLOT, 50), at(1, 30), at(2, null), at(3, 90), at(4, null)]

  it('lists the full ones newest first, then one free slot', () => {
    expect(slotsByNewest(slots, 2).map(s => s.slot)).toEqual([3, AUTO_SLOT, 1, 2])
  })

  it('a slot just saved climbs to the top', () => {
    const saved = slots.map(s => (s.slot === 1 ? at(1, 100) : s))
    expect(slotsByNewest(saved, 2)[0]?.slot).toBe(1)
  })

  it('no free slot when every slot is full', () => {
    expect(slotsByNewest([at(1, 1), at(2, 2)], null).map(s => s.slot)).toEqual([2, 1])
  })

  it('the free slot is the chosen one when it is empty, so it is always in sight', () => {
    expect(freeSlot(slots, 4)).toBe(4)
    expect(freeSlot(slots, 3)).toBe(2)
    expect(freeSlot(slots, AUTO_SLOT)).toBe(2)
  })

  it('a free slot just saved into is not replaced until the menu opens again', () => {
    const saved = slots.map(s => (s.slot === 2 ? at(2, 100) : s))
    expect(freeSlot(saved, 2, 2)).toBeNull()
    expect(freeSlot(saved, 2)).toBe(4)
    expect(freeSlot(slots, 3, 2)).toBe(2)
  })
})

describe('the strip on the computer and in TV (DS.md «QuickMenu», a06-007)', () => {
  // Three full numbered slots: the quick one is the oldest, slot 2 is empty.
  const slots = [at(AUTO_SLOT, 50), at(1, 30), at(2, null), at(3, 90), at(4, 70)]

  it('shows Automatico and the quick slot by date, then the free slot', () => {
    expect(stripSlots(slots, 1, 1, 2).map(s => s.slot)).toEqual([AUTO_SLOT, 1, 2])
  })

  it('a full chosen slot that is not the quick one takes the quick slot’s cell', () => {
    expect(stripSlots(slots, 3, 1, 2).map(s => s.slot)).toEqual([3, AUTO_SLOT, 2])
  })

  it('an empty chosen slot is the free cell', () => {
    const more = [...slots, at(5, null)]
    expect(stripSlots(more, 5, 1, freeSlot(more, 5)).map(s => s.slot)).toEqual([AUTO_SLOT, 1, 5])
  })

  it('leaves out what is empty: no automatic save yet, an empty quick slot', () => {
    const fresh = [at(AUTO_SLOT, null), at(1, null), at(2, 10)]
    expect(stripSlots(fresh, 1, 1, freeSlot(fresh, 1)).map(s => s.slot)).toEqual([1])
  })
})

describe('«Schermi e immagine» in game: «Annulla» puts back what a change replaced', () => {
  it('writes the game’s own value back, or removes the one the change added', async () => {
    const { undoSteps } = await import('./screensGame')
    const before = {
      'video.scale': { key: 'video.scale', value: 'fit', source: 'game', changed: true },
      'video.filter': { key: 'video.filter', value: 'none', source: 'global', changed: false },
    } as const
    expect(undoSteps(before, ['video.scale', 'video.filter', 'fx.fxpick'])).toEqual([
      { key: 'video.scale', value: 'fit' },
      { key: 'video.filter', value: null },
      { key: 'fx.fxpick', value: null },
    ])
  })
})

describe('«Schermi e immagine» in game: the level a reset goes back to', () => {
  it("names the weaker level, never «Questo gioco» for every game's value", async () => {
    const { levelWords } = await import('./screensGame')
    expect(levelWords('global', 'gba')).toEqual({ key: 'settingsUi.scope.global' })
    expect(levelWords('console', 'gba')).toEqual({
      key: 'settingsUi.scope.console',
      console: 'gba',
    })
    expect(levelWords('game', 'gba')).toEqual({ key: 'qm.thisGame' })
  })
})

describe('«Schermi e immagine» in game: one «Annulla» for the changes while its Snackbar shows', () => {
  it("keeps each setting's first value and the first layout, so a slider's steps undo together", async () => {
    const { addToBatch, undoSteps } = await import('./screensGame')
    const row = (value: string, source: 'game' | 'global') =>
      ({ key: 'video.filter', value, source, changed: source === 'game' }) as never
    const first = addToBatch(null, { 'video.filter': row('sharp', 'global') }, ['video.filter'])
    const second = addToBatch(first, { 'video.filter': row('soft', 'game') }, ['video.filter'])
    const third = addToBatch(second, { 'fx.fxint': row('40', 'game') }, ['fx.fxint'], 'side')
    const fourth = addToBatch(third, {}, [], 'big_small')
    expect(fourth.keys).toEqual(['video.filter', 'fx.fxint'])
    expect(fourth.layout).toBe('side')
    expect(undoSteps(fourth.before, fourth.keys)).toEqual([
      { key: 'video.filter', value: null },
      { key: 'fx.fxint', value: '40' },
    ])
  })
})

describe('the speed’s eight stops', () => {
  it('a speed sits on its stop, else the nearest one; a stop gives its speed', async () => {
    const { speedStop, stopSpeed } = await import('./speedStops')
    expect(speedStop({ kind: 'factor', value: 0.5 })).toBe('0.5')
    expect(speedStop({ kind: 'factor', value: 1.4 })).toBe('1')
    expect(speedStop({ kind: 'factor', value: 8 })).toBe('4')
    expect(speedStop({ kind: 'max' })).toBe('max')
    expect(stopSpeed('3')).toEqual({ kind: 'factor', value: 3 })
    expect(stopSpeed('max')).toEqual({ kind: 'max' })
  })
})
