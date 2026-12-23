import { describe, expect, it, vi } from 'vitest'
import type { Pos } from '@/emu'
import { i18n } from '@/i18n'
import { PAD_SHAPE_ICONS, padGlyph } from '@/lib/padGlyphs'
import { testerKeys } from './testerKeys'

vi.mock('@/emu', () => ({ emu: {} }))

describe('testerKeys', () => {
  it('lists the Kit’s keys in its order, named as the controller prints them', () => {
    i18n.global.locale.value = 'en'
    const keys = testerKeys('xbox')
    expect(keys.map(k => k.id)).toEqual([
      'l1',
      'l2',
      'r2',
      'r1',
      'left',
      'up',
      'down',
      'right',
      'south',
      'east',
      'west',
      'north',
      'back',
      'start',
      'l3',
      'r3',
    ])
    expect(keys.find(k => k.id === 'south')?.label).toBe('A')
    expect(keys.filter(k => k.icon).map(k => k.id)).toEqual([
      'left',
      'up',
      'down',
      'right',
      'back',
      'start',
    ])
  })

  it('draws a name wider than a cell as its brand glyph, the name kept as its label', () => {
    i18n.global.locale.value = 'it'
    const xbox = testerKeys('xbox')
    const view = xbox.find(k => k.id === 'back')!
    expect(view.icon).toBeDefined()
    expect(view.label).toBe('Visualizza')
    expect(xbox.find(k => k.id === 'l1')?.icon).toBeUndefined()
    const ps = testerKeys('playstation')
    expect(ps.filter(k => k.icon).map(k => k.id)).toEqual([
      'left',
      'up',
      'down',
      'right',
      'south',
      'east',
      'west',
      'north',
      'start',
    ])
    expect(ps.find(k => k.id === 'north')?.label).toBe('Triangolo')
    expect(ps.find(k => k.id === 'back')?.label).toBe('Create')
    expect(testerKeys('switch').filter(k => k.icon)).toHaveLength(4)
    expect(testerKeys('switch').some(k => k.short)).toBe(false)
    i18n.global.locale.value = 'en'
  })

  it('draws a generic controller’s faces with the TV hints’ letters, the full name kept as label', () => {
    i18n.global.locale.value = 'it'
    const generic = testerKeys('generic')
    const faces = generic.filter(k => k.short)
    expect(faces.map(k => [k.id, k.short, k.label])).toEqual([
      ['south', 'B', 'Basso'],
      ['east', 'A', 'Destra'],
      ['west', 'Y', 'Sinistra'],
      ['north', 'X', 'Alto'],
    ])
    for (const k of faces) {
      const glyph = padGlyph('generic', k.id as Pos)
      expect('key' in glyph && i18n.global.t(glyph.key)).toBe(k.short)
    }
    expect(generic.filter(k => k.icon).map(k => k.id)).toEqual(['left', 'up', 'down', 'right'])
    i18n.global.locale.value = 'en'
  })

  it('draws PlayStation’s faces with the TV hints’ own icons', () => {
    const ps = testerKeys('playstation')
    for (const pos of ['south', 'east', 'west', 'north'] as const) {
      const glyph = padGlyph('playstation', pos)
      expect('shape' in glyph && PAD_SHAPE_ICONS[glyph.shape]).toBe(
        ps.find(k => k.id === pos)?.icon,
      )
    }
  })
})
