// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { asksResume, type StartedBy } from './resume'

const auto = { resumable: true, newestSave: 103 }
const slot = { resumable: true, newestSave: 2 }

describe('asksResume', () => {
  it('asks when the game starts without a choice and its newest save is an automatic one', () => {
    expect(asksResume(auto, 'none')).toBe(true)
  })

  it('asks too when the newest save is one of the user’s slots («Riprendi» loads that slot)', () => {
    expect(asksResume(slot, 'none')).toBe(true)
  })

  it('never after «Riprendi», «Gioca da qui» of a slot or «Gioca»', () => {
    for (const by of ['newest', 3, 0, 'play'] satisfies StartedBy[]) {
      expect(asksResume(auto, by)).toBe(false)
      expect(asksResume(slot, by)).toBe(false)
    }
  })

  it('never without «Chiedi» or a save (Rust answers resumable false)', () => {
    for (const by of ['none', 'newest', 3, 'play'] satisfies StartedBy[])
      expect(asksResume({ resumable: false, newestSave: null }, by)).toBe(false)
  })
})
