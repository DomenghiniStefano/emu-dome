// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { declared, toHex } from './swatch'

describe('declared', () => {
  it('lists the variables declared with a prefix, not the ones only read', () => {
    const css =
      ':root {\n  --size-control: 32px;\n  --size-icon: 20px;\n  --x: var(--size-other);\n  --size-control: 1px;\n}'
    expect(declared(css, 'size')).toEqual(['size-control', 'size-icon'])
  })
})

describe('toHex', () => {
  it('writes an opaque colour as #rrggbb', () => {
    expect(toHex('rgb(15, 13, 11)')).toBe('#0f0d0b')
  })

  it('keeps the alpha of a translucent one', () => {
    expect(toHex('rgba(238, 238, 238, 0.1)')).toBe('#eeeeee1a')
  })

  it('leaves a colour it cannot read as it is', () => {
    expect(toHex('color(srgb 1 0 0)')).toBe('color(srgb 1 0 0)')
  })
})
