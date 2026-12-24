import { describe, expect, it, vi } from 'vitest'
import type { ScreenStatus, SettingEntry, SettingRow } from '@/emu'
import { backKeyLabel } from './hints'
import {
  cycleStartingAt,
  layoutCard,
  menuReason,
  settingCard,
  sourceLine,
  stepper,
  unavailableOptions,
  videoPathCard,
} from './screenCards'
import { ScreenPickId, pickChanges, screenPicks } from './screenPicks'
import { isEmptySlot, loadedLine, mainSlotCount, slotName } from './slots'
import { chosenSpeed, followedSpeed, modeSpeeds, speedChoices } from './speedChoices'
import { ToolId, quickTools, toolReasons, toolsNotYet } from './tools'
import { trialNames, trialTitle } from './trial'
import { QuickMenuView, gameViewOf, isSubPage, sessionViewOf } from './view'

// The bridge reads Tauri's internals when it loads; these pure functions need only its constant.
vi.mock('@/emu', () => ({
  AUTO_SLOT: 0,
  isAutoSlot: (s: number) => [0, 102, 103, 104, 105].includes(s),
  emu: {},
}))

const x = (value: number) => ({ kind: 'factor', value }) as const
const MAX = { kind: 'max' } as const

const entry = (key: string, options: string[] | null, hidden: string[] = []): SettingEntry =>
  ({
    key,
    page: key.split('.')[0],
    kind: options
      ? { type: 'choice', style: 'segments', options, moreAtRuntime: false }
      : { type: 'toggle' },
    default: options ? options[0] : true,
    levels: ['default', 'global', 'console', 'game', 'session'],
    perDevice: false,
    platform: 'all',
    phase: 0,
    hiddenOptions: hidden,
    synonyms: [],
    mostUsed: false,
    needsNativeVideo: false,
  }) as unknown as SettingEntry

const row = (key: string, value: unknown, source: SettingRow['source']): SettingRow =>
  ({ key, value, source, changed: source !== 'default' }) as SettingRow

describe('views', () => {
  it('has a title under the back button on every page but the main screen and Riavvia', () => {
    expect(isSubPage(QuickMenuView.Home)).toBe(false)
    expect(isSubPage(QuickMenuView.Restart)).toBe(false)
    expect(isSubPage(QuickMenuView.Speed)).toBe(true)
  })
  it('names the page a setting is on, for the search (#475)', () => {
    expect(sessionViewOf('screens.rot')).toBe(QuickMenuView.Screens)
    expect(sessionViewOf('speed.rew')).toBe(QuickMenuView.Speed)
    expect(sessionViewOf('pad.gyro')).toBe(QuickMenuView.Controls)
    expect(gameViewOf('saves.autoq')).toBe(QuickMenuView.Slots)
    expect(gameViewOf('consoles.gbpal')).toBe(QuickMenuView.Screens)
    expect(gameViewOf('video.scale')).toBeNull()
  })
})

describe('hints', () => {
  it('shows only the key of the input in use', () => {
    expect(backKeyLabel('keyboard')).toBe('flow.hintEsc')
    expect(backKeyLabel('controller')).toBe('controls.button.b')
    expect(backKeyLabel('touch')).toBeNull()
  })
})

