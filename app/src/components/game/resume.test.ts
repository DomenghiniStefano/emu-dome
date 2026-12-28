import { describe, expect, it, vi } from 'vitest'
import { asksResume, type StartedBy } from './resume'

vi.mock('@/emu', () => ({
  isAutoSlot: (s: number) => [0, 102, 103, 104, 105].includes(s),
}))

const auto = { resumable: true, newestSave: 103 }

describe('asksResume', () => {
  it('asks only when the game starts without a choice and its newest save is automatic', () => {
    expect(asksResume(auto, 'none')).toBe(true)
  })

  it('never after «Riprendi», «Gioca da qui» of a slot or «Gioca»', () => {
    for (const by of ['newest', 3, 0, 'play'] satisfies StartedBy[])
      expect(asksResume(auto, by)).toBe(false)
  })

  it('never without «Chiedi» or a save (Rust answers resumable false)', () => {
    for (const by of ['none', 'newest', 3, 'play'] satisfies StartedBy[])
      expect(asksResume({ resumable: false, newestSave: null }, by)).toBe(false)
  })

  it('not when the newest save is one of the user’s own slots', () => {
    expect(asksResume({ resumable: true, newestSave: 2 }, 'none')).toBe(false)
  })
})
