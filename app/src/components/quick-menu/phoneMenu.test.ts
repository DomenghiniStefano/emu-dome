import { describe, expect, it } from 'vitest'
import type { ScreenStatus } from '@/emu'
import { MoreId, StripId, canMakeQuick, moreRows, stripButtons } from './phoneMenu'
import { QuickMenuView, phoneParent } from './view'

describe('stripButtons', () => {
  const off = { fastForward: false, muted: false }

  it('shows the switches the phone has no keys for, then «Chiudi» (#381)', () => {
    expect(stripButtons(off).map(b => b.id)).toEqual([
      StripId.FastForward,
      StripId.Mute,
      StripId.Screenshot,
      StripId.Close,
    ])
  })

  it('names each button with a verb, «Riattiva» while muted, and lights what is on', () => {
    const plain = stripButtons(off)
    expect(plain.map(b => b.label)).toEqual([
      'qm.verb.ff',
      'qm.verb.mute',
      'qm.verb.shot',
      'qm.verb.close',
    ])
    expect(plain.map(b => b.pressed)).toEqual([false, false, undefined, undefined])
    const on = stripButtons({ fastForward: true, muted: true })
    expect(on.map(b => b.label)[1]).toBe('qm.verb.unmute')
    expect(on.map(b => b.pressed)).toEqual([true, true, undefined, undefined])
  })

  it('has «Chiudi il gioco» one tap away (#121): in danger ink, named in full, last', () => {
    const list = stripButtons(off)
    const close = list.filter(b => b.danger)
    expect(close.map(b => b.id)).toEqual([StripId.Close])
    expect(close[0]?.name).toBe('qm.close')
    expect(list.at(-1)?.id).toBe(StripId.Close)
  })
})

describe('moreRows', () => {
  const status = (s: Partial<ScreenStatus>): ScreenStatus => s as ScreenStatus

  it('lists the pages, the screenshot and restart last on a one-screen game', () => {
    const rows = moreRows({ dualScreen: false, screens: null, cheats: true })
    expect(rows.map(r => r.id)).toEqual([
      MoreId.Saves,
      MoreId.Speed,
      MoreId.Screens,
      MoreId.Controls,
      MoreId.Layout,
      MoreId.Screenshot,
      MoreId.Cheats,
      MoreId.Restart,
    ])
    expect(rows.filter(r => r.page).map(r => r.page)).toEqual([
      QuickMenuView.Slots,
      QuickMenuView.Speed,
      QuickMenuView.Screens,
      QuickMenuView.Controls,
      QuickMenuView.TouchEditor,
      QuickMenuView.Cheats,
    ])
    // «Modifica la disposizione» (Trello #111): a verb, the touch editor's icon.
    expect(rows.find(r => r.id === MoreId.Layout)?.label).toBe('qm.editLayout')
  })

  it('puts «Cheat» next to «Riavvia il gioco», disabled with its reason where the emulator has none', () => {
    const on = moreRows({ dualScreen: false, screens: null, cheats: true })
    const row = on.find(r => r.id === MoreId.Cheats)
    expect(row).toMatchObject({ label: 'qm.cheats', page: QuickMenuView.Cheats })
    expect(row?.disabled).toBeUndefined()
    expect(on.at(-1)?.id).toBe(MoreId.Restart)
    expect(on.at(-2)?.id).toBe(MoreId.Cheats)

    const off = moreRows({ dualScreen: true, screens: null, cheats: false })
    expect(off.find(r => r.id === MoreId.Cheats)).toMatchObject({
      disabled: true,
      why: 'details.cheats.unsupported',
    })
  })

  it('adds swap and the lid on a DS, the lid last, named for what a tap does', () => {
    const open = moreRows({
      cheats: true,
      dualScreen: true,
      screens: status({ swapped: true, lidSupported: true, lidClosed: false }),
    })
    expect(open.map(r => r.id)).toContain(MoreId.CloseLid)
    expect(open.find(r => r.id === MoreId.SwapScreens)?.pressed).toBe(true)
    expect(open.find(r => r.id === MoreId.CloseLid)?.label).toBe('qm.closeLid')
    expect(open.find(r => r.id === MoreId.CloseLid)?.pressed).toBeUndefined()
    // Trello #163: the lid is the last row, after «Riavvia il gioco».
    expect(open.at(-1)?.id).toBe(MoreId.CloseLid)
    expect(open.at(-2)?.id).toBe(MoreId.Restart)

    const closed = moreRows({
      cheats: true,
      dualScreen: true,
      screens: status({ swapped: false, lidSupported: true, lidClosed: true }),
    })
    expect(closed.find(r => r.id === MoreId.CloseLid)?.label).toBe('qm.openLid')
  })

  it('keeps the other rows in their places whatever the lid does (Trello #163)', () => {
    const ids = (dualScreen: boolean) =>
      moreRows({
        cheats: true,
        dualScreen,
        screens: status({ lidSupported: true, lidClosed: true }),
      })
        .map(r => r.id)
        .filter(id => id !== MoreId.SwapScreens && id !== MoreId.CloseLid)
    expect(ids(true)).toEqual(ids(false))
  })

  it('leaves the lid out where the core has none (3DS)', () => {
    const rows = moreRows({
      cheats: true,
      dualScreen: true,
      screens: status({ swapped: false, lidSupported: false, lidClosed: false }),
    })
    expect(rows.map(r => r.id)).toContain(MoreId.SwapScreens)
    expect(rows.map(r => r.id)).not.toContain(MoreId.CloseLid)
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