describe('quick saves', () => {
  it('shows Automatico and four slots on desktop, two on the phone', () => {
    expect(mainSlotCount(false)).toBe(5)
    expect(mainSlotCount(true)).toBe(3)
  })
  it('names the auto slot and the numbered ones', () => {
    expect(slotName(0)).toEqual({ key: 'qm.auto' })
    expect(slotName(3)).toEqual({ key: 'qm.slot', params: { slot: 3 } })
  })
  it('says the line of a load', () => {
    expect(loadedLine(0)).toEqual({ key: 'toast.autoLoaded' })
    expect(loadedLine(4)).toEqual({ key: 'toast.stateLoaded', params: { slot: 4 } })
    // The start's resume (#411) says it resumed.
    expect(loadedLine(0, true)).toEqual({ key: 'toast.autoResumed' })
    expect(loadedLine(4, true)).toEqual({ key: 'toast.resumed', params: { slot: 4 } })
  })
  it('tells an empty slot from a saved one', () => {
    const empty = { slot: 1, savedAt: null, thumbUrl: null }
    const saved = { slot: 1, savedAt: Date.UTC(2026, 10, 18, 9, 30), thumbUrl: null }
    expect(isEmptySlot(undefined)).toBe(true)
    expect(isEmptySlot(empty)).toBe(true)
    expect(isEmptySlot(saved)).toBe(false)
  })
})

describe('speeds', () => {
  it('reads the two modes from their settings, with the defaults', () => {
    expect(modeSpeeds('2', 'max')).toEqual({ ff: x(2), slow: MAX })
    expect(modeSpeeds(null, '')).toEqual({ ff: x(4), slow: x(0.5) })
  })
  it('finds the choice the game runs at, none for a speed set elsewhere', () => {
    const choices = speedChoices(x(4), x(0.5))
    expect(choices.map(c => c.id)).toEqual(['normal', 'ff', 'slow'])
    expect(chosenSpeed(choices, x(1))).toBe('normal')
    expect(chosenSpeed(choices, x(0.5))).toBe('slow')
    expect(chosenSpeed(choices, x(3))).toBe('')
  })
  it('moves the game to a mode its new setting changed, only when that mode is in use', () => {
    const before = { ff: x(4), slow: x(0.5) }
    expect(followedSpeed(x(4), { ff: x(2), slow: x(0.5) }, before)).toEqual(x(2))
    expect(followedSpeed(x(0.5), { ff: x(4), slow: x(0.25) }, before)).toEqual(x(0.25))
    expect(followedSpeed(x(1), { ff: x(2), slow: x(0.25) }, before)).toBeNull()
    expect(followedSpeed(x(4), before, before)).toBeNull()
  })
})

describe('tools', () => {
  const base = {
    phone: false,
    dualScreen: false,
    muted: false,
    fullscreen: true,
    screens: null,
  }
  const screens = (over: Partial<ScreenStatus>): ScreenStatus => ({
    dualScreen: true,
    layout: 'vertical',
    cycle: ['vertical', 'side'],
    swapped: false,
    swapHold: false,
    hasCustom: false,
    lidSupported: true,
    lidClosed: false,
    phonePlacement: false,
    ...over,
  })
  it('gives every game screenshot, mute, full screen, the key table and restart on desktop', () => {
    expect(quickTools(base).map(t => t.id)).toEqual([
      ToolId.Screenshot,
      ToolId.Mute,
      ToolId.Fullscreen,
      ToolId.KeyTable,
      ToolId.Restart,
    ])
    expect(quickTools(base).find(t => t.id === ToolId.Fullscreen)?.pressed).toBe(true)
  })
  it('has no full screen and no key table on the phone; TV keeps the key table only', () => {
    const phone = quickTools({ ...base, phone: true }).map(t => t.id)
    expect(phone).not.toContain(ToolId.Fullscreen)
    expect(phone).not.toContain(ToolId.KeyTable)
    const tv = quickTools({ ...base, tv: true }).map(t => t.id)
    expect(tv).toEqual([ToolId.Screenshot, ToolId.Mute, ToolId.KeyTable, ToolId.Restart])
  })
  it('puts «Riavvolgi» first while the rewind holds something', () => {
    expect(quickTools({ ...base, rewind: true })[0]?.id).toBe(ToolId.Rewind)
    expect(quickTools(base).map(t => t.id)).not.toContain(ToolId.Rewind)
  })
  it('adds swap and the lid for NDS and 3DS; the lid is named for what a tap does', () => {
    const tools = quickTools({ ...base, dualScreen: true })
    expect(tools).toHaveLength(7)
    expect(toolsNotYet(tools)).toEqual([])
    expect(toolReasons(tools)).toEqual([])
    const on = quickTools({
      ...base,
      dualScreen: true,
      screens: screens({ swapped: true, lidClosed: true }),
    })
    expect(on.find(t => t.id === ToolId.SwapScreens)?.pressed).toBe(true)
    // Trello #163: closed, the tap opens it, and the row says so (no «pressed» state for the lid).
    expect(on.find(t => t.id === ToolId.CloseLid)?.label).toBe('qm.openLid')
    expect(on.find(t => t.id === ToolId.CloseLid)?.pressed).toBeUndefined()
    expect(tools.find(t => t.id === ToolId.CloseLid)?.label).toBe('qm.closeLid')
    expect(toolsNotYet(quickTools(base))).toEqual([])
  })
  it('disables the lid with the reason where the emulator has none (3DS)', () => {
    const tools = quickTools({
      ...base,
      dualScreen: true,
      screens: screens({ lidSupported: false }),
    })
    const lid = tools.find(t => t.id === ToolId.CloseLid)
    expect(lid?.available).toBe(false)
    expect(toolReasons(tools)).toEqual(['qm.lidUnsupported'])
    // A reason, not «arrives in a future update».
    expect(toolsNotYet(tools)).toEqual([])
  })
})

