import { describe, expect, it } from 'vitest'
import type { SettingRow } from '@/emu'
import { gameButton, prefsFrom, stickMark, stickOf } from './touchControls'
import { DEFAULT_PREFS } from './touchVisibility'

const row = (key: SettingRow['key'], value: SettingRow['value']): SettingRow => ({
  key,
  value,
  source: 'global',
  changed: true,
})

describe('touch controls', () => {
  it('maps the buttons to the game, not the d-pad, the stick or the menu', () => {
    expect(gameButton('a')).toBe('a')
    expect(gameButton('select')).toBe('select')
    expect(gameButton('dpad')).toBeNull()
    expect(gameButton('circlePad')).toBeNull()
    expect(gameButton('menu')).toBeNull()
    // The 3DS ZL / ZR are the RetroPad's L2 / R2; the C-stick is a stick.
    expect(gameButton('zl')).toBe('l2')
    expect(gameButton('zr')).toBe('r2')
    expect(gameButton('cStick')).toBeNull()
  })

  it('knows the two sticks and nothing else as a stick', () => {
    expect(stickOf('circlePad')).toBe('circlePad')
    expect(stickOf('cStick')).toBe('cStick')
    expect(stickOf('dpad')).toBeNull()
    expect(stickOf('zl')).toBeNull()
  })

  it('marks the C-stick alone, so the two rings differ', () => {
    expect(stickMark('cStick')).toBe('touch.cStickMark')
    expect(stickMark('circlePad')).toBeNull()
    expect(stickMark('dpad')).toBeNull()
    expect(stickMark('a')).toBeNull()
  })

  it('reads the touch page, with the defaults for what is missing or unknown', () => {
    expect(prefsFrom([])).toEqual({ ...DEFAULT_PREFS, lost: 'pause' })
    expect(
      prefsFrom([
        row('touch.tport', 'custom'),
        row('touch.tland', 'nonsense'),
        row('touch.tskin', 'outline'),
        row('touch.topac', 35),
        row('touch.thapt', 0),
        row('touch.thide', '10s'),
        row('touch.tpad', false),
        row('touch.tfree', false),
        row('touch.tbpad', true),
        row('touch.tlost', 'touch'),
      ]),
    ).toEqual({
      portrait: 'custom',
      landscape: 'default',
      skin: 'outline',
      opacity: 35,
      haptics: 0,
      hide: '10s',
      hideWithPad: false,
      freePad: false,
      bottomPad: true,
      lost: 'touch',
    })
  })

  it('does not vibrate with «Vibrazione» off, whatever the strength', () => {
    expect(prefsFrom([row('touch.tvib', false), row('touch.thapt', 60)]).haptics).toBe(0)
    expect(prefsFrom([row('touch.tvib', true), row('touch.thapt', 60)]).haptics).toBe(60)
    expect(prefsFrom([row('touch.thapt', 60)]).haptics).toBe(60)
  })

  it('has the free room as the touchpad and the bottom screen as the stylus unless told', () => {
    const none = prefsFrom([])
    expect(none.freePad).toBe(true)
    expect(none.bottomPad).toBe(false)
    expect(prefsFrom([row('touch.tbpad', 'yes')]).bottomPad).toBe(false)
  })

  it('reads a style it does not know as «Fumé»', () => {
    for (const old of ['glass', 'outlines', 'contrast', 42])
      expect(prefsFrom([row('touch.tskin', old)]).skin).toBe('smoke')
  })
})
