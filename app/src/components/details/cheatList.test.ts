import { describe, expect, it } from 'vitest'
import { added, cheatTitle, hasCode, removed, switched } from './cheatList'

const a = { name: 'Soldi', code: '02000000 00000063', enabled: false }
const b = { name: '', code: '82005274\n1F00FFFF', enabled: true }

describe('cheat list', () => {
  it('switches, removes and adds one cheat and leaves the others as they are', () => {
    expect(switched([a, b], 0, true)).toEqual([{ ...a, enabled: true }, b])
    expect(removed([a, b], 0)).toEqual([b])
    expect(added([a], '  Caramelle ', ' 1234 ')).toEqual([
      a,
      { name: 'Caramelle', code: '1234', enabled: true },
    ])
  })

  it('names a cheat by its name, else by its code on one line', () => {
    expect(cheatTitle(a)).toBe('Soldi')
    expect(cheatTitle(b)).toBe('82005274 1F00FFFF')
  })

  it('a code of blanks is no code', () => {
    expect(hasCode(' \n ')).toBe(false)
    expect(hasCode('01FF39D3')).toBe(true)
  })
})