describe('changes «in prova»', () => {
  const entries = [entry('video.filter', ['none', 'light', 'soft']), entry('saves.undo', null)]
  const find = (key: string) => entries.find(e => e.key === key)
  it('names a choice by its value and anything else by the setting', () => {
    const names = trialNames(
      [
        row('video.filter', 'soft', 'session'),
        row('saves.undo', false, 'session'),
        row('video.scale', 'fit', 'global'),
      ],
      find,
    )
    expect(names).toEqual(['settings.video.filter.option.soft', 'settings.saves.undo.name'])
  })
  it('names the layout card’s change by the layout the game opens with', () => {
    const names = trialNames([row('screens.cycle', ['side', 'vertical'], 'session')], find)
    expect(names).toEqual(['settings.screens.cycle.option.side'])
  })
  it('titles one change and several', () => {
    expect(trialTitle(['A'])).toEqual({ key: 'qm.trialOne', params: { names: 'A' } })
    expect(trialTitle(['A', 'B'])).toEqual({ key: 'qm.trial', params: { n: 2, names: 'A, B' } })
  })
})

describe('G09 cards', () => {
  it('shows the layout card disabled with its reason while the touch layout places the screens', () => {
    const status = {
      dualScreen: true,
      layout: 'side',
      cycle: ['vertical', 'side'],
      swapped: false,
      swapHold: false,
      hasCustom: false,
      lidSupported: true,
      lidClosed: false,
      phonePlacement: true,
    } satisfies ScreenStatus
    const card = layoutCard({ status, row: undefined, consoleName: 'DS', set: vi.fn() })
    expect(card.value).toEqual({ key: 'qm.layoutPhone.value' })
    expect(card.sub).toEqual({ key: 'qm.layoutPhone.where' })
    expect(card.locked).toBe(true)
    expect(card.trial).toBe(false)
    expect(card.prev).toBe(null)
    expect(card.next).toBe(null)
  })

  it('holds «Dimensione dell’immagine» while the touch layout places the screens (#140)', () => {
    const base = {
      entry: entry('video.scale', ['fit', 'integer', 'fill']),
      row: undefined,
      value: 'integer',
      reason: null,
      consoleName: 'DS',
      set: vi.fn(),
    }
    const held = settingCard({ ...base, phonePlacement: true })
    expect(held.name).toEqual({ key: 'settings.video.scale.name' })
    expect(held.value).toEqual({ key: 'qm.layoutPhone.value' })
    expect(held.sub).toEqual({ key: 'qm.layoutPhone.where' })
    expect(held.prev).toBe(null)
    expect(held.next).toBe(null)
    // Without the placement, or another setting: as before.
    expect(settingCard(base).next).not.toBe(null)
    const filter = settingCard({
      ...base,
      entry: entry('video.filter', ['none', 'light', 'soft']),
      value: 'none',
      phonePlacement: true,
    })
    expect(filter.value).toEqual({ key: 'settings.video.filter.option.none' })
    expect(filter.next).not.toBe(null)
  })

  it('steps the layout card through the cycle, from the layout shown', () => {
    const set = vi.fn()
    const status = {
      dualScreen: true,
      layout: 'side',
      cycle: ['vertical', 'side', 'big_small'],
      swapped: false,
      swapHold: false,
      hasCustom: false,
      lidSupported: true,
      lidClosed: false,
      phonePlacement: false,
    } satisfies ScreenStatus
    const card = layoutCard({ status, row: undefined, consoleName: 'Nintendo DS', set })
    expect(card.name).toEqual({ key: 'qm.layout' })
    expect(card.value).toEqual({ key: 'settings.screens.cycle.option.side' })
    expect(card.trial).toBe(false)
    card.next?.()
    card.prev?.()
    expect(set.mock.calls).toEqual([['big_small'], ['vertical']])
    // «In prova» once the cycle was changed here.
    const trial = layoutCard({
      status,
      row: row('screens.cycle', ['side', 'big_small', 'vertical'], 'session'),
      consoleName: 'Nintendo DS',
      set,
    })
    // The card marks «In prova» itself; its line says whose value it is.
    expect(trial.trial).toBe(true)
    expect(trial.sub).toEqual({ key: 'qm.source.game' })
    // A layout shown from outside the cycle (the editor's custom) steps into it.
    const outside = layoutCard({
      status: { ...status, layout: 'custom' },
      row: undefined,
      consoleName: 'Nintendo DS',
      set,
    })
    expect(outside.prev).toBeNull()
    outside.next?.()
    expect(set).toHaveBeenLastCalledWith('vertical')
  })
  it('turns the cycle to start at the chosen layout, keeping its order', () => {
    expect(cycleStartingAt(['vertical', 'side', 'big_small', 'top_only'], 'big_small')).toEqual([
      'big_small',
      'top_only',
      'vertical',
      'side',
    ])
    expect(cycleStartingAt(['vertical', 'side'], 'custom')).toEqual(['custom', 'vertical', 'side'])
  })
  it('steps through the options and stops at the ends', () => {
    const set = vi.fn()
    const middle = stepper(['a', 'b', 'c'], 'b', set)
    middle.prev?.()
    middle.next?.()
    expect(set.mock.calls).toEqual([['a'], ['c']])
    expect(stepper(['a', 'b'], 'a', set).prev).toBeNull()
    expect(stepper(['a', 'b'], 'b', set).next).toBeNull()
    expect(stepper([], 'z', set)).toEqual({ prev: null, next: null })
  })
  it('steps into the list from a value it does not offer (#475: synced from another device)', () => {
    const set = vi.fn()
    const off = stepper(['a', 'b', 'c'], 'z', set)
    off.next?.()
    off.prev?.()
    expect(set.mock.calls).toEqual([['a'], ['c']])
    // «Immagine tua» chosen on the desktop, no image on this device: both arrows still work.
    const card = settingCard({
      entry: entry('video.surround', ['black', 'cover', 'image', 'builtin']),
      row: row('video.surround', 'image', 'global'),
      value: 'image',
      reason: null,
      unavailable: unavailableOptions('video.surround', () => ''),
      consoleName: 'GBA',
      set,
    })
    card.next?.()
    card.prev?.()
    expect(set.mock.calls.slice(2)).toEqual([['black'], ['builtin']])
  })
  it('says where a value comes from', () => {
    expect(sourceLine(row('k', 1, 'session'), 'GBA')).toEqual({ key: 'qm.source.game' })
    expect(sourceLine(row('k', 1, 'game'), 'GBA')).toEqual({ key: 'qm.source.game' })
    expect(sourceLine(row('k', 1, 'console'), 'GBA')).toEqual({
      key: 'settingsUi.sameAs',
      level: { key: 'settingsUi.scope.console', params: { console: 'GBA' } },
    })
    expect(sourceLine(undefined, 'GBA')).toEqual({
      key: 'settingsUi.sameAs',
      level: { key: 'settingsUi.scope.global' },
    })
  })
  it('builds a setting card without hidden options, and none to step when locked', () => {
    const set = vi.fn()
    const e = entry('video.scale', ['fit', 'integer', 'fill'], ['integer'])
    const card = settingCard({
      entry: e,
      row: row('video.scale', 'fit', 'session'),
      value: 'fit',
      reason: null,
      consoleName: 'GBA',
      set,
    })
    expect(card.value).toEqual({ key: 'settings.video.scale.option.fit' })
    expect(card.trial).toBe(true)
    card.next?.()
    expect(set).toHaveBeenCalledWith('fill')
    const locked = settingCard({
      entry: e,
      row: undefined,
      value: null,
      reason: 'settingsUi.lockedNeedsNative',
      consoleName: 'GBA',
      set,
    })
    expect(locked).toMatchObject({
      value: null,
      prev: null,
      next: null,
      trial: false,
      locked: true,
    })
    expect(card.locked).toBe(false)
    // A locked card says why instead of where its value comes from (X05): the effects wait for
    // the Accelerated method, on this device or not (frame r06-g09-schermi-e-immagine-d).
    expect(locked.sub).toEqual({ key: 'qm.needsNative' })
    expect(menuReason('qm.noNative')).toBe('qm.needsNative')
    expect(menuReason('settingsUi.lockedGlobal')).toBe('settingsUi.lockedGlobal')
  })
  it('steps a slider by its step, within its ends, and names the value with its unit (#475)', () => {
    const set = vi.fn()
    const slider = {
      ...entry('fx.fxbright', null),
      kind: { type: 'slider', min: 80, max: 150, step: 5, unit: 'percent' },
    } as SettingEntry
    const card = settingCard({
      entry: slider,
      row: row('fx.fxbright', 110, 'session'),
      value: 110,
      reason: null,
      consoleName: 'GBA',
      set,
    })
    expect(card.value).toEqual({ key: 'settingsUi.unit.percent', params: { v: 110 } })
    expect(card.trial).toBe(true)
    card.prev?.()
    card.next?.()
    expect(set.mock.calls).toEqual([[105], [115]])
    const top = settingCard({
      entry: slider,
      row: undefined,
      value: 150,
      reason: null,
      consoleName: 'GBA',
      set,
    })
    expect(top.next).toBeNull()
    top.prev?.()
    expect(set).toHaveBeenLastCalledWith(145)
    // A value off the grid steps back onto the end, never past it.
    settingCard({
      entry: slider,
      row: undefined,
      value: 82,
      reason: null,
      consoleName: 'GBA',
      set,
    }).prev?.()
    expect(set).toHaveBeenLastCalledWith(80)
    // A value off the grid snaps onto it in the pressed direction (#475): 112 -> 110 / 115.
    const off = settingCard({
      entry: slider,
      row: undefined,
      value: 112,
      reason: null,
      consoleName: 'GBA',
      set,
    })
    off.prev?.()
    off.next?.()
    expect(set.mock.calls.slice(-2)).toEqual([[110], [115]])
    const locked = settingCard({
      entry: slider,
      row: undefined,
      value: 110,
      reason: 'settingsUi.lockedNeedsNative',
      consoleName: 'GBA',
      set,
    })
    expect(locked).toMatchObject({ prev: null, next: null, locked: true })
  })
  it('skips an option not ready yet (#475: «Gioco sfocato»)', () => {
    const set = vi.fn()
    const card = settingCard({
      entry: entry('video.surround', ['black', 'cover', 'blur', 'builtin']),
      row: undefined,
      value: 'cover',
      reason: null,
      consoleName: 'GBA',
      set,
    })
    card.next?.()
    expect(set).toHaveBeenCalledWith('builtin')
  })
  it('offers «Effetto da file» only once a file was chosen', () => {
    const none = (key: string) => (key === 'fx.fxfile' ? '' : null)
    const chosen = (key: string) => (key === 'fx.fxfile' ? 'C:/fx/crt.slangp' : null)
    expect(unavailableOptions('fx.fxpick', none)).toEqual(['file'])
    expect(unavailableOptions('fx.fxpick', chosen)).toEqual([])
    expect(unavailableOptions('video.scale', none)).toEqual([])
    // «Immagine tua» the same way, once an image was chosen (#475).
    expect(unavailableOptions('video.surround', () => '')).toEqual(['image'])
    expect(unavailableOptions('video.surround', () => 'bg.png')).toEqual([])
    const set = vi.fn()
    const card = settingCard({
      entry: entry('fx.fxpick', ['none', 'crt', 'file']),
      row: undefined,
      value: 'crt',
      reason: null,
      unavailable: ['file'],
      consoleName: 'GBA',
      set,
    })
    expect(card.next).toBeNull()
    card.prev?.()
    expect(set).toHaveBeenCalledWith('none')
  })
  it('offers the accelerated method only where it exists', () => {
    const set = vi.fn()
    const only = videoPathCard({ mode: 'webview', nativeAvailable: false, phone: false, set })
    expect(only).toMatchObject({
      prev: null,
      next: null,
      locked: true,
      sub: { key: 'qm.nativeMissing.desktop' },
    })
    expect(
      videoPathCard({ mode: 'webview', nativeAvailable: false, phone: false, tv: true, set }).sub,
    ).toEqual({ key: 'qm.nativeMissing.tv' })
    const both = videoPathCard({ mode: 'native', nativeAvailable: true, phone: true, set })
    expect(both.value).toEqual({ key: 'settings.video.path.option.accelerated' })
    expect(both.sub).toEqual({ key: 'settingsUi.onlyHere.phone' })
    both.next?.()
    expect(set).toHaveBeenCalledWith('webview')
  })
})

