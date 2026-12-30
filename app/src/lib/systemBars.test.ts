// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { lightBars } from './systemBars'

describe('lightBars', () => {
  it('keeps light icons over the splash in every theme', () => {
    expect(lightBars('light', true)).toBe(false)
    expect(lightBars('dark', true)).toBe(false)
    expect(lightBars(undefined, true)).toBe(false)
  })

  it('follows the theme once the splash is gone', () => {
    expect(lightBars('light', false)).toBe(true)
    expect(lightBars('dark', false)).toBe(false)
    expect(lightBars('black', false)).toBe(false)
  })

  it('keeps the dark ground while the theme is not known', () => {
    expect(lightBars(undefined, false)).toBe(false)
  })
})
