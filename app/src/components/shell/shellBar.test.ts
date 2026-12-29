// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { barParts } from './shellBar'

describe('barParts', () => {
  it('the phone’s inner Saves page keeps its import, with no lens', () => {
    const p = barParts({
      touch: true,
      details: false,
      inner: true,
      library: false,
      action: 'button',
    })
    expect(p.action).toBe(true)
    expect(p.lens).toBe(false)
  })

  it('the phone’s Library root: its action then the lens', () => {
    const p = barParts({ touch: true, details: false, inner: false, library: true, action: 'menu' })
    expect(p).toMatchObject({ menu: true, action: false, lens: true, field: false })
  })

  it('the phone’s other roots have no lens (frames a11-000, a13-006)', () => {
    const o = { touch: true, details: false, inner: false, library: false, action: null }
    expect(barParts(o).lens).toBe(false)
  })

  it('a game’s details: the pill alone, no search on any form', () => {
    for (const touch of [true, false]) {
      const p = barParts({ touch, details: true, inner: false, library: true, action: 'button' })
      expect(p).toEqual({ pill: true, menu: false, action: false, lens: false, field: false })
    }
  })

  it('the desktop: the search field', () => {
    const o = { touch: false, details: false, inner: false, library: false, action: null }
    expect(barParts(o).field).toBe(true)
  })
})
