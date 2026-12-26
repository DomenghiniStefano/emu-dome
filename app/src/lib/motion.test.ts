import { describe, expect, it } from 'vitest'
import { travel, travelStyle } from './motion'

describe('travel', () => {
  const order = ['library', 'saves', 'cloud', 'settings'] as const

  it('goes forward to a later place and back to an earlier one', () => {
    expect(travel(order, 'library', 'cloud')).toBe(1)
    expect(travel(order, 'settings', 'saves')).toBe(-1)
  })

  it('stays in place on the same place or one not in the order', () => {
    expect(travel(order, 'saves', 'saves')).toBe(0)
    expect(travel<string>(order, 'saves', 'elsewhere')).toBe(0)
  })

  it('hands the direction to the pages as a variable', () => {
    expect(travelStyle(-1)).toEqual({ '--page-dir': '-1' })
  })
})
