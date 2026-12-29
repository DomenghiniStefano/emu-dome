// @vitest-environment node
import { describe, expect, it } from 'vitest'
import catalog from '@/generated/settings-catalog.json'
import { ACCENT_IDS, accentId } from './accent'

describe('accentId', () => {
  const entry = catalog.colours['general.accent']

  it('names one accent per swatch of the catalogue', () => {
    expect(entry.swatches).toHaveLength(ACCENT_IDS.length)
  })

  it('maps each of the Kit’s accents to its swatch, in order', () => {
    expect(entry.swatches.map(accentId)).toEqual(['dome', 'iris', 'cobalt', 'lagoon', 'berry'])
    expect(entry.swatches).toEqual(['#faa40f', '#705de3', '#2470d9', '#007f89', '#bf4387'])
  })

  it('gives amber for the default and for anything that is not a swatch', () => {
    expect(accentId(entry.default)).toBe('dome')
    expect(accentId(' #705DE3 ')).toBe('iris')
    expect(accentId('#123456')).toBe('dome')
    expect(accentId(null)).toBe('dome')
  })
})
