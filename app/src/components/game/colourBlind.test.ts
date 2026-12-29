// @vitest-environment node
import { describe, expect, it } from 'vitest'
import catalog from '@/generated/settings-catalog.json'
import matrices from '@/generated/colour-blind.json'
import { feColorMatrix, isColourBlindMode } from './colourBlind'

describe('the colour-blind filter on the webview', () => {
  const options = catalog.entries.find(e => e.key === 'a11y.cblind')?.options ?? []

  it('has a matrix for every option but «none»', () => {
    expect(options.filter(isColourBlindMode)).toEqual(options.filter(o => o !== 'none'))
    expect(Object.keys(matrices).sort()).toEqual(options.filter(o => o !== 'none').sort())
    expect(isColourBlindMode('none')).toBe(false)
    expect(isColourBlindMode('toString')).toBe(false)
    expect(isColourBlindMode(undefined)).toBe(false)
  })

  it('writes Rust’s matrix by rows, the colour’s alpha unchanged', () => {
    const values = feColorMatrix('deutan').split(' ').map(Number)
    expect(values).toHaveLength(20)
    matrices.deutan.forEach((row, i) => {
      expect(values.slice(i * 5, i * 5 + 5)).toEqual([...row, 0, 0])
    })
    expect(values.slice(15)).toEqual([0, 0, 0, 1, 0])
  })
})
