import { describe, expect, it } from 'vitest'
import { MoreId, StripId, canMakeQuick, moreRows, stripButtons } from './phoneMenu'
import { QuickMenuView, phoneParent } from './view'

describe('stripButtons', () => {
  const off = { fastForward: false, muted: false, rewind: false }

  it('shows Veloce, Muto, Chiudi and Altro; Riavvolgi first while the rewind holds something', () => {
    expect(stripButtons(off).map(b => b.id)).toEqual([
      StripId.FastForward,
      StripId.Mute,
      StripId.Close,
      StripId.More,
    ])
    expect(stripButtons({ ...off, rewind: true }).map(b => b.id)[0]).toBe(StripId.Rewind)
  })

  it('lights the switches that are on, and only them', () => {
    expect(stripButtons(off).map(b => b.pressed)).toEqual([false, false, undefined, undefined])
    const on = stripButtons({ fastForward: true, muted: true, rewind: false })
    expect(on.map(b => b.pressed)).toEqual([true, true, undefined, undefined])
  })

  it('has «Chiudi il gioco» one tap away (#121), named in full', () => {
    const close = stripButtons(off).find(b => b.id === StripId.Close)
    expect(close?.name).toBe('qm.close')
  })
})

describe('moreRows', () => {
  it('lists «Altro» as the frame does on a one-screen game, «Cattura» a row', () => {
    const rows = moreRows({ dualScreen: false, cheats: true })
    expect(rows.head.map(r => r.id)).toEqual([MoreId.Saves, MoreId.Speed, MoreId.Screenshot])
    expect(rows.pages.map(r => r.page)).toEqual([
      QuickMenuView.Screens,
      QuickMenuView.Controls,
      QuickMenuView.TouchEditor,
      QuickMenuView.Audio,
      QuickMenuView.Cheats,
    ])
    expect(rows.restart.id).toBe(MoreId.Restart)
    // «Modifica la disposizione» (Trello #111): a verb, the touch editor's icon.
    expect(rows.pages.find(r => r.id === MoreId.Layout)?.label).toBe('qm.editLayout')
  })

  it('leaves «Cattura» to the tools on a DS or 3DS game', () => {
    const rows = moreRows({ dualScreen: true, cheats: true })
    expect(rows.head.map(r => r.id)).toEqual([MoreId.Saves, MoreId.Speed])
  })

  it('keeps «Cheat», disabled with its reason where the emulator has none', () => {
    const on = moreRows({ dualScreen: false, cheats: true }).pages
    expect(on.find(r => r.id === MoreId.Cheats)?.disabled).toBeUndefined()
    const off = moreRows({ dualScreen: true, cheats: false }).pages
    expect(off.find(r => r.id === MoreId.Cheats)).toMatchObject({
      disabled: true,
      why: 'details.cheats.unsupported',
    })
  })
})

describe('the quick slot', () => {
  it('can be made quick on any numbered slot, not the automatic one nor the quick one', () => {
    expect(canMakeQuick(0, 1)).toBe(false)
    expect(canMakeQuick(1, 1)).toBe(false)
    expect(canMakeQuick(2, 1)).toBe(true)
    expect(canMakeQuick(9, 1)).toBe(true)
    // The tenth slot too (#149): the shortcuts cycle through 1–9, «Rendi rapido» reaches it.
    expect(canMakeQuick(10, 1)).toBe(true)
    expect(canMakeQuick(10, 10)).toBe(false)
  })
})

describe('phoneParent', () => {
  it('sends «Altro» to the main screen and its pages to «Altro»', () => {
    expect(phoneParent(QuickMenuView.More)).toBe(QuickMenuView.Home)
    expect(phoneParent(QuickMenuView.Slots)).toBe(QuickMenuView.More)
    expect(phoneParent(QuickMenuView.Speed)).toBe(QuickMenuView.More)
    expect(phoneParent(QuickMenuView.Restart)).toBe(QuickMenuView.More)
  })
})
