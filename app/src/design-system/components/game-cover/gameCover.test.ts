import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import GameCover from './GameCover.vue'
import {
  COVER_FIELD,
  COVER_MARK,
  GAME_CARD,
  GAME_WELL,
  fixedLight,
  gameColour,
  monogram,
  toOklch,
} from './gameCover'

// The expected values are the Kit's rule (FOUNDATIONS «Il colore del gioco», bundle.css R7 / R8:
// `oklch(from <c> L clamp(min, c · k, max) h)`) applied to published OKLCH values: CSS Color 4's
// sRGB primaries, red oklch(0.628 0.2577 29.23), lime oklch(0.8664 0.2948 142.5), blue
// oklch(0.452 0.3132 264.05); a grey has no chroma and no hue.
describe('the game colour at a fixed lightness', () => {
  it('reads a colour as OKLCH', () => {
    const red = toOklch('#ff0000')
    expect(red?.l).toBeCloseTo(0.628, 3)
    expect(red?.c).toBeCloseTo(0.2577, 3)
    expect(red?.h).toBeCloseTo(29.23, 1)
    expect(toOklch('#00f')?.h).toBeCloseTo(264.05, 1)
    expect(toOklch('not a colour')).toBeNull()
  })

  it('keeps the hue and clamps the chroma to the rule', () => {
    // A primary's chroma is above every maximum.
    expect(fixedLight('#ff0000', COVER_FIELD)).toBe('oklch(0.5 0.1 29.23)')
    expect(fixedLight('#ff0000', COVER_MARK)).toBe('oklch(0.74 0.12 29.23)')
    expect(fixedLight('#00ff00', GAME_CARD)).toBe('oklch(0.31 0.055 142.5)')
    expect(fixedLight('#0000ff', GAME_WELL)).toBe('oklch(0.22 0.03 264.05)')
    // A grey's chroma is under every minimum, its hue 0.
    expect(fixedLight('#808080', COVER_FIELD)).toBe('oklch(0.5 0.06 0)')
    expect(fixedLight('#808080', GAME_CARD)).toBe('oklch(0.31 0.03 0)')
    expect(fixedLight('teal', COVER_FIELD)).toBeUndefined()
  })

  it('falls back to the first cover colour when the colour is not one yet', () => {
    expect(gameColour('', COVER_FIELD)).toBe('var(--cover-1)')
    expect(gameColour('rgb(1 2 3)', GAME_CARD)).toBe('var(--cover-1)')
    expect(gameColour('#ff0000', COVER_FIELD)).toBe('oklch(0.5 0.1 29.23)')
    expect(gameColour('', COVER_MARK, 'var(--on-cover)')).toBe('var(--on-cover)')
  })
})

describe('GameCover', () => {
  it('writes the first letter', () => {
    expect(monogram('Pocket Quest Advance')).toBe('P')
    expect(monogram('-dual screen')).toBe('D')
    expect(monogram('')).toBe('')
  })

  it('draws the generated cover with its name and its console', () => {
    const w = mount(GameCover, {
      props: { title: 'Pocket Quest', color: '#ff0000', console: 'GBA' },
      slots: { badges: () => 'New' },
    })
    expect(w.find('[data-slot="ed-cover__title"]').text()).toBe('Pocket Quest')
    expect(w.find('[data-slot="ed-cover__mono"]').text()).toBe('P')
    expect(w.find('[data-slot="ed-cover__badges"]').text()).toBe('GBANew')
    expect(w.attributes('style')).toContain('--cover-field: oklch(0.5 0.1 29.23)')
    expect(w.attributes('aria-hidden')).toBe('true')
    w.unmount()
  })

  it("a ROM's icon or a picture carries no name and no console unless asked", () => {
    const w = mount(GameCover, {
      props: { title: 'Dual Screen Tales', color: '#5b3c6b', icon: 'icon.png', console: 'DS' },
      slots: { badges: () => 'New' },
    })
    expect(w.find('[data-slot="ed-cover__icon"]').attributes('src')).toBe('icon.png')
    expect(w.find('[data-slot="ed-cover__mono"]').exists()).toBe(false)
    expect(w.find('[data-slot="ed-cover__title"]').exists()).toBe(false)
    expect(w.find('[data-slot="ed-cover__badges"]').text()).toBe('New')
    w.unmount()
    const named = mount(GameCover, {
      props: { title: 'Dual Screen Tales', color: '#5b3c6b', icon: 'icon.png', named: true },
    })
    expect(named.find('[data-slot="ed-cover__title"]').text()).toBe('Dual Screen Tales')
    named.unmount()
    const picture = mount(GameCover, {
      props: { title: 'Pocket Quest', color: '#123456', src: 'a.png', console: 'GBA' },
    })
    expect(picture.find('[data-slot="ed-cover__title"]').exists()).toBe(false)
    expect(picture.find('[data-slot="ed-cover__badges"]').exists()).toBe(false)
    picture.unmount()
  })

  it('goes back to the generated cover when the picture does not load', async () => {
    const w = mount(GameCover, { props: { title: 'Pocket Quest', color: '#123456', src: 'a.png' } })
    expect(w.find('img').exists()).toBe(true)
    await w.find('img').trigger('error')
    expect(w.find('img').exists()).toBe(false)
    expect(w.find('[data-slot="ed-cover__mono"]').exists()).toBe(true)
    await w.setProps({ src: 'b.png' })
    await nextTick()
    expect(w.find('img').attributes('src')).toBe('b.png')
    w.unmount()
  })
})
