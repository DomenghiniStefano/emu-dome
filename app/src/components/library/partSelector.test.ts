import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { scope, useNavHarness } from '@/design-system/components/navHarness'
import { CoverTile } from '@/design-system/components/cover-tile'
import { GameRow } from '@/design-system/components/game-row'
import { PART_SELECTOR } from './useCoverWindow'

useNavHarness()

const game = { title: 'Pocket Quest', color: '#3d4a6d', console: 'GBA', meta: '14 h · today' }
const one = (root: HTMLElement, selector: string) => {
  const found = [...root.querySelectorAll<HTMLElement>(selector)]
  expect(found).toHaveLength(1)
  return found[0]!
}

// The windowed grid finds a tile's parts by the design system's slots (focus return, parking): a
// renamed slot must fail here, not silently in the Library.
describe('PART_SELECTOR', () => {
  it('finds a CoverTile’s link, «Play» and «…», each once', async () => {
    const root = await scope(() => [h(CoverTile, game, { menu: () => [] })])
    expect(one(root, PART_SELECTOR.cover).tagName).toBe('BUTTON')
    expect(one(root, PART_SELECTOR.play).getAttribute('aria-label')).toBe('Play: Pocket Quest')
    expect(one(root, PART_SELECTOR.more).getAttribute('aria-haspopup')).toBe('menu')
  })

  it('finds a GameRow’s link and «Play», each once; a row has no «…»', async () => {
    const root = await scope(() => [h(GameRow, game)])
    expect(one(root, PART_SELECTOR.cover).tagName).toBe('BUTTON')
    expect(one(root, PART_SELECTOR.play).getAttribute('aria-label')).toBe('Play: Pocket Quest')
    expect(root.querySelector(PART_SELECTOR.more)).toBeNull()
  })
})
