// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  MAX_SCALE,
  UI_SCALE_CHOICES,
  autoScale,
  interfaceScale,
  uiScaleChoice,
  type ScaleInputs,
} from './interfaceScale'

describe('uiScaleChoice', () => {
  it('knows its choices and takes anything else for Automatica', () => {
    for (const c of UI_SCALE_CHOICES) expect(uiScaleChoice(c)).toBe(c)
    expect(uiScaleChoice(undefined)).toBe('auto')
    expect(uiScaleChoice(125)).toBe('auto')
    expect(uiScaleChoice('200')).toBe('auto')
  })
})

describe('autoScale', () => {
  it('is 100% at 1280 wide and never below it', () => {
    expect(autoScale(1280, 800)).toBe(1)
    expect(autoScale(1024, 768)).toBe(1)
    expect(autoScale(640, 480)).toBe(1)
  })

  it('grows a quarter every 640 px: 125% at 1920, 150% at 2560', () => {
    expect(autoScale(1920, 1080)).toBe(1.25)
    expect(autoScale(2560, 1440)).toBe(1.5)
  })

  it('moves in steps of 5%', () => {
    expect(autoScale(1664, 1000)).toBe(1.15)
    expect(autoScale(1690, 1000)).toBe(1.15)
    expect(autoScale(1740, 1000)).toBe(1.2)
  })

  it('stops at 200% on a 4K screen and beyond', () => {
    expect(autoScale(3840, 2160)).toBe(MAX_SCALE)
    expect(autoScale(7680, 4320)).toBe(MAX_SCALE)
  })

  it('is held back by a short window', () => {
    // 2560 wide would be 150%, but 800 high keeps 640 px of room: 125%.
    expect(autoScale(2560, 800)).toBe(1.25)
    expect(autoScale(2560, 600)).toBe(1)
  })
})

describe('interfaceScale', () => {
  const desktop: ScaleInputs = {
    choice: 'auto',
    device: 'desktop',
    tv: false,
    width: 2560,
    height: 1440,
  }

  it('is Automatica by default on a computer', () => {
    expect(interfaceScale(desktop)).toBe(1.5)
  })

  it('a fixed choice holds whatever the window', () => {
    expect(interfaceScale({ ...desktop, choice: '100' })).toBe(1)
    expect(interfaceScale({ ...desktop, choice: '125', width: 1280, height: 800 })).toBe(1.25)
    expect(interfaceScale({ ...desktop, choice: '150', width: 1280, height: 800 })).toBe(1.5)
  })

  it('leaves TV mode and the phone as they are', () => {
    expect(interfaceScale({ ...desktop, tv: true })).toBe(1)
    expect(interfaceScale({ ...desktop, tv: true, choice: '150' })).toBe(1)
    expect(interfaceScale({ ...desktop, device: 'phone' })).toBe(1)
    expect(interfaceScale({ ...desktop, device: 'phone', choice: '150' })).toBe(1)
  })

  it('waits for the device to be known', () => {
    expect(interfaceScale({ ...desktop, device: null })).toBe(1)
  })
})
