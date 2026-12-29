// @vitest-environment node
// Tailwind reads `_` inside a class's brackets as a space, so a slot name with `__` written there
// (`has-[[data-slot=ed-x__y]]:…`) matches nothing, silently: it takes a `@custom-variant`
// (index.css). Blind spot: a class built at run time.
import { describe, expect, it } from 'vitest'

const sources = import.meta.glob<string>(['../**/*.{ts,vue}', '!../**/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

describe('slot variants', () => {
  it('write no slot name with __ inside a class’s brackets', () => {
    const broken = Object.entries(sources).flatMap(([file, text]) =>
      (text.match(/[^\s'"`]*\[[^\s'"`]*__[^\s'"`]*\]:(?!nth-)[a-z!-][^\s'"`]*/g) ?? []).map(
        c => `${file}: ${c}`,
      ),
    )
    expect(Object.keys(sources).length).toBeGreaterThan(100)
    expect(broken).toEqual([])
  })
})
