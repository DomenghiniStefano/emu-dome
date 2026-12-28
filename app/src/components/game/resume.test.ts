import { describe, expect, it } from 'vitest'
import { asksResume, type StartedBy } from './resume'

describe('asksResume', () => {
  it('asks only when the game starts without a choice and Rust says it is resumable', () => {
    expect(asksResume(true, 'none')).toBe(true)
  })

  it('never after «Riprendi», «Gioca da qui» of a slot or «Gioca»', () => {
    for (const by of ['newest', 3, 0, 'play'] satisfies StartedBy[])
      expect(asksResume(true, by)).toBe(false)
  })

  it('never without «Chiedi» or a save (Rust answers resumable false)', () => {
    for (const by of ['none', 'newest', 3, 'play'] satisfies StartedBy[])
      expect(asksResume(false, by)).toBe(false)
  })
})
