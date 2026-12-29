// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { screenPicks } from '@/components/quick-menu/screenPicks'
import { screensPreview, type PreviewInput } from './previewModel'

function input(values: Record<string, string>, over: Partial<PreviewInput> = {}): PreviewInput {
  const value = (k: string) => values[k] ?? null
  return {
    value,
    picks: screenPicks({ value, locked: () => null }),
    compat: false,
    level: 'global',
    console: null,
    game: null,
    ...over,
  }
}
const LCD = { 'fx.fxpick': 'lcd', 'video.filter': 'none', 'video.scale': 'integer' }

describe('screensPreview', () => {
  it('draws nothing until the three values are read', () => {
    expect(screensPreview(input({}))).toBeNull()
    expect(screensPreview(input({ 'fx.fxpick': 'lcd', 'video.filter': 'none' }))).toBeNull()
  })

  it('names the preset the values are, on a GBA example', () => {
    expect(screensPreview(input(LCD))).toMatchObject({
      effect: 'lcd',
      pick: 'lcd',
      integer: true,
      example: 'gba',
      twoScreens: false,
      game: null,
    })
  })

  it('has a picture per effect, the plain one for the user’s own file', () => {
    const of = (fx: string) => screensPreview(input({ ...LCD, 'fx.fxpick': fx }))!.picture
    const drawn = ['none', 'lcd', 'lcd_grid', 'crt', 'crt_curved', 'soft_pixels'].map(of)
    expect(new Set(drawn).size).toBe(6)
    expect(of('file')).toBe(of('none'))
  })

  it('shows no effect on «Compatibile», naming the plain preset by the smoothing', () => {
    const plain = screensPreview(input({ ...LCD, 'fx.fxpick': 'none' }))!.picture
    const p = screensPreview(input({ ...LCD, 'video.filter': 'soft' }, { compat: true }))
    expect(p).toMatchObject({ compat: true, pick: 'soft', picture: plain })
    // With no effect chosen the method changes nothing.
    const off = screensPreview(input({ ...LCD, 'fx.fxpick': 'none' }, { compat: true }))
    expect(off!.compat).toBe(false)
  })

  it('takes the console’s example and the game’s name at their levels', () => {
    const ds = screensPreview(input(LCD, { level: 'console', console: 'nds', game: 'X' }))
    expect(ds).toMatchObject({ example: 'nds', twoScreens: true, game: null })
    const game = screensPreview(input(LCD, { level: 'game', game: 'Pocket Quest' }))
    expect(game).toMatchObject({ game: 'Pocket Quest' })
  })
})
