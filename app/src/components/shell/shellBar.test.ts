import { describe, expect, it } from 'vitest'
import { barParts } from './shellBar'

describe('barParts', () => {
  it('the phone’s inner Saves page keeps its import, with no lens', () => {
    const p = barParts({ touch: true, details: false, inner: true, action: 'button' })
    expect(p.action).toBe(true)
    expect(p.lens).toBe(false)
  })

  it('a phone root: its action then the lens', () => {
    const p = barParts({ touch: true, details: false, inner: false, action: 'menu' })
    expect(p).toMatchObject({ menu: true, action: false, lens: true, field: false })
  })

  it('the phone’s Notifiche root: its head’s actions, no lens (a13-006)', () => {
    const p = barParts({ touch: true, details: false, inner: false, action: 'menu', notices: true })
    expect(p).toMatchObject({ menu: true, lens: false, field: false })
  })

  it('a game’s details: the pill alone, no search on any form', () => {
    for (const touch of [true, false]) {
      const p = barParts({ touch, details: true, inner: false, action: 'button' })
      expect(p).toEqual({ pill: true, menu: false, action: false, lens: false, field: false })
    }
  })

  it('the desktop: the search field', () => {
    expect(barParts({ touch: false, details: false, inner: false, action: null }).field).toBe(true)
  })
})
