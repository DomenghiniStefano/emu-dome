// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { travelStyle } from './motion'

describe('travelStyle', () => {
  it('hands the direction to the pages as a variable', () => {
    expect(travelStyle(-1)).toEqual({ '--page-dir': '-1' })
  })
})
