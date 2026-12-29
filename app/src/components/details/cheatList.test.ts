// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  added,
  cheatTitle,
  codeLines,
  edited,
  hasCode,
  namedFormat,
  normalizedCode,
  removed,
  switched,
} from './cheatList'

const a = { name: 'Soldi', code: '02000000 00000063', enabled: false, format: 'auto' as const }
const b = { name: '', code: '82005274\n1F00FFFF', enabled: true, format: 'auto' as const }

describe('cheat list', () => {
  it('switches, removes and adds one cheat and leaves the others as they are', () => {
    expect(switched([a, b], 0, true)).toEqual([{ ...a, enabled: true }, b])
    expect(removed([a, b], 0)).toEqual([b])
    expect(added([a], '  Caramelle ', ' 1234 ', 'gameShark')).toEqual([
      a,
      { name: 'Caramelle', code: '1234', enabled: true, format: 'gameShark' },
    ])
  })

  it('names a cheat by its name, else by its code on one line', () => {
    expect(cheatTitle(a)).toBe('Soldi')
    expect(cheatTitle(b)).toBe('82005274 1F00FFFF')
  })

  it('keeps a code of several lines as one cheat, a line per row, trimmed and without blanks', () => {
    expect(normalizedCode(' 82000130 0000 \r\n\n 82000132 0001\n')).toBe(
      '82000130 0000\n82000132 0001',
    )
    expect(added([], '', '1234\n5678', 'auto')).toEqual([
      { name: '', code: '1234\n5678', enabled: true, format: 'auto' },
    ])
  })

  it('edits one cheat’s name and code, its switch and the others kept', () => {
    expect(edited([a, b], 1, ' Vite ', ' 1111 \n\n 2222 ', 'codeBreaker')).toEqual([
      a,
      { name: 'Vite', code: '1111\n2222', enabled: true, format: 'codeBreaker' },
    ])
  })

  it('counts a code’s lines, blank ones left out', () => {
    expect(codeLines(b.code)).toBe(2)
    expect(codeLines('1234\n\n')).toBe(1)
  })

  it('names the format in the list, but «Automatico» only where the console has one', () => {
    expect(namedFormat(a, ['auto', 'gameShark'])).toBeUndefined()
    expect(namedFormat({ ...a, format: 'gameShark' }, ['auto', 'gameShark'])).toBe('gameShark')
    expect(namedFormat(a, ['actionReplay'])).toBe('actionReplay')
  })

  it('a code of blanks is no code', () => {
    expect(hasCode(' \n ')).toBe(false)
    expect(hasCode('01FF39D3')).toBe(true)
  })
})