describe('screen picks', () => {
  const values: Record<string, string> = {
    'video.scale': 'integer',
    'video.filter': 'none',
    'fx.fxpick': 'none',
  }
  const value = (key: string) => values[key] ?? null

  it('marks the pick whose every value is the current one', () => {
    const picks = screenPicks({ value, locked: () => false })
    expect(picks.map(p => [p.id, p.on])).toEqual([
      [ScreenPickId.Sharp, true],
      [ScreenPickId.Soft, false],
      [ScreenPickId.Lcd, false],
      [ScreenPickId.Crt, false],
    ])
    expect(picks.every(p => p.available)).toBe(true)
    expect(picks[0]?.label).toBe('qm.picks.sharp')
  })

  it('disables a pick that would change a locked setting (the effects on Compatible)', () => {
    const picks = screenPicks({ value, locked: key => key === 'fx.fxpick' })
    expect(picks.filter(p => p.available).map(p => p.id)).toEqual([ScreenPickId.Sharp])
  })

  it('changes only the values that differ', () => {
    expect(pickChanges(ScreenPickId.Lcd, value)).toEqual([['fx.fxpick', 'lcd']])
    expect(pickChanges(ScreenPickId.Sharp, value)).toEqual([])
    expect(pickChanges(ScreenPickId.Crt, value)).toEqual([
      ['video.scale', 'fit'],
      ['fx.fxpick', 'crt'],
    ])
  })
})
