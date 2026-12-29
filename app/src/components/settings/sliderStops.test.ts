// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { nearestStop } from './sliderStops'

describe('nearestStop', () => {
  const values = [-30, -14, 0, 14, 30, 60]

  it('finds an offered value', () => {
    expect(nearestStop(values, 14)).toBe(3)
  })

  it('takes the nearest, a tie towards zero', () => {
    expect(nearestStop(values, 50)).toBe(5)
    expect(nearestStop(values, 45)).toBe(4)
    expect(nearestStop(values, -22)).toBe(1)
  })
})
