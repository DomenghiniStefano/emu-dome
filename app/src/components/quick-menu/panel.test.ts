import { describe, expect, it } from 'vitest'
import { NO_INSET } from '@/components/game/inset'
import { MenuInset, panelInset, sheetPanel } from './panel'
import { QuickMenuView } from './view'

describe('sheetPanel (#398)', () => {
  it('gives every tab and page the same sheet, so the tab row never moves', () => {
    const tabs = [
      QuickMenuView.Home,
      QuickMenuView.Screens,
      QuickMenuView.Controls,
      QuickMenuView.Slots,
    ]
    for (const v of tabs) expect(sheetPanel(v)).toBe(sheetPanel(QuickMenuView.Screens))
    expect(sheetPanel(QuickMenuView.Home)).toContain('top-[')
  })

  it('leaves the top free when the band or the content sets the height', () => {
    expect(sheetPanel(QuickMenuView.Home, true)).not.toContain('top-[')
    expect(sheetPanel(QuickMenuView.Restart)).not.toContain('top-[')
  })
})

describe('panelInset', () => {
  const upright = { width: 412, height: 892 }
  const sideways = { width: 892, height: 412 }

  it('upright: the game against the top of the sheet', () => {
    expect(panelInset(MenuInset.Sheet, { left: 0, top: 318.7 }, upright)).toEqual({
      ...NO_INSET,
      bottom: 574,
      align: 'bottom',
    })
  })

  it('on the side: the game centred left of the panel', () => {
    expect(panelInset(MenuInset.Side, { left: 452, top: 0 }, sideways)).toEqual({
      ...NO_INSET,
      right: 440,
    })
  })

  it('keeps nothing for a panel off the window or with none', () => {
    expect(panelInset(MenuInset.Side, { left: 1000, top: 0 }, sideways)).toEqual(NO_INSET)
    expect(panelInset(MenuInset.None, { left: 10, top: 10 }, sideways)).toEqual(NO_INSET)
  })
})
